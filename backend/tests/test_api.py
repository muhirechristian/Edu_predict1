import pytest
from fastapi.testclient import TestClient

import io
from concurrent.futures import ThreadPoolExecutor

import pandas as pd
from openpyxl import load_workbook
from pypdf import PdfReader

from app import data, fairness, ml, reports
from app.config import Settings, load_settings
from app.main import create_app

STUDENT = {
    "attendance_rate": 90, "study_hours_per_week": 12, "assignment_completion": 80,
    "previous_term_score": 65, "continuous_assessment_score": 68,
    "distance_to_school_km": 2, "has_textbooks": "yes", "school_location": "rural",
}


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    settings = Settings(db_path=tmp_path_factory.mktemp("db") / "test.db", seed=42, port=8000)
    return TestClient(create_app(settings))


@pytest.fixture(scope="module")
def trained(client):
    response = client.post("/api/train")
    assert response.status_code == 201
    return response.json()


def test_data_is_reproducible_and_has_no_leaking_columns():
    assert data.generate(seed=1).equals(data.generate(seed=1))
    assert set(data.generate().columns) == set(data.FEATURES + data.GROUP_COLUMNS + [data.TARGET])
    assert "gender" not in data.FEATURES


def test_dataset_is_labelled_synthetic(client):
    body = client.get("/api/dataset").json()
    assert body["synthetic"] is True
    assert sum(body["class_distribution"].values()) == body["rows"]


def test_preprocessing_learns_from_training_rows_only():
    frame = data.generate(200)
    train = frame.iloc[:100]
    pipeline = ml.make_pipeline(ml.algorithms(0)["logistic_regression"])
    pipeline.fit(train[data.FEATURES], train[data.TARGET])
    imputer = pipeline["preprocess"].named_transformers_["numeric"]["impute"]
    assert list(imputer.statistics_) == list(train[data.NUMERIC].median())


def test_predict_before_training_is_refused(tmp_path):
    fresh = TestClient(create_app(Settings(db_path=tmp_path / "a.db", seed=42, port=8000)))
    assert fresh.post("/api/predict", json=STUDENT).status_code == 409


def test_training_registers_four_models_with_one_active(client, trained):
    models = client.get("/api/models").json()
    assert len(models) == 4
    assert [m["id"] for m in models if m["is_active"]] == [trained["best_model_id"]]
    for model in models:
        assert 0.5 < model["metrics"]["test_f1_macro"] <= 1


def test_prediction_is_returned_and_saved(client, trained):
    body = client.post("/api/predict", json=STUDENT).json()
    assert body["predicted_category"] in data.CLASSES
    assert sum(body["probabilities"].values()) == pytest.approx(1)
    assert client.get("/api/predictions").json()[0]["id"] == body["id"]


def test_missing_optional_value_is_imputed(client, trained):
    assert client.post("/api/predict", json={**STUDENT, "attendance_rate": None}).status_code == 201


@pytest.mark.parametrize("change", [{"attendance_rate": 150}, {"has_textbooks": "maybe"}, {"gender": "female"}])
def test_bad_input_is_rejected(client, trained, change):
    assert client.post("/api/predict", json={**STUDENT, **change}).status_code == 422


def test_retraining_does_not_replace_the_active_model(client, trained):
    again = client.post("/api/train").json()
    assert again["activated"] is False
    active = [m["id"] for m in client.get("/api/models").json() if m["is_active"]]
    assert active == [trained["best_model_id"]]
    assert client.post(f"/api/models/{again['best_model_id']}/activate").status_code == 200
    assert client.post("/api/models/9999/activate").status_code == 404


def test_invalid_setting_is_reported(monkeypatch):
    monkeypatch.setenv("EDUPREDICT_API_PORT", "abc")
    with pytest.raises(ValueError, match="EDUPREDICT_API_PORT"):
        load_settings()


@pytest.mark.parametrize("algorithm", ["logistic_regression", "decision_tree", "random_forest", "gradient_boosting"])
def test_explanation_adds_up_to_the_saved_probability(client, trained, algorithm):
    model = next(m for m in client.get("/api/models").json() if m["algorithm"] == algorithm)
    client.post(f"/api/models/{model['id']}/activate")
    made = client.post("/api/predict", json={**STUDENT, "attendance_rate": None}).json()
    body = client.get(f"/api/predictions/{made['id']}/explanation").json()
    assert body["model_id"] == model["id"]
    assert len(body["contributions"]) == len(data.FEATURES)
    assert body["probability"] == pytest.approx(made["probabilities"][made["predicted_category"]], abs=1e-6)


def test_global_importance_covers_every_feature(client, trained):
    body = client.get("/api/explain/global").json()
    assert {i["feature"] for i in body["importance"]} == set(data.FEATURES)
    assert [s["feature"] for s in body["summary"]] == [i["feature"] for i in body["importance"]]
    for row in body["summary"]:
        assert len(row["points"]) == body["students"]
        assert all(v is None or 0 <= v <= 1 for _, v in row["points"])
    assert client.get("/api/predictions/99999/explanation").status_code == 404


def test_fairness_groups_add_up(client, trained):
    body = client.get("/api/fairness").json()
    assert {a["attribute"] for a in body["attributes"]} == {"gender", "school_location"}
    for attribute in body["attributes"]:
        assert sum(g["students"] for g in attribute["groups"].values()) == body["test_students"]


def test_group_metrics_match_a_hand_count():
    actual = pd.Series(["At-Risk", "At-Risk", "Developing", "Proficient"])
    predicted = pd.Series(["At-Risk", "Developing", "At-Risk", "Proficient"])
    result = fairness.group_metrics(actual, predicted)
    for metric in ["accuracy", "precision", "recall", "false_positive_rate", "false_negative_rate"]:
        assert result[metric]["value"] == 0.5
    assert result["small_sample"] is True
    none_at_risk = fairness.group_metrics(pd.Series(["Proficient"]), pd.Series(["Proficient"]))
    assert none_at_risk["recall"]["value"] is None  # undefined, not zero


HEADER = ",".join(["reference", *data.FEATURES])
GOOD = "S1,90,12,80,65,68,2,yes,rural"
GAPS = "S2,,,,40,42,7,NO,Urban"
BAD = "S3,150,12,80,65,68,2,maybe,rural"
CSV = {"Content-Type": "text/csv"}


def upload(client, text, path="/api/batch/predict", headers=CSV):
    return client.post(path, content=text.encode("utf-8-sig"), headers=headers)


def test_batch_predicts_valid_rows_and_reports_invalid_ones(client, trained):
    before = client.get("/api/predictions").json()
    body = upload(client, "\n".join([HEADER, GOOD, GAPS, BAD, "S4,1,2"])).json()
    assert [r["reference"] for r in body["results"]] == ["S1", "S2"]
    assert [r["row"] for r in body["invalid"]] == [3, 4]
    assert sum(body["summary"].values()) == 2 and body["total"] == 4
    single = client.post("/api/predict", json=STUDENT).json()
    assert body["results"][0]["probabilities"] == pytest.approx(single["probabilities"])
    assert len(client.get("/api/predictions").json()) == min(len(before) + 1, 20)  # only the single one


def test_batch_preview_ignores_and_reports_extra_columns(client):
    text = f"{HEADER},name\n{GOOD},Someone"
    response = upload(client, text, "/api/batch/preview")
    assert response.json()["ignored_columns"] == ["name"]
    assert response.json()["valid_count"] == 1
    assert "Someone" not in response.text


@pytest.mark.parametrize("text", ["", HEADER, "a,b\n1,2", f"{HEADER}\n" + "\n".join([GOOD] * 5001)])
def test_unusable_files_are_refused(client, text):
    assert upload(client, text).status_code == 422


def test_upload_limits(client):
    assert upload(client, "x" * (2 * 1024 * 1024 + 1)).status_code == 413
    assert upload(client, HEADER, headers={"Content-Type": "text/plain"}).status_code == 415


@pytest.mark.parametrize("kind", list(reports.TYPES))
def test_every_report_type_exports_every_format(client, trained, kind):
    prediction = client.post("/api/predict", json=STUDENT).json()["id"]
    query = f"?prediction_id={prediction}" if kind == "prediction" else ""
    preview = client.get(f"/api/reports/{kind}/preview{query}").json()
    assert "SYNTHETIC" in preview["notice"]
    joiner = "&" if query else "?"
    files = {}
    for fmt in ["pdf", "xlsx", "csv", "json"]:
        response = client.post(f"/api/reports/{kind}/export{query}{joiner}format={fmt}")
        assert response.status_code == 200, response.text
        assert f".{fmt}" in response.headers["content-disposition"]
        files[fmt] = response.content
    assert "SYNTHETIC" in PdfReader(io.BytesIO(files["pdf"])).pages[0].extract_text()
    assert "About" in load_workbook(io.BytesIO(files["xlsx"])).sheetnames
    assert preview["title"] in files["csv"].decode("utf-8-sig")
    for section in preview["sections"]:
        for chart in section["charts"]:
            image = client.get(f"/api/reports/{kind}/charts/{chart['id']}.png{query}")
            assert image.content.startswith(b"\x89PNG")


def test_report_numbers_match_the_model_registry(client, trained):
    model = next(m for m in client.get("/api/models").json() if m["is_active"])
    report = client.get("/api/reports/evaluation/preview").json()
    metrics = next(t for s in report["sections"] for t in s["tables"] if t["title"] == "Metrics")
    assert dict(metrics["rows"])["Test accuracy"] == round(model["metrics"]["test_accuracy"], 3)


def test_report_errors_and_history(client, trained):
    assert client.get("/api/reports/nonsense/preview").status_code == 404
    assert client.get("/api/reports/prediction/preview").status_code == 422
    assert client.post("/api/reports/dataset/export?format=exe").status_code == 422
    client.post("/api/reports/dataset/export?format=csv")
    assert client.get("/api/report-history").json()[0]["report_type"] == "dataset"


def payload(frame, **changes):
    return {"name": "Test upload", "provenance": "Generated inside the test suite.", "synthetic": True,
            "authorised": True, "csv": frame.to_csv(index=False), **changes}


def test_dataset_upload_select_train_and_delete(tmp_path):
    client = TestClient(create_app(Settings(db_path=tmp_path / "d.db", seed=42, port=8000)))
    client.post("/api/train")
    original = client.get("/api/models").json()[0]["dataset_id"]
    frame = data.generate(300, seed=7).drop(columns="gender").assign(name="Someone")
    preview = client.post("/api/datasets/preview", json=payload(frame)).json()
    assert preview["ignored_columns"] == ["name"] and not preview["problems"]
    assert client.get("/api/datasets").json()[0]["is_active"]  # preview saves nothing
    assert len(client.get("/api/datasets").json()) == 1

    added = client.post("/api/datasets", json=payload(frame)).json()
    stored = (tmp_path / "datasets" / f"{added['id']}.csv").read_text()
    assert "Someone" not in stored
    client.post(f"/api/datasets/{added['id']}/activate")
    assert client.get("/api/dataset").json()["rows"] == 300
    # The model in use still describes its own data.
    assert "Built-in" in str(client.get("/api/reports/executive/preview").json())

    trained = client.post("/api/train").json()
    assert trained["dataset_id"] == added["id"] != original
    client.post(f"/api/models/{trained['best_model_id']}/activate")
    fairness_body = client.get("/api/fairness").json()
    assert fairness_body["missing_attributes"] == ["gender"] and fairness_body["test_students"] == 60
    assert client.get("/api/explain/global").status_code == 200
    for kind in ["complete", "eda"]:
        assert client.post(f"/api/reports/{kind}/export?format=pdf").status_code == 200

    url = f"/api/datasets/{added['id']}"
    assert client.delete(url).status_code == 409
    client.post(f"/api/datasets/{original}/activate")
    assert client.delete(url).status_code == 409  # model in use needs it
    client.post("/api/models/1/activate")
    assert client.delete(url).status_code == 200
    assert not (tmp_path / "datasets" / f"{added['id']}.csv").exists()
    client.post(f"/api/models/{trained['best_model_id']}/activate")
    assert client.get("/api/fairness").status_code == 503
    assert client.delete(f"/api/datasets/{original}").status_code == 404


def test_bad_datasets_are_not_saved(client):
    frame = data.generate(300, seed=7)
    broken = frame.copy()
    broken.loc[0, "performance_category"] = "Excellent"
    assert client.post("/api/datasets/preview", json=payload(broken)).json()["invalid_count"] == 1
    assert client.post("/api/datasets", json=payload(broken)).status_code == 422
    assert client.post("/api/datasets", json=payload(frame, authorised=False)).status_code == 422
    assert client.post("/api/datasets", json=payload(frame.head(20))).status_code == 422
    assert client.post("/api/datasets", json=payload(frame.assign(attendance_rate=1))).status_code == 422
    assert client.post("/api/datasets", json=payload(frame.drop(columns="performance_category"))).status_code == 422
    assert client.post("/api/datasets", json=payload(frame, name="a")).status_code == 422
    assert len(client.get("/api/datasets").json()) == 1


def test_many_charts_can_be_requested_at_once(client):
    report = client.get("/api/reports/eda/preview").json()
    ids = [c["id"] for s in report["sections"] for c in s["charts"]]
    with ThreadPoolExecutor(8) as pool:
        codes = list(pool.map(lambda i: client.get(f"/api/reports/eda/charts/{i}.png").status_code, ids))
    assert codes == [200] * len(ids)


def test_other_websites_cannot_change_anything(client, trained):
    count = len(client.get("/api/models").json())
    assert client.post("/api/train", headers={"Origin": "https://evil.example"}).status_code == 403
    assert client.post("/api/train", headers={"Origin": "null"}).status_code == 403
    assert len(client.get("/api/models").json()) == count
    assert client.post("/api/predict", json=STUDENT, headers={"Origin": "http://localhost:5173"}).status_code == 201
    assert client.get("/api/health", headers={"Host": "evil.example"}).status_code == 400


PASSWORD = "a-long-test-password"


def test_password_protects_the_api(tmp_path):
    app = create_app(Settings(db_path=tmp_path / "p.db", seed=42, port=8000, password=PASSWORD))
    # Away from this computer the cookie must only travel over HTTPS.
    assert "Secure" in TestClient(app).post("/api/login", json={"password": PASSWORD}).headers["set-cookie"]
    client = TestClient(app, base_url="http://localhost")
    assert client.get("/api/session").json() == {"login_required": True, "signed_in": False}
    for path in ["/api/models", "/api/predictions", "/api/datasets/example.csv"]:
        assert client.get(path).status_code == 401
    assert client.post("/api/train").status_code == 401
    assert client.get("/openapi.json").status_code == 404
    client.cookies.set("edupredict_session", "9999999999.forged")
    assert client.get("/api/models").status_code == 401
    client.cookies.clear()
    assert client.post("/api/login", json={"password": "nope"}).status_code == 401
    response = client.post("/api/login", json={"password": PASSWORD})
    assert "HttpOnly" in response.headers["set-cookie"] and "SameSite=strict" in response.headers["set-cookie"]
    assert client.get("/api/models").status_code == 200
    client.post("/api/logout")
    assert client.get("/api/models").status_code == 401
    for _ in range(5):
        client.post("/api/login", json={"password": "nope"})
    assert client.post("/api/login", json={"password": PASSWORD}).status_code == 429


def test_unsafe_settings_are_refused(tmp_path):
    with pytest.raises(ValueError, match="12 characters"):
        Settings(db_path=tmp_path / "x.db", seed=1, port=1, password="short")
    with pytest.raises(ValueError, match="EDUPREDICT_PASSWORD"):
        Settings(db_path=tmp_path / "x.db", seed=1, port=1, host="0.0.0.0")


def test_what_if_matches_predict_but_saves_nothing(client, trained):
    saved = client.post("/api/predict", json=STUDENT).json()
    before = client.get("/api/predictions?limit=200").json()
    tried = client.post("/api/whatif", json=STUDENT).json()
    assert tried["probabilities"] == pytest.approx(saved["probabilities"])
    assert client.get("/api/predictions?limit=200").json() == before


def test_tuning_and_calibration_are_recorded():
    results, _ = ml.train_all(data.generate(300), 42, tune=True)
    for name, result in results.items():
        metrics = result["metrics"]
        assert set(metrics["chosen_settings"]) == {k.removeprefix("model__") for k in ml.GRIDS[name]}
        assert 0 <= metrics["calibration"]["brier_score"] <= 2
        assert sum(b["students"] for b in metrics["calibration"]["at_risk_bins"]) == metrics["test_rows"]
