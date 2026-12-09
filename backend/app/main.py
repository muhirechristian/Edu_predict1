"""EduPredict Rwanda API. No authentication yet: run on your own computer only."""
import json
import re
from types import SimpleNamespace
from typing import Literal
from urllib.parse import urlsplit
from uuid import uuid4

import joblib
from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from . import auth, batch, data, datasets, db, explain, fairness, ml, renderers, reports
from .config import ROOT, Settings, load_settings

Percent = Field(ge=0, le=100)


class StudentFeatures(BaseModel):
    model_config = ConfigDict(extra="forbid")  # reject misspelled field names

    attendance_rate: float | None = Percent
    study_hours_per_week: float | None = Field(ge=0, le=80)
    assignment_completion: float | None = Percent
    previous_term_score: float = Percent
    continuous_assessment_score: float = Percent
    distance_to_school_km: float = Field(ge=0, le=100)
    has_textbooks: Literal["yes", "no"]
    school_location: Literal["rural", "urban"]


class Login(BaseModel):
    password: str = Field(max_length=200)


class DatasetUpload(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(min_length=3, max_length=80)
    provenance: str = Field(min_length=10, max_length=500)
    synthetic: bool
    authorised: bool
    skip_invalid: bool = False
    csv: str


# Names the server answers to without extra configuration.
LOCAL_HOSTS = ["127.0.0.1", "localhost"]


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    guard = auth.Auth(settings.password) if settings.password else None
    # The interactive API page is only for development, so it is off when a password is set.
    app = FastAPI(title="EduPredict Rwanda API", version="0.2.0",
                  docs_url=None if guard else "/docs", redoc_url=None, openapi_url=None if guard else "/openapi.json")
    own_hosts = [*LOCAL_HOSTS, *settings.allowed_hosts]
    # Blocks another website that points its own domain name at this computer ("DNS rebinding").
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=[*own_hosts, "testserver"])

    @app.middleware("http")
    async def refuse_other_websites(request: Request, call_next):
        # Browsers say which site sent a request. Another site must not train, change or delete anything.
        origin = request.headers.get("origin")
        if request.method not in ("GET", "HEAD", "OPTIONS") and origin and urlsplit(origin).hostname not in own_hosts:
            return JSONResponse({"detail": "Requests from other websites are not allowed."}, status_code=403)
        path = request.url.path
        if guard and path.startswith("/api/") and path not in ("/api/health", "/api/session", "/api/login"):
            if not guard.valid(request.cookies.get(auth.COOKIE)):
                return JSONResponse({"detail": "Please sign in."}, status_code=401)
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        if path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/api/session")
    def session(request: Request):
        return {"login_required": guard is not None,
                "signed_in": guard is None or guard.valid(request.cookies.get(auth.COOKIE))}

    @app.post("/api/login")
    def login(body: Login, request: Request, response: Response):
        if guard is None:
            return {"signed_in": True}
        if guard.locked():
            raise HTTPException(429, "Too many wrong passwords. Wait five minutes.")
        if not guard.check(body.password):
            raise HTTPException(401, "Wrong password.")
        response.set_cookie(auth.COOKIE, guard.issue(), max_age=auth.LIFETIME, httponly=True, samesite="strict",
                            secure=request.url.hostname not in LOCAL_HOSTS)
        return {"signed_in": True}

    @app.post("/api/logout")
    def logout(response: Response):
        response.delete_cookie(auth.COOKIE)
        return {"signed_in": False}

    def meta_for(con, dataset_id: str) -> dict:
        if dataset_id == data.DATASET_ID:
            return data.BUILTIN
        row = con.execute("SELECT * FROM datasets WHERE id = ?", (dataset_id,)).fetchone()
        if row is None:
            raise HTTPException(503, "The dataset this needs has been deleted. Train and activate a new model.")
        return dict(row)

    def active_dataset(con) -> str:
        row = con.execute("SELECT value FROM settings WHERE key = 'active_dataset'").fetchone()
        return row["value"] if row else data.DATASET_ID

    def frame_for(dataset_id: str, seed: int):
        try:
            return datasets.load(settings.dataset_dir, dataset_id, seed)
        except FileNotFoundError:
            raise HTTPException(503, "The dataset file is missing. Select another dataset.") from None

    def current() -> tuple[dict, object]:
        with db.connect(settings.db_path) as con:
            meta = meta_for(con, active_dataset(con))
        return meta, frame_for(meta["id"], settings.seed)

    async def limited_body(request: Request, content_type: str) -> bytes:
        if request.headers.get("content-type", "").split(";")[0].strip() != content_type:
            raise HTTPException(415, f"Send the file as {content_type}.")
        content = bytearray()
        # JSON escaping can make a file a little bigger than it is on disk.
        limit = settings.max_upload_mb * 1024 * 1024 * (2 if content_type == "application/json" else 1)
        async for chunk in request.stream():
            content.extend(chunk)
            if len(content) > limit:
                raise HTTPException(413, f"The file is larger than {settings.max_upload_mb} MB.")
        return bytes(content)

    async def read_dataset(request: Request):
        body = await limited_body(request, "application/json")
        try:
            upload = DatasetUpload.model_validate_json(body)
        except ValueError as error:
            fields = ", ".join(str(e["loc"][-1]) for e in error.errors() if e["loc"]) or "request"
            raise HTTPException(422, f"Please check: {fields}. A name needs 3 characters and provenance 10.") from None
        if len(upload.csv.encode()) > settings.max_upload_mb * 1024 * 1024:
            raise HTTPException(413, f"The file is larger than {settings.max_upload_mb} MB.")
        try:
            report, frame = datasets.validate(upload.csv, StudentFeatures)
        except ValueError as error:
            raise HTTPException(422, str(error)) from None
        return upload, report, frame

    @app.get("/api/datasets")
    def list_datasets():
        with db.connect(settings.db_path) as con:
            active = active_dataset(con)
            stored = [dict(r) for r in con.execute("SELECT * FROM datasets ORDER BY uploaded_at DESC")]
        builtin = {**data.BUILTIN, "rows": len(data.generate(seed=settings.seed)), "uploaded_at": None}
        return [{**d, "synthetic": bool(d["synthetic"]), "is_active": d["id"] == active} for d in [builtin, *stored]]

    @app.get("/api/datasets/example.csv")
    def example_dataset():
        return Response(data.generate(n=300, seed=settings.seed).to_csv(index=False), media_type="text/csv",
                        headers={"Content-Disposition": 'attachment; filename="edupredict-synthetic-example.csv"'})

    @app.post("/api/datasets/preview")
    async def preview_dataset(request: Request):
        return (await read_dataset(request))[1]

    @app.post("/api/datasets", status_code=201)
    async def add_dataset(request: Request):
        upload, report, rows = await read_dataset(request)
        if not upload.authorised:
            raise HTTPException(422, "Confirm that you are allowed to use this data.")
        if report["problems"]:
            raise HTTPException(422, " ".join(report["problems"]))
        if report["invalid_count"] and not upload.skip_invalid:
            raise HTTPException(422, f"{report['invalid_count']} rows are invalid. Fix them or choose to leave them out.")
        dataset_id = f"upload-{uuid4().hex[:12]}"
        settings.dataset_dir.mkdir(parents=True, exist_ok=True)
        rows.to_csv(settings.dataset_dir / f"{dataset_id}.csv", index=False)
        with db.connect(settings.db_path) as con:
            con.execute("INSERT INTO datasets (id, name, provenance, synthetic, rows) VALUES (?, ?, ?, ?, ?)",
                        (dataset_id, upload.name, upload.provenance, int(upload.synthetic), len(rows)))
        return {"id": dataset_id, "rows": len(rows), "left_out": report["invalid_count"]}

    @app.post("/api/datasets/{dataset_id}/activate")
    def activate_dataset(dataset_id: str):
        with db.connect(settings.db_path) as con:
            if dataset_id != data.DATASET_ID and not con.execute(
                    "SELECT 1 FROM datasets WHERE id = ?", (dataset_id,)).fetchone():
                raise HTTPException(404, "Dataset not found.")
            con.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('active_dataset', ?)", (dataset_id,))
        return {"active_dataset_id": dataset_id}

    @app.delete("/api/datasets/{dataset_id}")
    def delete_dataset(dataset_id: str):
        with db.connect(settings.db_path) as con:
            # Only IDs found in the table reach the file system.
            if not re.fullmatch(r"upload-[0-9a-f]{12}", dataset_id) or not con.execute(
                    "SELECT 1 FROM datasets WHERE id = ?", (dataset_id,)).fetchone():
                raise HTTPException(404, "Uploaded dataset not found.")
            if active_dataset(con) == dataset_id:
                raise HTTPException(409, "This dataset is selected. Select another one first.")
            if con.execute("SELECT 1 FROM models WHERE is_active = 1 AND dataset_id = ?", (dataset_id,)).fetchone():
                raise HTTPException(409, "The model in use was trained on this dataset. Use another model first.")
            (settings.dataset_dir / f"{dataset_id}.csv").unlink(missing_ok=True)
            con.execute("DELETE FROM datasets WHERE id = ?", (dataset_id,))
        return {"deleted": dataset_id}

    explainers: dict[int, explain.Explainer] = {}

    def find_model(con, model_id: int | None = None):
        """The requested model, or the active one."""
        if model_id is None:
            row = con.execute("SELECT * FROM models WHERE is_active = 1").fetchone()
        else:
            row = con.execute("SELECT * FROM models WHERE id = ?", (model_id,)).fetchone()
        if row is None:
            raise HTTPException(409, "No trained model yet. Call POST /api/train first.")
        if not (settings.model_dir / row["file_name"]).is_file():
            raise HTTPException(503, "The model file is missing. Train again and activate a new model.")
        return row

    def load(model):
        # joblib files can run code when loaded: only load files this app wrote.
        return joblib.load(settings.model_dir / model["file_name"])

    def split_for(model):
        # The data and seed the model was trained with, not whatever is selected now.
        with db.connect(settings.db_path) as con:
            meta_for(con, model["dataset_id"])
        return ml.split(frame_for(model["dataset_id"], model["seed"]), model["seed"])

    def explainer_for(model) -> explain.Explainer:
        if model["id"] not in explainers:
            train, _ = split_for(model)
            explainers[model["id"]] = explain.Explainer(load(model), train, model["seed"])
        return explainers[model["id"]]

    def about(model) -> dict:
        return {"model_id": model["id"], "algorithm": model["algorithm"]}

    @app.get("/api/explain/global")
    def explain_global():
        with db.connect(settings.db_path) as con:
            model = find_model(con)
        _, test = split_for(model)
        return {**about(model), **explainer_for(model).overall(test)}

    @app.get("/api/predictions/{prediction_id}/explanation")
    def explain_prediction(prediction_id: int):
        with db.connect(settings.db_path) as con:
            row = con.execute("SELECT * FROM predictions WHERE id = ?", (prediction_id,)).fetchone()
            if row is None:
                raise HTTPException(404, "Prediction not found.")
            model = find_model(con, row["model_id"])  # the model that made it
        saved = db.as_dict(row)
        return {**about(model), "prediction_id": prediction_id,
                **explainer_for(model).one(saved["inputs"], saved["predicted_category"])}

    @app.get("/api/fairness")
    def fairness_report():
        with db.connect(settings.db_path) as con:
            model = find_model(con)
        _, test = split_for(model)
        return {**about(model), **fairness.analyse(load(model), test)}

    @app.get("/api/health")
    def health():
        with db.connect(settings.db_path) as con:
            active = con.execute("SELECT id FROM models WHERE is_active = 1").fetchone()
        return {"status": "ok", "model_ready": active is not None}

    @app.get("/api/dataset")
    def dataset():
        meta, frame = current()
        return data.summarize(frame, meta)

    @app.post("/api/whatif")
    def what_if(student: StudentFeatures):
        """The same prediction as /api/predict, but nothing is saved."""
        with db.connect(settings.db_path) as con:
            model = find_model(con)
        return {**about(model), **ml.predict_one(load(model), student.model_dump())}

    @app.post("/api/train", status_code=201)
    def train(tune: bool = False):
        """Train all algorithms. A model that is already active stays active."""
        meta, frame = current()
        results, best = ml.train_all(frame, settings.seed, tune)
        settings.model_dir.mkdir(parents=True, exist_ok=True)
        saved = {}
        with db.connect(settings.db_path) as con:
            has_active = con.execute("SELECT 1 FROM models WHERE is_active = 1").fetchone()
            for name, result in results.items():
                file_name = f"{name}-{uuid4().hex}.joblib"
                joblib.dump(result["pipeline"], settings.model_dir / file_name)
                cursor = con.execute(
                    "INSERT INTO models (algorithm, dataset_id, seed, features, metrics, file_name, is_active)"
                    " VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (name, meta["id"], settings.seed, json.dumps(data.FEATURES),
                     json.dumps(result["metrics"]), file_name, int(name == best and not has_active)))
                saved[name] = cursor.lastrowid
        return {"best_by_cross_validation": best, "best_model_id": saved[best],
                "activated": not has_active, "model_ids": saved, "dataset_id": meta["id"]}

    @app.get("/api/models")
    def models():
        with db.connect(settings.db_path) as con:
            rows = con.execute("SELECT * FROM models ORDER BY id DESC").fetchall()
        return [{k: v for k, v in db.as_dict(r).items() if k != "file_name"} for r in rows]

    @app.post("/api/models/{model_id}/activate")
    def activate(model_id: int):
        with db.connect(settings.db_path) as con:
            if not con.execute("SELECT 1 FROM models WHERE id = ?", (model_id,)).fetchone():
                raise HTTPException(404, "Model not found.")
            con.execute("UPDATE models SET is_active = (id = ?)", (model_id,))
        return {"active_model_id": model_id}

    @app.post("/api/predict", status_code=201)
    def predict(student: StudentFeatures):
        with db.connect(settings.db_path) as con:
            model = find_model(con)
            inputs = student.model_dump()
            result = ml.predict_one(load(model), inputs)
            cursor = con.execute(
                "INSERT INTO predictions (model_id, inputs, predicted_category, probabilities) VALUES (?, ?, ?, ?)",
                (model["id"], json.dumps(inputs), result["predicted_category"],
                 json.dumps(result["probabilities"])))
        return {"id": cursor.lastrowid, "model_id": model["id"], "algorithm": model["algorithm"], **result,
                "notice": "A model estimate, not an actual outcome or a decision."}

    async def read_upload(request: Request) -> dict:
        # Requiring text/csv also stops other websites posting here with a plain form.
        content = await limited_body(request, "text/csv")
        try:
            return batch.parse(content, StudentFeatures)
        except ValueError as error:
            raise HTTPException(422, str(error)) from None

    @app.post("/api/batch/preview")
    async def batch_preview(request: Request):
        parsed = await read_upload(request)
        return {**parsed, "valid_count": len(parsed["valid"]), "valid": parsed["valid"][:5]}

    @app.post("/api/batch/predict")
    async def batch_predict(request: Request):
        """Predict every valid row. Batch results are returned, not saved."""
        parsed = await read_upload(request)
        with db.connect(settings.db_path) as con:
            model = find_model(con)
        results = []
        if parsed["valid"]:
            predicted = ml.predict_many(load(model), [r["inputs"] for r in parsed["valid"]])
            results = [{**row, **result} for row, result in zip(parsed["valid"], predicted)]
        return {**about(model), "total": parsed["total"], "results": results,
                "invalid": parsed["invalid"], "ignored_columns": parsed["ignored_columns"],
                "summary": {c: sum(r["predicted_category"] == c for r in results) for c in data.CLASSES}}

    def build_report(kind: str, prediction_id: int | None) -> tuple[dict, int | None]:
        if kind not in reports.TYPES:
            raise HTTPException(404, "Unknown report type.")
        saved = model = None
        with db.connect(settings.db_path) as con:
            if kind == "prediction":
                if prediction_id is None:
                    raise HTTPException(422, "Choose a saved prediction for this report.")
                row = con.execute("SELECT * FROM predictions WHERE id = ?", (prediction_id,)).fetchone()
                if row is None:
                    raise HTTPException(404, "Prediction not found.")
                saved = db.as_dict(row)
            if kind in reports.NEEDS_MODEL:
                model = find_model(con, saved["model_id"] if saved else None)
            everything = [db.as_dict(r) for r in con.execute("SELECT * FROM models ORDER BY id DESC")]
        with db.connect(settings.db_path) as con:
            # A model report describes the model's own data; data reports describe the selected data.
            dataset_id = model["dataset_id"] if model else active_dataset(con)
            meta = meta_for(con, dataset_id)
        if model:  # scores from different datasets are not comparable
            everything = [m for m in everything if m["dataset_id"] == dataset_id]
        latest = {}
        for item in everything:
            latest.setdefault(item["algorithm"], item)
        shown = {m["id"]: m for m in [*latest.values(), *(m for m in everything if m["is_active"])]}
        source = SimpleNamespace(
            meta=meta,
            version=model["id"] if model else 0,
            frame=lambda: frame_for(dataset_id, model["seed"] if model else settings.seed),
            model=lambda: db.as_dict(model),
            models=lambda: sorted(shown.values(), key=lambda m: m["id"]),
            prediction=lambda: (saved, explainer_for(model).one(saved["inputs"], saved["predicted_category"])),
            overall=lambda: explainer_for(model).overall(split_for(model)[1]),
            fairness=lambda: fairness.analyse(load(model), split_for(model)[1]),
        )
        return reports.build(kind, source), model["id"] if model else None

    @app.get("/api/reports/{kind}/preview")
    def report_preview(kind: str, prediction_id: int | None = None):
        return build_report(kind, prediction_id)[0]

    @app.get("/api/reports/{kind}/charts/{chart_id}.png")
    def report_chart(kind: str, chart_id: str, prediction_id: int | None = None):
        found = renderers.charts(build_report(kind, prediction_id)[0]).get(chart_id)
        if found is None:
            raise HTTPException(404, "Chart not found.")
        return Response(renderers.png(found), media_type="image/png")

    @app.post("/api/reports/{kind}/export")
    def report_export(kind: str, format: Literal["pdf", "xlsx", "csv", "json"], prediction_id: int | None = None):
        report, model_id = build_report(kind, prediction_id)
        render, media_type = renderers.FORMATS[format]
        content = render(report)
        # The name uses only values from fixed lists and the clock, never user text.
        stamp = report["generated_at"].replace("-", "").replace(":", "").replace(" ", "-").removesuffix("-UTC")
        file_name = f"edupredict-{kind}-{stamp}.{format}"
        with db.connect(settings.db_path) as con:
            con.execute("INSERT INTO reports (report_type, format, model_id, file_name) VALUES (?, ?, ?, ?)",
                        (kind, format, model_id, file_name))
        return Response(content, media_type=media_type,
                        headers={"Content-Disposition": f'attachment; filename="{file_name}"'})

    @app.get("/api/report-history")
    def report_history():
        with db.connect(settings.db_path) as con:
            return [dict(r) for r in con.execute("SELECT * FROM reports ORDER BY id DESC LIMIT 20")]

    @app.get("/api/predictions")
    def predictions(limit: int = Query(20, ge=1, le=200)):
        with db.connect(settings.db_path) as con:
            rows = con.execute("SELECT * FROM predictions ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        return [db.as_dict(r) for r in rows]

    # In production the built website is served by this same server.
    website = ROOT / "frontend" / "dist"
    if website.is_dir():
        app.mount("/", StaticFiles(directory=website, html=True), name="website")

    return app
