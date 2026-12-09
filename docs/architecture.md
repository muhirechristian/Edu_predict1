# Architecture, API and deployment

## How the parts fit

```
Browser (React, port 5173) --/api--> FastAPI (port 8000) --> SQLite and files in backend/storage
```

## API

| Method and path | Purpose |
|---|---|
| GET `/api/health` | Is the server up and a model ready |
| GET `/api/dataset` | Summary of the selected dataset |
| GET `/api/datasets` | List datasets |
| POST `/api/datasets/preview`, `/api/datasets` | Check, then save an upload |
| POST `/api/datasets/{id}/activate` | Select a dataset |
| DELETE `/api/datasets/{id}` | Delete an upload |
| GET `/api/datasets/example.csv` | Synthetic example file |
| GET `/api/session`, POST `/api/login`, `/api/logout` | Optional password login |
| POST `/api/whatif` | Prediction that is not saved |
| POST `/api/train?tune=true` | Train four models, optionally tuned |
| GET `/api/models`, POST `/api/models/{id}/activate` | Registry and model choice |
| POST `/api/predict`, GET `/api/predictions` | Single prediction and history |
| GET `/api/predictions/{id}/explanation` | SHAP for one prediction |
| GET `/api/explain/global`, `/api/fairness` | Model explanation and group errors |
| POST `/api/batch/preview`, `/api/batch/predict` | CSV predictions |
| GET `/api/reports/{type}/preview`, `/api/reports/{type}/charts/{chart}.png` | Report on screen |
| POST `/api/reports/{type}/export` | Download a report |
| GET `/api/report-history` | Past exports |

With the server running, http://127.0.0.1:8000/docs shows every request and response.

## Database

| Table | Holds |
|---|---|
| `models` | Registry; `is_active` marks the one in use |
| `predictions` | Inputs and result of single predictions, linked to a model |
| `datasets` | Name, provenance and size of uploads (rows are in CSV files) |
| `settings` | Which dataset is selected |
| `reports` | Export history |

Tables are created if missing. There is no migration system: changing an existing column would need one.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `EDUPREDICT_API_PORT` | 8000 | Backend port |
| `EDUPREDICT_DB_PATH` | `backend/storage/edupredict.db` | Database; models and datasets sit beside it |
| `EDUPREDICT_RANDOM_SEED` | 42 | Reproducibility |
| `EDUPREDICT_MAX_UPLOAD_MB` | 2 | Largest upload |
| `EDUPREDICT_PASSWORD` | none | Turns on login (12+ characters) |
| `EDUPREDICT_ALLOWED_HOSTS` | none | Extra host names the server answers to |
| `EDUPREDICT_HOST` | 127.0.0.1 | 0.0.0.0 accepts other computers; needs a password |

## Security

- On your own computer there is no login by default. The server listens locally only.
- With `EDUPREDICT_PASSWORD`, every data request needs a signed, HttpOnly cookie lasting 8 hours. Five wrong passwords lock sign-in for five minutes, **for everyone**.
- It is **one shared password**: no individual accounts, roles or record of who did what.
- Requests from other websites and unknown host names are refused.
- Storage is not encrypted. Model files can run code when loaded, so never copy `.joblib` files into storage.

## Deployment

One container serves both the website and the API (`Dockerfile`). **It has not been built or run yet**, because Docker is not installed on the development computer.

A host needs to provide:

1. Docker support and **HTTPS**.
2. A **persistent disk** mounted at `/data`, or models, history and uploads vanish on restart.
3. `EDUPREDICT_PASSWORD` set as a secret and `EDUPREDICT_ALLOWED_HOSTS` set to the site's host name.
4. One running instance (SQLite and sign-ins are not shared between copies).

Health check: `GET /api/health` (the host name used must be allowed). After the first start, sign in and train a model.

Vercel alone cannot run this backend or keep its database.

A public demo should use synthetic data only. Real student records need individual accounts, encryption, backups, a retention rule and legal approval first.

## Ethics

Predictions may prompt an offer of help. They must not rank, exclude or discipline a student. Students and families should know if such a tool is used and be able to challenge it.
