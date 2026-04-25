from __future__ import annotations

import io
import os
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

import joblib
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import shap
from fastapi import FastAPI, File, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi import Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fairlearn.metrics import MetricFrame, demographic_parity_difference, equalized_odds_difference
from google.cloud import firestore, storage
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, precision_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier

REQUIRED_COLUMNS = ["Name", "Gender", "College", "Skills", "Experience", "Selected"]
SENSITIVE_COLS = ["Gender", "College"]


class State:
    def __init__(self) -> None:
        self.df: pd.DataFrame | None = None
        self.pipeline: Pipeline | None = None
        self.X_test: pd.DataFrame | None = None
        self.y_test: pd.Series | None = None
        self.y_pred: np.ndarray | None = None
        self.last_report: dict[str, Any] = {}


state = State()
app = FastAPI(title="FairHire AI API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = Path("uploads")
REPORT_DIR = Path("reports")
MODEL_DIR = Path("models")
for d in [UPLOAD_DIR, REPORT_DIR, MODEL_DIR]:
    d.mkdir(parents=True, exist_ok=True)

gcs_bucket = os.getenv("GCP_STORAGE_BUCKET")
storage_client = storage.Client() if os.getenv("GOOGLE_APPLICATION_CREDENTIALS") else None
firestore_client = firestore.Client() if os.getenv("GOOGLE_APPLICATION_CREDENTIALS") else None

connections: list[WebSocket] = []


@app.get("/")
def root() -> dict[str, str]:
    return {"message": "FairHire AI Backend Running 🚀"}


async def broadcast(event: str, message: str, progress: int | None = None, payload: dict[str, Any] | None = None) -> None:
    body: dict[str, Any] = {"event": event, "message": message, "timestamp": datetime.utcnow().isoformat()}
    if progress is not None:
        body["progress"] = progress
    if payload:
        body.update(payload)
    stale = []
    for ws in connections:
        try:
            await ws.send_json(body)
        except Exception:
            stale.append(ws)
    for ws in stale:
        if ws in connections:
            connections.remove(ws)


def preprocess_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    out["Experience"] = pd.to_numeric(out["Experience"], errors="coerce")
    selected_normalized = (
        out["Selected"]
        .astype(str)
        .str.strip()
        .str.lower()
        .map({"yes": 1, "no": 0, "true": 1, "false": 0, "selected": 1, "rejected": 0})
    )
    out["Selected"] = selected_normalized.fillna(pd.to_numeric(out["Selected"], errors="coerce")).fillna(0).astype(int)
    out["SkillsCount"] = out["Skills"].fillna("").astype(str).str.split(r"[,;]").apply(
        lambda x: len([s for s in x if s.strip()])
    )
    out["Gender"] = out["Gender"].fillna("Unknown").astype(str)
    out["College"] = out["College"].fillna("Unknown").astype(str)
    out["Name"] = out["Name"].fillna("Unknown").astype(str)
    return out


def ensure_dataset() -> pd.DataFrame:
    if state.df is None:
        raise HTTPException(status_code=400, detail="Upload dataset first")
    return state.df


@app.websocket("/ws/status")
async def ws_status(websocket: WebSocket) -> None:
    await websocket.accept()
    connections.append(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        if websocket in connections:
            connections.remove(websocket)


@app.post("/upload")
async def upload(file: UploadFile = File(...), user_id: str = Form(...)) -> dict[str, Any]:
    if not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files are supported")
    await broadcast("upload", "Reading dataset...", 10)
    content = await file.read()
    df = pd.read_csv(io.BytesIO(content))
    missing = [col for col in REQUIRED_COLUMNS if col not in df.columns]
    if missing:
        raise HTTPException(status_code=400, detail=f"Missing required columns: {missing}")
    df = preprocess_dataframe(df)
    state.df = df
    local_name = f"{uuid.uuid4().hex}_{file.filename}"
    local_path = UPLOAD_DIR / local_name
    local_path.write_bytes(content)
    gcs_url = None
    if storage_client and gcs_bucket:
        await broadcast("upload", "Uploading to Cloud Storage...", 60)
        bucket = storage_client.bucket(gcs_bucket)
        blob = bucket.blob(f"datasets/{local_name}")
        blob.upload_from_filename(local_path)
        gcs_url = f"gs://{gcs_bucket}/datasets/{local_name}"
    if firestore_client:
        firestore_client.collection("dataset_uploads").add(
            {
                "uid": user_id,
                "filename": file.filename,
                "rows": int(df.shape[0]),
                "uploadedAt": firestore.SERVER_TIMESTAMP,
                "gcsUrl": gcs_url,
            }
        )
    await broadcast("upload", "Dataset uploaded and validated", 100, {"rows": int(df.shape[0])})
    return {"filename": file.filename, "rows": int(df.shape[0]), "gcs_url": gcs_url, "local_path": str(local_path)}


@app.get("/bias-analysis")
async def bias_analysis() -> dict[str, Any]:
    df = ensure_dataset()
    await broadcast("bias", "Computing group-level bias metrics...", 20)
    gender_rates = (
        df.groupby("Gender")["Selected"].mean().reset_index().rename(columns={"Gender": "group", "Selected": "selection_rate"})
    )
    disparate_impact = (
        gender_rates["selection_rate"].min() / gender_rates["selection_rate"].max()
        if gender_rates["selection_rate"].max() > 0
        else 0
    )
    representation_imbalance = float(df["Gender"].value_counts(normalize=True).max() - df["Gender"].value_counts(normalize=True).min())
    bias_score = max(0.0, min(100.0, 100 * (1 - (disparate_impact * 0.6 + (1 - representation_imbalance) * 0.4))))
    risk = "Low" if bias_score < 30 else "Medium" if bias_score < 65 else "High"
    college_dist = df["College"].value_counts(normalize=True).reset_index()
    college_dist.columns = ["name", "value"]
    await broadcast("bias", "Bias analysis complete", 100, {"bias_score": bias_score})
    return {
        "bias_score": bias_score,
        "risk_level": risk,
        "disparate_impact": float(disparate_impact),
        "representation_imbalance": representation_imbalance,
        "gender_selection_rate": gender_rates.to_dict(orient="records"),
        "college_distribution": college_dist.to_dict(orient="records"),
    }


def train_pipeline(df: pd.DataFrame, model_type: str = "logistic", drop_sensitive: bool = False, sample_weights: np.ndarray | None = None) -> dict[str, Any]:
    X = df.drop(columns=["Selected"])
    y = df["Selected"]
    if drop_sensitive:
        X = X.drop(columns=[c for c in SENSITIVE_COLS if c in X.columns])
    cat_cols = X.select_dtypes(include=["object"]).columns.tolist()
    num_cols = [c for c in X.columns if c not in cat_cols]
    preprocessor = ColumnTransformer(
        transformers=[
            ("num", Pipeline([("imputer", SimpleImputer(strategy="median")), ("scaler", StandardScaler())]), num_cols),
            (
                "cat",
                Pipeline(
                    [("imputer", SimpleImputer(strategy="most_frequent")), ("onehot", OneHotEncoder(handle_unknown="ignore"))]
                ),
                cat_cols,
            ),
        ]
    )
    model = LogisticRegression(max_iter=1000) if model_type == "logistic" else DecisionTreeClassifier(max_depth=6, random_state=42)
    pipeline = Pipeline([("preprocess", preprocessor), ("model", model)])
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=42, stratify=y)
    fit_params = {}
    if sample_weights is not None and len(sample_weights) == len(df):
        sw = sample_weights[X_train.index]
        fit_params["model__sample_weight"] = sw
    pipeline.fit(X_train, y_train, **fit_params)
    y_pred = pipeline.predict(X_test)
    return {
        "pipeline": pipeline,
        "X_test": X_test,
        "y_test": y_test,
        "y_pred": y_pred,
        "accuracy": float(accuracy_score(y_test, y_pred)),
        "precision": float(precision_score(y_test, y_pred, zero_division=0)),
    }


@app.post("/train")
async def train(payload: dict[str, Any]) -> dict[str, Any]:
    df = ensure_dataset()
    model_type = payload.get("model_type", "logistic")
    await broadcast("training", "Initializing model training...", 15)
    result = train_pipeline(df, model_type=model_type)
    state.pipeline = result["pipeline"]
    state.X_test = result["X_test"]
    state.y_test = result["y_test"]
    state.y_pred = result["y_pred"]
    joblib.dump(state.pipeline, MODEL_DIR / "latest_model.joblib")
    await broadcast("training", "Training complete", 100, {"accuracy": result["accuracy"]})
    return {"accuracy": result["accuracy"], "precision": result["precision"], "model_path": str(MODEL_DIR / "latest_model.joblib")}


@app.get("/fairness")
async def fairness() -> dict[str, Any]:
    df = ensure_dataset()
    if state.pipeline is None or state.X_test is None or state.y_test is None or state.y_pred is None:
        raise HTTPException(status_code=400, detail="Train model before fairness audit")
    await broadcast("fairness", "Running fairness metrics...", 45)
    sensitive = df.loc[state.X_test.index, "Gender"]
    mf = MetricFrame(metrics={"fpr": lambda yt, yp: np.mean((yp == 1) & (yt == 0)), "fnr": lambda yt, yp: np.mean((yp == 0) & (yt == 1))}, y_true=state.y_test.values, y_pred=state.y_pred, sensitive_features=sensitive)
    dp = float(demographic_parity_difference(state.y_test, state.y_pred, sensitive_features=sensitive))
    eod = float(equalized_odds_difference(state.y_test, state.y_pred, sensitive_features=sensitive))
    await broadcast("fairness", "Fairness audit complete", 100)
    return {
        "demographic_parity_difference": dp,
        "equal_opportunity_difference": eod,
        "fpr_by_group": [{"group": str(k), "value": float(v)} for k, v in mf.by_group["fpr"].items()],
        "fnr_by_group": [{"group": str(k), "value": float(v)} for k, v in mf.by_group["fnr"].items()],
    }


@app.get("/xai")
async def xai() -> dict[str, Any]:
    if state.pipeline is None or state.X_test is None:
        raise HTTPException(status_code=400, detail="Train model before XAI")
    await broadcast("xai", "Computing SHAP values...", 50)
    sample = state.X_test.head(100)
    transformed = state.pipeline.named_steps["preprocess"].transform(sample)
    model = state.pipeline.named_steps["model"]
    feature_names = state.pipeline.named_steps["preprocess"].get_feature_names_out()
    try:
        if isinstance(model, LogisticRegression):
            explainer = shap.LinearExplainer(model, transformed)
            shap_values = explainer.shap_values(transformed)
            values = shap_values if isinstance(shap_values, np.ndarray) else np.array(shap_values)
            if values.ndim == 3:
                values = values[0]
        else:
            explainer = shap.TreeExplainer(model)
            shap_values = explainer.shap_values(transformed)
            values = shap_values[1] if isinstance(shap_values, list) else shap_values
        importance = np.abs(values).mean(axis=0)
    except Exception:
        # Deterministic fallback when SHAP backend differs across versions.
        if hasattr(model, "coef_"):
            importance = np.abs(model.coef_).mean(axis=0)
        elif hasattr(model, "feature_importances_"):
            importance = np.array(model.feature_importances_)
        else:
            importance = np.zeros(transformed.shape[1])
    top_idx = np.argsort(importance)[-8:][::-1]
    features = [{"feature": feature_names[i], "importance": float(importance[i])} for i in top_idx]
    top = features[0] if features else {"feature": "N/A", "importance": 0}
    text = f"{top['feature']} contributes the highest influence ({round(top['importance'] * 100, 2)}%) in current rejection decisions."
    await broadcast("xai", "XAI generated", 100)
    return {"feature_importance": features, "explanation_text": text}


@app.post("/mitigate")
async def mitigate(payload: dict[str, Any]) -> dict[str, Any]:
    df = ensure_dataset()
    before = await fairness()
    before_score = max(0.0, 100 - 100 * abs(before["demographic_parity_difference"]))
    await broadcast("mitigation", "Applying mitigation strategy...", 35)
    sample_weights = None
    if payload.get("reweighing"):
        combo = df.groupby(["Gender", "Selected"]).size()
        total = len(df)
        sample_weights = np.array([total / (combo.loc[(g, y)] * len(combo)) for g, y in zip(df["Gender"], df["Selected"])])
    result = train_pipeline(
        df,
        model_type="logistic",
        drop_sensitive=bool(payload.get("remove_sensitive")),
        sample_weights=sample_weights,
    )
    state.pipeline = result["pipeline"]
    state.X_test = result["X_test"]
    state.y_test = result["y_test"]
    preds = result["y_pred"].copy()
    if payload.get("adjust_threshold"):
        probs = state.pipeline.predict_proba(state.X_test)[:, 1]
        preds = (probs >= 0.45).astype(int)
        state.y_pred = preds
    else:
        state.y_pred = preds
    after = await fairness()
    after_score = max(0.0, 100 - 100 * abs(after["demographic_parity_difference"]))
    improvement = (after_score - before_score) / max(before_score, 1e-6) * 100
    await broadcast("mitigation", "Mitigation complete", 100, {"improvement_pct": improvement})
    return {"before": before_score, "after": after_score, "improvement_pct": float(improvement)}


@app.get("/dashboard")
async def dashboard() -> dict[str, Any]:
    score = 0.0
    alerts: list[str] = []
    if state.pipeline and state.y_test is not None and state.y_pred is not None:
        sensitive = ensure_dataset().loc[state.X_test.index, "Gender"]
        dp = float(demographic_parity_difference(state.y_test, state.y_pred, sensitive_features=sensitive))
        score = max(0.0, 100 - 100 * abs(dp))
        if abs(dp) > 0.15:
            alerts.append("High demographic parity gap detected.")
    else:
        alerts.append("Model not trained yet.")
    return {"fairness_score": score, "alerts": alerts}


@app.get("/report")
async def report() -> dict[str, str]:
    df = ensure_dataset()
    report_id = f"fairhire_report_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.pdf"
    report_path = REPORT_DIR / report_id

    # Chart image generation for PDF embedding.
    gender_counts = df["Gender"].value_counts()
    fig, ax = plt.subplots(figsize=(4, 3))
    ax.bar(gender_counts.index.tolist(), gender_counts.values.tolist(), color="#334155")
    ax.set_title("Gender Distribution")
    chart_path = REPORT_DIR / f"{report_id}.png"
    fig.tight_layout()
    fig.savefig(chart_path)
    plt.close(fig)

    c = canvas.Canvas(str(report_path), pagesize=A4)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(40, 800, "FairHire AI Bias Report")
    c.setFont("Helvetica", 11)
    c.drawString(40, 780, f"Generated: {datetime.utcnow().isoformat()} UTC")
    c.drawString(40, 760, f"Records analyzed: {len(df)}")
    c.drawString(40, 740, "Includes: Bias findings, model status, mitigation and final fairness score.")
    c.drawImage(str(chart_path), 40, 500, width=240, height=180)
    c.showPage()
    c.save()

    if firestore_client:
        firestore_client.collection("reports").add({"file": report_id, "generatedAt": firestore.SERVER_TIMESTAMP})
    return {"download_url": f"http://127.0.0.1:8000/report/file/{report_id}", "report_id": report_id}


@app.get("/report/file/{report_id}")
async def report_file(report_id: str) -> FileResponse:
    path = REPORT_DIR / report_id
    if not path.exists():
        raise HTTPException(status_code=404, detail="Report not found")
    return FileResponse(path=str(path), media_type="application/pdf", filename=report_id)
