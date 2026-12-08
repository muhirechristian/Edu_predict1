"""Uploaded datasets: validation, storage and loading.

Only the columns the project needs are kept. Names, IDs and other extra columns
are never written to disk.
"""
import csv
import io
from collections import Counter

import pandas as pd
from pydantic import BaseModel, ValidationError

from . import data
from .batch import OPTIONAL
from .data import CATEGORICAL, CLASSES, FEATURES, GROUP_COLUMNS, NUMERIC, TARGET

MAX_ROWS = 20000
MIN_ROWS = 100
MIN_PER_CLASS = 15
MAX_GROUP_VALUES = 6


def validate(text: str, schema: type[BaseModel]) -> tuple[dict, pd.DataFrame]:
    """Returns a report about the file and the rows that passed.

    Raises ValueError if the file cannot be read at all.
    """
    if "\x00" in text:
        raise ValueError("This does not look like a CSV file.")
    try:
        rows = [r for r in csv.reader(io.StringIO(text.lstrip("\ufeff")), strict=True) if any(c.strip() for c in r)]
    except csv.Error as error:
        raise ValueError(f"The CSV could not be read: {error}.") from None
    if len(rows) < 2:
        raise ValueError("The file needs a header line and at least one student.")
    header = [h.strip().lower() for h in rows[0]]
    missing = [c for c in [*FEATURES, TARGET] if c not in header]
    if missing:
        raise ValueError(f"Missing columns: {', '.join(missing)}. Columns must be separated by commas.")
    if len(set(header)) != len(header):
        raise ValueError("A column name appears more than once.")
    if len(rows) - 1 > MAX_ROWS:
        raise ValueError(f"The file has more than {MAX_ROWS} students.")

    groups = [g for g in GROUP_COLUMNS if g in header]
    records, invalid = [], []
    for number, cells in enumerate(rows[1:], start=1):
        if len(cells) != len(header):
            invalid.append({"row": number, "errors": [f"Expected {len(header)} values, found {len(cells)}."]})
            continue
        raw = dict(zip(header, (c.strip() for c in cells)))
        values = {f: raw[f] for f in FEATURES}
        for f in OPTIONAL:
            values[f] = values[f] or None
        for f in CATEGORICAL:
            values[f] = values[f].lower()
        errors, record = [], {}
        try:
            record = schema(**values).model_dump()
        except ValidationError as error:
            errors = [f"{e['loc'][0]}: {e['msg']}" for e in error.errors()]
        category = next((c for c in CLASSES if c.lower() == raw[TARGET].lower()), None)
        if category is None:
            errors.append(f"{TARGET}: must be one of {', '.join(CLASSES)}")
        if errors:
            invalid.append({"row": number, "errors": errors})
            continue
        for g in groups:
            record[g] = raw[g].lower()[:30] or None
        records.append({**record, TARGET: category})

    frame = pd.DataFrame(records, columns=[*FEATURES, *groups, TARGET])
    frame[NUMERIC] = frame[NUMERIC].astype(float)
    unique = frame.drop_duplicates()
    counts = Counter(unique[TARGET])
    problems = []
    if len(unique) < MIN_ROWS:
        problems.append(f"At least {MIN_ROWS} different valid students are needed; found {len(unique)}.")
    problems += [f"At least {MIN_PER_CLASS} '{c}' students are needed; found {counts[c]}."
                 for c in CLASSES if counts[c] < MIN_PER_CLASS]
    if len(unique):
        problems += [f"'{f}' has fewer than two different values." for f in NUMERIC if unique[f].nunique() < 2]
    problems += [f"'{g}' has more than {MAX_GROUP_VALUES} different values. It must describe groups, not individuals."
                 for g in groups if frame[g].nunique() > MAX_GROUP_VALUES]

    report = {
        "total_rows": len(rows) - 1,
        "valid_rows": len(frame),
        "columns": [{"name": c, "type": "number" if c in NUMERIC else "category",
                     "missing": int(frame[c].isna().sum())} for c in frame.columns],
        "duplicate_rows": int(frame.duplicated().sum()),
        "class_distribution": {c: int((frame[TARGET] == c).sum()) for c in CLASSES},
        "ignored_columns": [h for h in header if h not in frame.columns],
        "invalid_count": len(invalid),
        "invalid": invalid[:50],
        "problems": problems,
        # NaN is not valid JSON, so unknown values are sent as null.
        "preview": [{k: (None if pd.isna(v) else v) for k, v in r.items()}
                    for r in frame.head(5).to_dict("records")],
    }
    return report, frame


def load(folder, dataset_id: str, seed: int) -> pd.DataFrame:
    if dataset_id == data.DATASET_ID:
        return data.generate(seed=seed)
    return pd.read_csv(folder / f"{dataset_id}.csv")
