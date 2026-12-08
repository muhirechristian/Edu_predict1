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
| POST `/api/train` | Train four models |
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

## Security today

- No login. The server listens on this computer only, rejects other host names, and refuses changes requested by other websites. Anyone using this computer can use the app.
- Storage is not encrypted.
- Model files can run code when loaded, so never copy `.joblib` files from elsewhere into storage.

## Deployment: not ready

Do not put the backend on the internet as it is. First it needs:

1. Login and roles.
2. HTTPS, rate limits, and the allowed host names in `backend/app/main.py` changed to the real ones.
3. A host that runs Python continuously with a **persistent disk** for the database, models and datasets.
4. Backups and a data-retention rule.

The frontend (`npm --prefix frontend run build`, output `frontend/dist`) is static and could go on Vercel as `edupredict-rwanda`, with `/api` forwarded to the backend host. Vercel hosting the frontend does not host this backend or its database.

## Ethics

Predictions may prompt an offer of help. They must not rank, exclude or discipline a student. Students and families should know if such a tool is used and be able to challenge it.
