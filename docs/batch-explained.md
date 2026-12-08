# Batch prediction explained

**Problem:** typing one student at a time does not work for a class.

## The flow

1. Choose a CSV in Prediction Studio. The browser sends it to `POST /api/batch/preview`.
2. The server checks the columns and every row, and returns counts, problems and the first 5 valid rows.
3. Press *Predict*. The file goes to `POST /api/batch/predict`, which checks it again and runs the active model on all valid rows.
4. *Export results* builds a CSV in your browser.

Training happens once; prediction ("inference") reuses the trained model on new rows. Batch and single prediction use the same pipeline and the same input rules, and a test checks they agree.

## Rules for the file

- Comma-separated UTF-8 with these columns: `attendance_rate, study_hours_per_week, assignment_completion, previous_term_score, continuous_assessment_score, distance_to_school_km, has_textbooks, school_location`.
- `reference` is optional, for your own codes. Never put names in it.
- The first three features may be empty (unknown). The others are required.
- At most 5,000 students and `EDUPREDICT_MAX_UPLOAD_MB`.
- Other columns are ignored and listed. Invalid rows are reported and kept in the export with the reason. Blank lines are skipped and not counted in row numbers.

## Privacy and safety

Neither the file nor batch results are written to the database. The export puts an apostrophe before text starting with `=`, `+`, `-` or `@`, so a spreadsheet does not run it as a formula.

## Code

`backend/app/batch.py` (reading and validation), `backend/app/main.py` (endpoints), `frontend/src/Batch.tsx` (screen), `frontend/src/csv.ts` (export).

## Try it

Download the template, choose it, then predict. You should see 2 ready students and 2 results. Change an attendance value to 150 and choose the file again: that row is reported.

## Common errors

| Message | Cause |
|---|---|
| Missing columns | A header is misspelled, or Excel used semicolons |
| Not UTF-8 text | Save as "CSV UTF-8" |
| 413 | File too large |
| No trained model yet | Train in Model Benchmarks |
