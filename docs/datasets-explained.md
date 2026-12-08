# Datasets and analytics explained

## Why

Real work needs data other than the built-in synthetic set, and you should look at data before trusting a model trained on it.

## Dataset, model and "selected"

Two things are chosen separately:

- **Selected dataset** (Datasets page): used by Overview, Analytics, data reports and the next training.
- **Model in use** (Model Benchmarks): used for predictions, explanations, fairness and model reports, always with the data it was trained on.

So selecting a dataset does not change predictions. Select, train, then choose a new model.

## Upload rules

- Comma-separated, with the 8 features and `performance_category` (At-Risk, Developing, Proficient). `gender` is optional.
- At least 100 different valid students, 15 in each category, and each number column must vary. At most 20,000 rows and `EDUPREDICT_MAX_UPLOAD_MB`.
- Invalid rows are listed (first 50). They are left out only if you press the button that says so.
- Only the needed columns are stored, in `backend/storage/datasets/`. They are **not encrypted** and there is no login.

## What the category column must mean

The model learns whatever the labels say. If the category was decided from the same scores you use as features, the model only rediscovers your rule: that is **target leakage**, and the app cannot detect it. The label should be an outcome measured later, such as end-of-year result.

## Dataset documentation template

Write these down for every dataset:

1. Name and version
2. Who collected it, where and when
3. Permission or approval, and any limits on use
4. How it was anonymised
5. Meaning and units of every column
6. How `performance_category` was decided, and when relative to the features
7. Who is missing or under-represented
8. Known errors

## Reading Analytics

Histograms show spread; box plots compare categories; correlation and the dot plot show features moving together, not causing each other.

## Try it

Download the synthetic example on the Datasets page, upload it, select it, open Analytics. Then train and choose the new model.

## Common errors

| Message | Cause |
|---|---|
| Missing columns | Misspelled header, or semicolons instead of commas |
| At least 15 ... students | A category is too rare to evaluate |
| This dataset is selected / model in use | Choose something else before deleting |
| The dataset ... has been deleted | The model in use lost its data: choose another model |
