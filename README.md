# EduPredict Rwanda

An applied machine-learning project that estimates a student's performance category (At-Risk, Developing, Proficient) so that a teacher can consider offering extra support.

**The built-in data is synthetic.** No result here is evidence about real Rwandan students, and no prediction should be used to make a decision about a person.

## Status

| Feature | Status |
|---|---|
| Synthetic dataset and summary | Implemented |
| Training and comparison of four algorithms | Implemented |
| Model registry and prediction history (SQLite) | Implemented |
| Individual prediction API | Implemented |
| CSV batch prediction with preview and CSV export | Implemented |
| Dataset upload, validation, selection and deletion | Implemented |
| Exploratory analytics (distributions, box plots, correlation, missing values) | Implemented |
| In-app documentation page | Implemented |
| SHAP explanations (global and per prediction), fairness analysis | Implemented |
| Reports (9 types) with PDF, Excel, CSV, JSON and PNG exports | Implemented |
| React frontend: overview, prediction, benchmarks, explanations, fairness | Implemented |
| Optional shared-password login | Implemented |
| What-if explorer, dark mode, hyperparameter tuning, calibration check | Implemented |
| Docker deployment files | Written, not yet built or deployed |
| Individual accounts and roles | Planned |

## The problem and objectives

Teachers have limited time to notice who needs help. This project shows how to build, test and explain an estimate of performance category, compare errors between groups, and report the results honestly.

## Technology

Python, FastAPI, pandas, scikit-learn, SHAP, SQLite; React, TypeScript, Tailwind CSS. See [architecture and API](docs/architecture.md) and [methodology](docs/methodology.md).

## Limitations and responsible AI

Not validated; one shared password at most; not ready for real student records. Predictions are estimates that may prompt support; they must never decide anything about a student.

## Future work

Individual accounts, authorised real data, calibration correction, and a tested deployment.

## Setup (Windows PowerShell, from the project folder)

```powershell
py -m venv .venv
```

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

```powershell
.\.venv\Scripts\python.exe backend\run.py
```

Then open http://127.0.0.1:8000/docs to try the API.

## Frontend

Keep the backend running, then in a second terminal run `npm --prefix frontend install` once, `npm --prefix frontend run dev`, and open http://localhost:5173. Checks: `npm --prefix frontend test`, `npm --prefix frontend run lint`, `npm --prefix frontend run build`.

## Tests

```powershell
.\.venv\Scripts\python.exe -m pytest -c backend\pytest.ini backend\tests
```

## Configuration

`EDUPREDICT_API_PORT`, `EDUPREDICT_DB_PATH`, `EDUPREDICT_RANDOM_SEED` and `EDUPREDICT_MAX_UPLOAD_MB` (default 2); see `.env.example`.

## Security and deployment

Local use needs no login. Before hosting, read [security and deployment](docs/architecture.md).

## Learn how it works

Read [data, model and API](docs/phase1-explained.md), [the frontend](docs/frontend-explained.md), [SHAP and fairness](docs/shap-fairness-explained.md) [batch prediction](docs/batch-explained.md) [reports](docs/reports-explained.md) and [datasets and analytics](docs/datasets-explained.md).
