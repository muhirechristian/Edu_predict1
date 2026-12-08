# Phase 1 explained: data, model, API

## The words, using this project

| Word | Meaning here |
|---|---|
| Dataset | The table of 2,000 made-up students |
| Feature | An input column, such as `attendance_rate` |
| Target | The column we want to estimate: `performance_category` |
| Algorithm | A method for learning, such as random forest |
| Trained model | What the algorithm produces after learning; saved as a `.joblib` file |
| Training | Learning from 80% of the students |
| Testing | Checking on the 20% the model never learned from |
| Prediction | The category the model estimates for one student |
| Probability | How strongly the model leans to each category. Not a guarantee, and not checked for calibration yet |
| Evaluation metric | A score for model quality, such as macro F1 |
| Explainability | Showing which features pushed a prediction (next phases) |

## The files

| File | Job |
|---|---|
| `backend/app/data.py` | Makes the synthetic students and summarizes them |
| `backend/app/ml.py` | Splits, trains, evaluates, predicts |
| `backend/app/db.py` | Two SQLite tables: `models` and `predictions` |
| `backend/app/main.py` | The web addresses (endpoints) and input checks |
| `backend/app/config.py` | Reads settings |

## Assumptions behind the synthetic data

A hidden final score is built mostly from previous score, assessment, attendance, assignments and study time, minus distance, plus a little for textbooks, plus random noise. The lowest 25% become At-Risk, the top 30% Proficient. We chose these rules; they are not research findings. `gender` is random and is never a model input.

## Three ideas worth being able to explain

**1. Data leakage.** If the model sees information it would not have in real life, its scores are falsely high. So the hidden final score is thrown away, and the "fill missing values" and "scale numbers" steps are inside a scikit-learn `Pipeline`, which learns them from training rows only.

**2. Cross-validation versus test.** The training rows are cut into 5 parts. The model learns on 4 and is scored on the 5th, five times. We pick the winner from that average. The test rows are for an honest final report, not for choosing.

**3. Macro F1.** F1 balances precision (when it says At-Risk, how often is it right?) and recall (of the truly At-Risk, how many did it find?). "Macro" averages the three categories equally, so the smaller At-Risk group counts as much as the others.

## First results (seed 42)

| Algorithm | CV macro F1 | Test accuracy | Test macro F1 | Test ROC-AUC |
|---|---|---|---|---|
| Logistic regression (selected) | 0.728 | 0.718 | 0.722 | 0.883 |
| Random forest | 0.698 | 0.723 | 0.727 | 0.876 |
| Gradient boosting | 0.686 | 0.708 | 0.712 | 0.869 |
| Decision tree | 0.634 | 0.660 | 0.667 | 0.816 |

Random forest scores slightly higher on the test set, but we keep logistic regression: switching after looking at test scores would turn the test set into a selection tool. Logistic regression probably does well because the synthetic score is mostly a weighted sum, which is the shape it learns.

## How a prediction travels

1. A client sends the student's values to `POST /api/predict`.
2. Pydantic checks them; invalid values get error **422**.
3. The API looks up the active model in the `models` table and loads its file.
4. The pipeline preprocesses the row exactly as in training and returns probabilities.
5. The result is saved in `predictions` and sent back.

There is no frontend yet. The page at `/docs` plays the client.

## Try it

1. Start the server (see the README) and open http://127.0.0.1:8000/docs.
2. Run `POST /api/train`. Success: status 201 and four model IDs.
3. Run `POST /api/predict` with realistic values. Success: a category and three probabilities that add up to 1.
4. Run `GET /api/predictions`. Your prediction is listed.

## Common errors

| You see | Meaning | What to do |
|---|---|---|
| 409 on predict | No model trained | Run `/api/train` |
| 422 | A value is missing, out of range or misspelled | Read `detail` in the response |
| 503 | The saved model file is gone | Train again, then activate a new model ID |
| Port already in use | Another program uses 8000 | Set `EDUPREDICT_API_PORT` |
| `No module named ...` | Wrong Python | Use `.\.venv\Scripts\python.exe` |
