"""What goes into each report. Every number is computed from the app's own data.

A report is plain data: sections holding text, tables and charts. renderers.py
turns that one structure into PDF, Excel, CSV, JSON and PNG, so the formats
cannot disagree with each other.
"""
from datetime import datetime, timezone

import numpy as np

from .data import CATEGORICAL, CLASSES, FEATURES, NUMERIC, TARGET, summarize

TYPES = {
    "executive": "Executive Summary",
    "dataset": "Dataset Analysis",
    "eda": "Exploratory Data Analysis",
    "evaluation": "Machine-Learning Evaluation",
    "comparison": "Model Comparison",
    "prediction": "Student Prediction",
    "explainability": "Explainable AI",
    "fairness": "Fairness Analysis",
    "complete": "Complete Research Report",
}
NEEDS_MODEL = {"executive", "evaluation", "comparison", "prediction", "explainability", "fairness", "complete"}


def label(name: str) -> str:
    return name.replace("_", " ").capitalize()


def number(value, digits: int = 3):
    return "not defined" if value is None or np.isnan(value) else round(float(value), digits)


def section(heading, paragraphs=(), tables=(), charts=()):
    return {"heading": heading, "paragraphs": list(paragraphs), "tables": list(tables), "charts": list(charts)}


def table(title, columns, rows):
    return {"title": title, "columns": list(columns), "rows": [list(r) for r in rows]}


def chart(chart_id, title, kind, labels, values, caption=""):
    return {"id": chart_id, "title": title, "kind": kind, "labels": list(labels), "values": values,
            "caption": caption}


def dataset_sections(frame, meta):
    info = summarize(frame, meta)
    return [section("Dataset and data quality", [
        f"Dataset: {info['name']}.",
        f"Provenance: {info['provenance']}",
        f"{info['rows']} students, {len(FEATURES)} features, {info['duplicate_rows']} duplicate rows.",
        "Missing numbers are filled with the training median inside the model pipeline.",
    ], [
        table("Features", ["Feature", "Type", "Missing values"],
              [(label(f), "number" if f in NUMERIC else "category", info["missing_values"][f]) for f in FEATURES]),
        table("Performance categories", ["Category", "Students", "Share %"],
              [(c, n, round(100 * n / info["rows"], 1)) for c, n in info["class_distribution"].items()]),
    ], [chart("categories", "Students per performance category", "bar", CLASSES,
              [info["class_distribution"][c] for c in CLASSES])])]


def insights(frame, corr):
    pairs = [(abs(corr.loc[a, b]), a, b) for i, a in enumerate(NUMERIC) for b in NUMERIC[i + 1:]]
    _, a, b = max(pairs)
    gap = {f: (frame.loc[frame[TARGET] == "Proficient", f].mean() - frame.loc[frame[TARGET] == "At-Risk", f].mean())
           / frame[f].std() for f in NUMERIC}
    widest = max(gap, key=lambda f: abs(gap[f]))
    return [
        f"Strongest correlation: {label(a).lower()} and {label(b).lower()} ({corr.loc[a, b]:.2f}).",
        f"The numeric feature that differs most between Proficient and At-Risk students, relative to its spread, "
        f"is {label(widest).lower()}.",
    ], (a, b)


def eda_sections(frame):
    stats = frame[NUMERIC].describe().T
    corr = frame[NUMERIC].corr()
    findings, (a, b) = insights(frame, corr)
    histograms = []
    for f in NUMERIC:
        counts, edges = np.histogram(frame[f].dropna(), bins=12)
        histograms.append(chart(f"hist-{f}", f"Distribution of {label(f).lower()}", "histogram",
                                [round(float(e), 1) for e in edges], [int(c) for c in counts],
                                "Taller bars mean more students in that range."))

    def capped(values):  # keeps files small on large datasets
        return values.sample(min(len(values), 800), random_state=0)

    boxes = [chart(f"box-{f}", f"{label(f)} by category", "box", CLASSES,
                   [capped(frame.loc[frame[TARGET] == c, f].dropna()).tolist() for c in CLASSES],
                   "The line in each box is the middle student, the box holds the middle half, dots are unusual values.")
             for f in NUMERIC]
    points = capped(frame[[a, b]].dropna())
    relationship = chart("relationship", f"{label(a)} against {label(b).lower()}", "scatter",
                         [label(a), label(b)], points.values.tolist(),
                         "Each dot is a student. This is the most strongly correlated pair; it does not show cause.")
    missing = chart("missing", "Missing values per feature", "hbar", [label(f) for f in FEATURES],
                    [int(frame[f].isna().sum()) for f in FEATURES], "Students with no value for the feature.")
    return [section("Exploratory analysis", [
        "Correlation runs from -1 to 1 and measures how two numbers move together. It does not show that one causes the other.",
        *findings,
    ], [
        table("Descriptive statistics", ["Feature", "Count", "Mean", "Std dev", "Min", "Median", "Max"],
              [(label(f), int(r["count"]), number(r["mean"], 2), number(r["std"], 2), number(r["min"], 2),
                number(r["50%"], 2), number(r["max"], 2)) for f, r in stats.iterrows()]),
        table("Mean by performance category", ["Feature", *CLASSES],
              [(label(f), *(number(frame.loc[frame[TARGET] == c, f].mean(), 2) for c in CLASSES)) for f in NUMERIC]),
        *[table(f"{label(f)} by category (students)", [label(f), *CLASSES],
                [(level, *(int(((frame[f] == level) & (frame[TARGET] == c)).sum()) for c in CLASSES))
                 for level in sorted(frame[f].unique())]) for f in CATEGORICAL],
    ], [chart("correlation", "Correlation between numeric features", "heatmap",
              [label(f) for f in NUMERIC], corr.round(2).values.tolist(),
              "Closer to 1 or -1 means the two move together more closely."),
        relationship, missing, *histograms, *boxes])]


def methodology_section(model):
    m = model["metrics"]
    return section("Method", [
        f"Active model: #{model['id']}, {label(model['algorithm'])}, trained {model['trained_at']} UTC "
        f"on {model['dataset_id']} with random seed {model['seed']}.",
        f"Stratified split: {m['train_rows']} students for training, {m['test_rows']} held out for testing.",
        "Preprocessing (median or most-frequent filling, scaling, one-hot encoding) is fitted on training rows only.",
        "Models are compared by mean macro F1 in 5-fold cross-validation on the training rows. Test scores are not used to choose.",
    ])


def evaluation_sections(model):
    m = model["metrics"]
    rows = [("Cross-validation macro F1 (mean)", m["cv_macro_f1_mean"]), ("Cross-validation std dev", m["cv_macro_f1_std"]),
            ("Test accuracy", m["test_accuracy"]), ("Test precision (macro)", m["test_precision_macro"]),
            ("Test recall (macro)", m["test_recall_macro"]), ("Test macro F1", m["test_f1_macro"]),
            ("Test weighted F1", m["test_f1_weighted"]), ("Test ROC-AUC (one-vs-rest)", m["test_roc_auc_ovr"])]
    matrix = m["confusion_matrix"]
    return [section("Evaluation of the active model", [
        "In the confusion matrix, rows are the actual category and columns the predicted one.",
    ], [
        table("Metrics", ["Metric", "Value"], [(n, number(v)) for n, v in rows]),
        table("Confusion matrix", ["Actual", *matrix["labels"]],
              [(name, *row) for name, row in zip(matrix["labels"], matrix["rows_are_actual"])]),
    ], [chart("confusion", "Confusion matrix (rows actual, columns predicted)", "heatmap",
              matrix["labels"], matrix["rows_are_actual"])])]


def comparison_sections(models):
    columns = ["Model", "CV macro F1", "Test accuracy", "Test macro F1", "ROC-AUC", "Train seconds", "In use"]
    rows = [(f"#{m['id']} {label(m['algorithm'])}", number(m["metrics"]["cv_macro_f1_mean"]),
             number(m["metrics"]["test_accuracy"]), number(m["metrics"]["test_f1_macro"]),
             number(m["metrics"]["test_roc_auc_ovr"]), number(m["metrics"]["train_seconds"], 2),
             "yes" if m["is_active"] else "no") for m in models]
    best = max(models, key=lambda m: m["metrics"]["cv_macro_f1_mean"])
    return [section("Model comparison", [
        f"Highest cross-validation macro F1 among these: #{best['id']} {label(best['algorithm'])}. "
        "Small differences may be chance.",
    ], [table("Models (latest of each algorithm, and the one in use)", columns, rows)], [
        chart("cv-f1", "Cross-validation macro F1", "bar", [label(m["algorithm"]) + f" #{m['id']}" for m in models],
              [m["metrics"]["cv_macro_f1_mean"] for m in models])])]


def explainability_sections(overall):
    names = [label(i["feature"]) for i in overall["importance"]]
    values = [round(100 * i["mean_abs_shap"], 2) for i in overall["importance"]]
    return [section("Explainable AI", [
        f"SHAP values averaged over {overall['students']} test students. They show how far each feature typically "
        "moves a probability. They describe the model, not causes, and related features can share credit.",
    ], [table("Global importance", ["Feature", "Mean effect (percentage points)"], zip(names, values))],
        [chart("shap-global", "What the model relies on (percentage points)", "hbar", names, values),
         chart("shap-summary", "SHAP summary: effect on the At-Risk probability", "summary",
               [label(s["feature"]) for s in overall["summary"]],
               [[[round(100 * effect, 2), relative] for effect, relative in s["points"]] for s in overall["summary"]],
               "Each dot is a student. Right of zero pushes towards At-Risk. Dark means a high value, light a low one, "
               "grey unknown. For yes/no and rural/urban, dark means yes or urban.")])]


def prediction_sections(saved, explanation):
    names = [label(c["feature"]) for c in explanation["contributions"]]
    effects = [round(100 * c["contribution"], 2) for c in explanation["contributions"]]
    return [section("Student prediction", [
        f"Prediction #{saved['id']}, made {saved['created_at']} UTC by model #{saved['model_id']}.",
        f"Predicted category: {saved['predicted_category']}. This is an estimate, not an actual result or a decision.",
        f"Average training-sample probability of {explanation['category']}: "
        f"{100 * explanation['base_probability']:.1f}%. This student: {100 * explanation['probability']:.1f}%.",
    ], [
        table("Values entered", ["Feature", "Value"],
              [(label(f), "unknown" if saved["inputs"][f] is None else saved["inputs"][f]) for f in FEATURES]),
        table("Class probabilities (not guarantees)", ["Category", "Probability %"],
              [(c, round(100 * saved["probabilities"][c], 1)) for c in CLASSES]),
        table("Contributions (percentage points)", ["Feature", "Effect"], zip(names, effects)),
    ], [chart("shap-local", f"Effect on the probability of {explanation['category']}", "hbar", names, effects)])]


def fairness_sections(result):
    metrics = ["accuracy", "precision", "recall", "false_positive_rate", "false_negative_rate"]
    tables = []
    for a in result["attributes"]:
        tables.append(table(
            f"By {label(a['attribute']).lower()}",
            ["Group", "Students", "At-Risk", "Small sample", *map(label, metrics)],
            [(name, g["students"], g["at_risk_students"], "yes" if g["small_sample"] else "no",
              *(f"{number(g[m]['value'])} ({g[m]['count']}/{g[m]['out_of']})" for m in metrics))
             for name, g in a["groups"].items()]))
    return [section("Fairness analysis", [
        f"Computed on {result['test_students']} test students. All metrics except accuracy refer to At-Risk.",
        "A small gap does not show fairness and a large one may be chance. Fairness measures can conflict. "
        "No student should be penalised because of these numbers.",
    ], tables)]


def notice(meta) -> str:
    if meta["synthetic"]:
        return "SYNTHETIC DATA. Not evidence about real students; not for decisions about anyone."
    return "UPLOADED DATA, NOT VERIFIED BY THIS APP. Not a validated tool; not for decisions about anyone."


def closing_sections(meta):
    source = ("All data is synthetic. Nothing here is evidence about real students." if meta["synthetic"] else
              "The data was uploaded by a user. Its accuracy, authorisation and representativeness were not checked.")
    return [
        section("Limitations", [
            source,
            "Probabilities have not been checked for calibration. The project is not scientifically validated.",
        ]),
        section("Recommendations and responsible AI", [
            "Before any real use: obtain authorised, anonymised data with documented provenance, re-evaluate everything, "
            "and involve teachers and affected communities.",
            "Predictions may prompt an offer of support. They must not replace teacher judgement or decide anything about a student.",
        ]),
    ]


def build(kind: str, source) -> dict:
    """`source` supplies data lazily, so each report computes only what it shows."""
    parts = {
        "executive": lambda: [*dataset_sections(source.frame(), source.meta), *evaluation_sections(source.model())],
        "dataset": lambda: dataset_sections(source.frame(), source.meta),
        "eda": lambda: eda_sections(source.frame()),
        "evaluation": lambda: [methodology_section(source.model()), *evaluation_sections(source.model())],
        "comparison": lambda: [methodology_section(source.model()), *comparison_sections(source.models())],
        "prediction": lambda: prediction_sections(*source.prediction()),
        "explainability": lambda: explainability_sections(source.overall()),
        "fairness": lambda: fairness_sections(source.fairness()),
        "complete": lambda: [
            *dataset_sections(source.frame(), source.meta), *eda_sections(source.frame()), methodology_section(source.model()),
            *evaluation_sections(source.model()), *comparison_sections(source.models()),
            *explainability_sections(source.overall()), *fairness_sections(source.fairness())],
    }
    return {
        "type": kind,
        "title": f"EduPredict Rwanda: {TYPES[kind]}",
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "notice": notice(source.meta),
        "version": f"{source.meta['id']}-{source.version}",
        "sections": [*parts[kind](), *closing_sections(source.meta)],
    }
