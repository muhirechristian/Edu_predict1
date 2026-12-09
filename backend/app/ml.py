"""Training and evaluation, written to avoid data leakage."""
import time

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, confusion_matrix, f1_score,
                             precision_score, recall_score, roc_auc_score)
from sklearn.model_selection import GridSearchCV, StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier

from .data import CATEGORICAL, CLASSES, FEATURES, NUMERIC, TARGET


def algorithms(seed: int) -> dict:
    return {
        "logistic_regression": LogisticRegression(max_iter=1000),
        "decision_tree": DecisionTreeClassifier(max_depth=6, random_state=seed),
        "random_forest": RandomForestClassifier(n_estimators=200, min_samples_leaf=3, random_state=seed),
        "gradient_boosting": GradientBoostingClassifier(random_state=seed),
    }


def make_pipeline(estimator) -> Pipeline:
    """Preprocessing lives inside the model, so it is learned from training
    rows only and applied identically at prediction time."""
    preprocess = ColumnTransformer([
        ("numeric", Pipeline([("impute", SimpleImputer(strategy="median")),
                              ("scale", StandardScaler())]), NUMERIC),
        ("categorical", Pipeline([("impute", SimpleImputer(strategy="most_frequent")),
                                  ("encode", OneHotEncoder(handle_unknown="ignore"))]), CATEGORICAL),
    ])
    return Pipeline([("preprocess", preprocess), ("model", estimator)])


# Settings tried when tuning is switched on. Kept small so training stays quick.
GRIDS = {
    "logistic_regression": {"model__C": [0.1, 1, 10]},
    "decision_tree": {"model__max_depth": [4, 6, 8]},
    "random_forest": {"model__min_samples_leaf": [1, 3, 8]},
    "gradient_boosting": {"model__learning_rate": [0.05, 0.1], "model__max_depth": [2, 3]},
}


def calibration(actual: pd.Series, probabilities, classes) -> dict:
    """Do the probabilities mean what they say? Of students given about 70% At-Risk,
    about 70% should really be At-Risk."""
    truth = np.array([[a == c for c in classes] for a in actual], dtype=float)
    risk = list(classes).index("At-Risk")
    predicted, happened = probabilities[:, risk], truth[:, risk]
    which = np.minimum((predicted * 5).astype(int), 4)
    bins = [{"from": i / 5, "to": (i + 1) / 5, "students": int((which == i).sum()),
             "predicted": float(predicted[which == i].mean()), "actual": float(happened[which == i].mean())}
            for i in range(5) if (which == i).any()]
    # Brier score: 0 is perfect; lower is better.
    return {"brier_score": float(((probabilities - truth) ** 2).sum(axis=1).mean()), "at_risk_bins": bins}


def split(frame: pd.DataFrame, seed: int) -> tuple[pd.DataFrame, pd.DataFrame]:
    """The one train/test split. Explanations and fairness reuse it, so they
    know exactly which students a model never learned from."""
    frame = frame.drop_duplicates()
    return train_test_split(frame, test_size=0.2, stratify=frame[TARGET], random_state=seed)


def train_all(frame: pd.DataFrame, seed: int, tune: bool = False) -> tuple[dict, str]:
    """Train every algorithm. Returns the results and the name of the winner.

    The winner has the highest mean cross-validation macro F1 on the TRAINING
    split. Test scores are reported but never used to choose.
    """
    train, test = split(frame, seed)
    x_train, y_train = train[FEATURES], train[TARGET]
    x_test, y_test = test[FEATURES], test[TARGET]
    folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=seed)

    results = {}
    for name, estimator in algorithms(seed).items():
        pipeline = make_pipeline(estimator)
        if tune:
            # Nested cross-validation: the search is repeated inside every outer fold,
            # so the score is not flattered by the settings having seen that fold.
            pipeline = GridSearchCV(pipeline, GRIDS[name], scoring="f1_macro",
                                    cv=StratifiedKFold(n_splits=3, shuffle=True, random_state=seed))
        cv = cross_val_score(pipeline, x_train, y_train, cv=folds, scoring="f1_macro")

        started = time.perf_counter()
        pipeline.fit(x_train, y_train)
        train_seconds = time.perf_counter() - started
        chosen = {}
        if tune:
            chosen = {k.removeprefix("model__"): v for k, v in pipeline.best_params_.items()}
            pipeline = pipeline.best_estimator_
        started = time.perf_counter()
        predicted = pipeline.predict(x_test)
        predict_seconds = time.perf_counter() - started
        probabilities = pipeline.predict_proba(x_test)

        results[name] = {
            "pipeline": pipeline,
            "metrics": {
                "cv_macro_f1_mean": float(cv.mean()),
                "cv_macro_f1_std": float(cv.std()),
                "test_accuracy": float(accuracy_score(y_test, predicted)),
                "test_precision_macro": float(precision_score(y_test, predicted, average="macro", zero_division=0)),
                "test_recall_macro": float(recall_score(y_test, predicted, average="macro", zero_division=0)),
                "test_f1_macro": float(f1_score(y_test, predicted, average="macro")),
                "test_f1_weighted": float(f1_score(y_test, predicted, average="weighted")),
                "test_roc_auc_ovr": float(roc_auc_score(y_test, probabilities, multi_class="ovr",
                                                        labels=pipeline.classes_)),
                "confusion_matrix": {"labels": CLASSES,
                                     "rows_are_actual": confusion_matrix(y_test, predicted, labels=CLASSES).tolist()},
                "tuned": tune,
                "chosen_settings": chosen,
                "calibration": calibration(y_test, probabilities, pipeline.classes_),
                "train_rows": len(x_train),
                "test_rows": len(x_test),
                "train_seconds": train_seconds,
                "predict_seconds": predict_seconds,
            },
        }
    best = max(results, key=lambda n: results[n]["metrics"]["cv_macro_f1_mean"])
    return results, best


def predict_many(pipeline: Pipeline, students: list[dict]) -> list[dict]:
    rows = pd.DataFrame(students, columns=FEATURES)
    # Missing numbers arrive as None; make them NaN so the imputer sees them.
    rows[NUMERIC] = rows[NUMERIC].astype(float)
    results = []
    for probabilities in pipeline.predict_proba(rows):
        by_class = {str(c): float(p) for c, p in zip(pipeline.classes_, probabilities)}
        results.append({"predicted_category": max(by_class, key=by_class.get), "probabilities": by_class})
    return results


def predict_one(pipeline: Pipeline, features: dict) -> dict:
    return predict_many(pipeline, [features])[0]
