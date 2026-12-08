# Reports and exports explained

**Problem:** results on a screen are hard to share or check later.

## One report, several formats

`backend/app/reports.py` collects text, tables and charts from the app's own data into one structure. `backend/app/renderers.py` turns that structure into files. Because every format starts from the same content, they agree.

| Format | Good for |
|---|---|
| PDF | Reading and printing |
| Excel (XLSX) | One sheet per table |
| CSV | All tables in one plain file |
| JSON | Other programs |
| PNG | One chart for a slide (from the preview) |

Excel, CSV and JSON hold the data, not chart pictures (JSON holds each chart's numbers).

## Flow

`GET /api/reports/{type}/preview` shows it on screen. `POST /api/reports/{type}/export?format=pdf` builds the file. The `reports` table records type, format, model and file name, not the file itself.

Model reports use the model **in use at that moment**. The preview and a later download are built separately, so switching models in between changes the content. A prediction report uses the model that made that prediction.

## Reading the exploratory charts

- **Histogram:** how many students fall in each range of a value.
- **Correlation:** from -1 to 1. Previous term score and continuous assessment are about 0.83 because the synthetic generator builds one from the other. Correlation is not causation.

## Try it

Open *Reports & Exports*, choose *Executive Summary*, press *Preview*, then *Download PDF*. A "Student Prediction" report needs a saved prediction.

## Common errors

409: train a model first. 422: choose a prediction. 502: the backend is stopped or starting. A first SHAP report can take a while.
