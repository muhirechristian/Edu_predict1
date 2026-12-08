# SHAP and fairness explained

## SHAP: why did the model say that?

**Problem:** a category and a percentage do not tell a teacher what drove them.

**Idea:** start from the average At-Risk percentage over 50 training students (the "background"). Then share out the difference between that average and this student among the 8 features. Each share is a SHAP value.

Example from this app: average 29.9%, this student 89.7%. Previous score 42 added 25.8 points, assessment 45 added 18.2, distance 7 km added 11.5, and so on. Start plus all shares equals the model's probability; a test checks this for all four algorithms.

- **Local explanation:** one prediction.
- **Global importance:** the average size of the shares over 100 test students.
- **Dependence plot:** each student's value of one feature against its share.
- **Summary plot:** every student and feature at once. If dark dots (high values) sit left of zero, high values push away from At-Risk.

**Limits:** it explains the model, not the world. The method treats features as independent, but previous score and assessment are related, so it can consider unrealistic combinations and split credit between them. Dots in the summary plot are spread vertically only so they can be seen.

## Fairness: are mistakes spread evenly?

**Problem:** a good overall score can hide that one group is served worse.

We compare groups on the 400 test students. For At-Risk:

- **Recall** answers: of those who needed support, how many did the model find?
- **False-negative rate** is the share it missed (1 minus recall).
- **False-positive rate** is the share wrongly flagged.

**First result (model #1):** recall was 73.8% for rural and 62.9% for urban students, an 11-point gap. But urban has only 35 At-Risk students, and the likely ranges (62.0–83.0% and 46.3–76.8%) overlap widely. The honest reading is "worth checking with more data", not "the model is unfair to urban students".

Gender was generated at random, yet recall still differs by 7 points. This shows how large a gap chance alone can produce.

**Limits:** only gender and school location are compared, one at a time, with synthetic data.

## How it connects

| Page | Request | Uses |
|---|---|---|
| Prediction Studio | `GET /api/predictions/{id}/explanation` | The saved inputs and the model that made the prediction |
| Explainable AI | `GET /api/explain/global` | The active model |
| Fairness Analysis | `GET /api/fairness` | The active model |

Code: `backend/app/explain.py` and `backend/app/fairness.py`. Nothing new is stored in the database; results are recalculated. The first explanation after a restart is slower.

## Try it and troubleshoot

Make a prediction and read the explanation under it. Then switch models in Model Benchmarks and compare the Explainable AI and Fairness pages. 409 means no model is trained; 503 means its file is missing; a 502 usually means the backend is still starting.
