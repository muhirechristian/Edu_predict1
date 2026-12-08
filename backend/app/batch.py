"""Read and validate a CSV of students. Nothing from the file is stored."""
import csv
import io

from pydantic import BaseModel, ValidationError

from .data import CATEGORICAL, FEATURES

MAX_ROWS = 5000
REFERENCE = "reference"  # optional column, echoed back so rows can be matched
OPTIONAL = {"attendance_rate", "study_hours_per_week", "assignment_completion"}


def parse(content: bytes, schema: type[BaseModel]) -> dict:
    """Raises ValueError if the whole file is unusable. Bad rows are listed, not dropped silently."""
    try:
        text = content.decode("utf-8-sig")  # also accepts Excel's byte-order mark
    except UnicodeDecodeError:
        raise ValueError("The file is not UTF-8 text. In Excel, save as 'CSV UTF-8'.") from None
    if "\x00" in text:
        raise ValueError("This does not look like a CSV file.")
    try:
        rows = [r for r in csv.reader(io.StringIO(text), strict=True) if any(c.strip() for c in r)]
    except csv.Error as error:
        raise ValueError(f"The CSV could not be read: {error}.") from None
    if not rows:
        raise ValueError("The file is empty.")

    header = [name.strip().lower() for name in rows[0]]
    missing = [f for f in FEATURES if f not in header]
    if missing:
        raise ValueError(f"Missing columns: {', '.join(missing)}. Columns must be separated by commas.")
    if len(set(header)) != len(header):
        raise ValueError("A column name appears more than once.")
    if len(rows) == 1:
        raise ValueError("The file has column names but no students.")
    if len(rows) - 1 > MAX_ROWS:
        raise ValueError(f"The file has more than {MAX_ROWS} students. Split it into smaller files.")

    valid, invalid = [], []
    for number, cells in enumerate(rows[1:], start=1):
        record = dict(zip(header, (c.strip() for c in cells)))
        reference = record.get(REFERENCE, "")
        if len(cells) != len(header):
            invalid.append({"row": number, "reference": reference,
                            "errors": [f"Expected {len(header)} values, found {len(cells)}."]})
            continue
        values = {f: record[f] for f in FEATURES}
        for f in OPTIONAL:
            values[f] = values[f] or None  # empty means unknown, not zero
        for f in CATEGORICAL:
            values[f] = values[f].lower()
        try:
            student = schema(**values).model_dump()
        except ValidationError as error:
            invalid.append({"row": number, "reference": reference,
                            "errors": [f"{e['loc'][0]}: {e['msg']}" for e in error.errors()]})
            continue
        valid.append({"row": number, "reference": reference, "inputs": student})
    return {"total": len(rows) - 1, "valid": valid, "invalid": invalid,
            "ignored_columns": [h for h in header if h not in FEATURES and h != REFERENCE]}
