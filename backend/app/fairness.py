"""Compare the model's errors between groups, on test students only.

The focus is "At-Risk", because that is where a mistake matters: a miss means a
student gets no extra support. These numbers can start an investigation; they
cannot show that a model is fair.
"""
from math import sqrt

import pandas as pd

from .data import FEATURES, GROUP_COLUMNS, TARGET

ATTRIBUTES = GROUP_COLUMNS + ["school_location"]
SMALL = 30


def _rate(hits: int, total: int) -> dict:
    """A share with its counts and a 95% Wilson interval (the likely range)."""
    if total == 0:
        return {"value": None, "count": hits, "out_of": 0, "low": None, "high": None}
    p, z = hits / total, 1.96
    centre = (p + z * z / (2 * total)) / (1 + z * z / total)
    half = z * sqrt(p * (1 - p) / total + z * z / (4 * total * total)) / (1 + z * z / total)
    return {"value": p, "count": hits, "out_of": total,
            "low": max(0.0, centre - half), "high": min(1.0, centre + half)}


def group_metrics(actual: pd.Series, predicted: pd.Series) -> dict:
    truth, flagged = actual == "At-Risk", predicted == "At-Risk"
    hit, false_alarm = int((truth & flagged).sum()), int((~truth & flagged).sum())
    missed, positives = int((truth & ~flagged).sum()), int(truth.sum())
    return {
        "students": len(actual),
        "at_risk_students": positives,
        "small_sample": len(actual) < SMALL or positives < SMALL,
        "accuracy": _rate(int((actual == predicted).sum()), len(actual)),
        "precision": _rate(hit, hit + false_alarm),
        "recall": _rate(hit, positives),
        "false_positive_rate": _rate(false_alarm, len(actual) - positives),
        "false_negative_rate": _rate(missed, positives),
    }


def analyse(pipeline, test: pd.DataFrame) -> dict:
    predicted = pd.Series(pipeline.predict(test[FEATURES]), index=test.index)
    attributes = []
    missing = [a for a in ATTRIBUTES if a not in test or test[a].isna().all()]
    for attribute in [a for a in ATTRIBUTES if a not in missing]:
        groups = {str(name): group_metrics(rows[TARGET], predicted[rows.index])
                  for name, rows in test.groupby(attribute)}
        gaps = {}
        for metric in ["accuracy", "precision", "recall", "false_positive_rate", "false_negative_rate"]:
            values = [g[metric]["value"] for g in groups.values() if g[metric]["value"] is not None]
            gaps[metric] = max(values) - min(values) if len(values) > 1 else None
        attributes.append({"attribute": attribute, "used_by_model": attribute in FEATURES,
                           "students_without_group": int(test[attribute].isna().sum()),
                           "groups": groups, "gaps": gaps})
    return {"test_students": len(test), "small_sample_threshold": SMALL,
            "missing_attributes": missing, "attributes": attributes}
