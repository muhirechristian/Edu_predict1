# Technical methodology

## Problem

Teachers have limited time. An early, rough signal of who may need support could help them decide where to look first. This project explores how such a signal could be built and checked. It has **not** been shown to work for real students.

## Why machine learning, and when not

Several indicators act together, and a model can learn how to weigh them from past examples. If a school's rule is simple ("below 50 needs help"), use the rule: it is clearer than a model.

## Data

2,000 synthetic students (`backend/app/data.py`). A hidden score built from assumed weights plus noise creates the label: lowest 25% At-Risk, top 30% Proficient. The hidden score is discarded. A model doing well here only shows that it recovered our assumptions.

## Features and preprocessing

Eight features: six numbers, two categories. No further features are engineered. Numbers are filled with the median and scaled; categories are filled with the most common value and one-hot encoded. All of this is inside a scikit-learn pipeline, fitted on training rows only.

## Algorithms

| Algorithm | Why included |
|---|---|
| Logistic regression | Simple, readable baseline |
| Decision tree | Rules that are easy to picture |
| Random forest | Many trees, captures interactions |
| Gradient boosting | Trees that correct earlier mistakes |

By default the settings are fixed. With tuning switched on, a small grid search runs inside each cross-validation fold (nested cross-validation), so scores stay honest. The grid is small, so this is not the best each algorithm could do.

## Experiment

1. Remove duplicate rows.
2. Stratified split: 80% training, 20% test, seed 42.
3. 5-fold stratified cross-validation on the training part.
4. Select by mean macro F1.
5. Fit on all training rows and report test metrics.

The registry records algorithm, dataset, seed, features, metrics and date.

## Explanation and fairness

Exact Shapley values over the 8 features against 50 training rows. Subgroup metrics for At-Risk with 95% Wilson intervals. See [SHAP and fairness](shap-fairness-explained.md).

## Limitations

- Synthetic data; no external validation.
- Calibration is measured on the test set (Brier score and At-Risk bins) but not corrected.
- One train/test split; small differences between models may be chance.
- No check over time (training on one year, testing on the next).
- Subgroups are small.
- The summary and global importance use only 100 test students.

## Research still needed

Authorised, anonymised Rwandan data; labels measured after the features; calibration; testing on later years and other schools; study with teachers of whether the signal helps; review of harms such as labelling a student.
