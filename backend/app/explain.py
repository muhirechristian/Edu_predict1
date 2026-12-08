"""SHAP explanations.

We use exact Shapley values over the 8 original features. The same method works
for all four algorithms, and it explains the whole pipeline, preprocessing
included. They describe how the MODEL behaves, not what causes performance.
"""
import numpy as np
import pandas as pd
import shap

from .data import CATEGORICAL, CLASSES, FEATURES, NUMERIC

# SHAP works on numbers, so categories are swapped for codes and back again.
LEVELS = {"has_textbooks": ["no", "yes"], "school_location": ["rural", "urban"]}
BACKGROUND_ROWS = 50
GLOBAL_ROWS = 100


def _encode(frame: pd.DataFrame) -> np.ndarray:
    coded = frame[FEATURES].copy()
    for column in CATEGORICAL:
        coded[column] = coded[column].map(LEVELS[column].index)
    return coded.to_numpy(dtype=float)  # missing numbers become NaN


class Explainer:
    def __init__(self, pipeline, train: pd.DataFrame, seed: int):
        self.pipeline = pipeline
        self.order = [list(pipeline.classes_).index(c) for c in CLASSES]
        # "Background": typical training students that contributions are measured against.
        background = _encode(train.sample(BACKGROUND_ROWS, random_state=seed))
        self.shap = shap.explainers.Exact(
            self._probabilities, shap.maskers.Independent(background, max_samples=BACKGROUND_ROWS))
        self._overall = None

    def _probabilities(self, values: np.ndarray) -> np.ndarray:
        frame = pd.DataFrame(values, columns=FEATURES)
        frame[NUMERIC] = frame[NUMERIC].astype(float)
        for column in CATEGORICAL:
            frame[column] = [LEVELS[column][int(v)] for v in frame[column]]
        return self.pipeline.predict_proba(frame)[:, self.order]

    def one(self, inputs: dict, category: str) -> dict:
        row = pd.DataFrame([inputs], columns=FEATURES)
        result = self.shap(_encode(row), silent=True)
        k = CLASSES.index(category)
        contributions = [{"feature": name, "value": inputs[name], "contribution": float(result.values[0, i, k])}
                         for i, name in enumerate(FEATURES)]
        contributions.sort(key=lambda c: abs(c["contribution"]), reverse=True)
        base = float(np.ravel(result.base_values[0])[k])
        return {"category": category, "base_probability": base,
                "probability": base + sum(c["contribution"] for c in contributions),
                "contributions": contributions}

    def overall(self, test: pd.DataFrame) -> dict:
        """Which features move predictions most, over a sample of test students."""
        if self._overall is None:
            sample = _encode(test.head(GLOBAL_ROWS))
            values = self.shap(sample, silent=True).values  # students x features x classes
            strength = np.abs(values).mean(axis=(0, 2))
            risk = CLASSES.index("At-Risk")
            # Where each value sits between the lowest (0) and highest (1) in the sample.
            low, high = np.nanmin(sample, axis=0), np.nanmax(sample, axis=0)
            relative = (sample - low) / np.where(high > low, high - low, 1)
            order = np.argsort(-strength)
            self._overall = {
                "students": len(sample),
                # Summary plot: for P(At-Risk), one [effect, relative value] per student.
                "summary": [{"feature": FEATURES[i],
                             "points": [[float(values[n, i, risk]),
                                         None if np.isnan(relative[n, i]) else float(relative[n, i])]
                                        for n in range(len(sample))]} for i in order],
                "importance": sorted(
                    ({"feature": f, "mean_abs_shap": float(s)} for f, s in zip(FEATURES, strength)),
                    key=lambda item: item["mean_abs_shap"], reverse=True),
                # For dependence plots: each student's value and its effect on P(At-Risk).
                "dependence": {
                    f: [[float(sample[n, i]), float(values[n, i, risk])]
                        for n in range(len(sample)) if not np.isnan(sample[n, i])]
                    for i, f in enumerate(FEATURES) if f in NUMERIC
                },
            }
        return self._overall
