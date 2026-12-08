# The frontend explained

The frontend is what you see in the browser. It does no machine learning: it asks the backend and shows the answer.

## Why it was needed

Before this, the only way to use the model was the technical `/docs` page. A teacher needs a form and readable results.

## The files (in `frontend/src`)

| File | Job |
|---|---|
| `main.tsx` | Starts React |
| `App.tsx` | Title, navigation, synthetic-data warning, and which page to show |
| `api.ts` | Every request to the backend, and turning errors into sentences |
| `ui.tsx` | Shared pieces: cards, bars, error box, history table, data loading |
| `pages/Overview.tsx` | Dataset facts, active model, recent predictions |
| `pages/Predict.tsx` | The student form and result |
| `pages/Models.tsx` | Training, comparison, confusion matrix, choosing a model |
| `App.test.tsx` | Two tests of the prediction form |

## Ideas to be able to explain

- **Component:** a function that returns a piece of screen, such as `Card`.
- **State:** a value React remembers. When `result` changes, the screen redraws.
- **Type:** TypeScript's description of data, such as `Prediction`. It catches misspelled names before you run the app. It does not check what the server really sends.
- **Proxy:** the browser calls `localhost:5173/api/...` and Vite forwards it to FastAPI on port 8000. This works only in development; deployment will need its own setting.

## What happens when you press Predict

1. `Predict.tsx` reads the form. An empty optional box becomes `null` (unknown), not 0. Zero attendance would mean something very different.
2. `api.predict` sends JSON to `POST /api/predict`.
3. The backend validates, runs the active model and saves the row in SQLite.
4. The page shows the category and probabilities, then reloads the history.
5. If anything fails, you see an error and no result.

## Try it

Start both servers (see the README).

1. **Prediction Studio:** previous score 42, assessment 45, distance 7, textbooks no, rural. Leave the first three boxes empty. With the first logistic regression model this gave At-Risk, about 90%.
2. **Model Benchmarks:** press *Use this model* on another row, predict again and compare. Then switch back.
3. Press *Train models*. Four rows are added. Their scores match the earlier ones because the data and random seed are the same: this is reproducibility.

## Common errors

| You see | What to check |
|---|---|
| "error (502)" | The backend is stopped or still starting. Wait, then *Try again* |
| "No trained model yet" | Train on the Model Benchmarks page |
| A red message naming a field | That value was rejected |
| Blank page | Press F12 and read the Console tab |
