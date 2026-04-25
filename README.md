# FairHire AI - Real-Time Bias Detection and Correction

Production-ready full-stack web app for dataset-level hiring bias detection, model fairness auditing, explainability, and mitigation.

## Tech Stack

- Frontend: React (Vite), Tailwind CSS, Recharts, Firebase Auth, Firestore
- Backend: FastAPI, pandas, numpy, scikit-learn, fairlearn, shap
- Google Cloud: Cloud Storage and Firestore (via service account credentials)
- Real-time: WebSocket live events for upload, analysis, training, fairness, mitigation, and XAI progress

## Core Features

- Authentication:
  - Login (email/password + Google sign-in)
  - Signup (name/email/password)
  - Forgot password (email reset flow)
- Upload data:
  - CSV upload with preview
  - Required schema validation:
    - `Name`, `Gender`, `College`, `Skills`, `Experience`, `Selected`
  - Optional upload to Google Cloud Storage
  - Metadata persisted to Firestore
- Bias Analysis:
  - Selection rate by group
  - Disparate impact
  - Representation imbalance
  - Bias score and risk level
- Model Training:
  - Logistic Regression / Decision Tree pipeline
  - Missing value handling, categorical encoding, numeric scaling
  - Accuracy and precision output
- Fairness Audit:
  - Demographic parity difference
  - Equal opportunity difference
  - FPR/FNR by sensitive group
- Explainable AI:
  - SHAP-based feature importance
  - Human-readable explanation sentence
- Bias Mitigation:
  - Remove sensitive attributes
  - Reweighing
  - Threshold adjustment
  - Before vs after fairness + improvement %
- Report Generation:
  - Downloadable PDF report with summary and chart

## API Endpoints

- `POST /upload`
- `GET /bias-analysis`
- `POST /train`
- `GET /fairness`
- `GET /xai`
- `POST /mitigate`
- `GET /dashboard`
- `GET /report`
- `GET /report/file/{report_id}`
- `WS /ws/status`

## Project Structure

```text
fairhire/
  backend/
    app/
      main.py
    requirements.txt
  data/
    sample_hiring_data.csv
  src/
    App.jsx
    main.jsx
    index.css
    services/
      api.js
      firebase.js
      firestore.js
    state/
      AuthContext.jsx
  .env.example
  package.json
  vite.config.js
```

## Environment Setup

1. Copy `.env.example` to `.env` and fill values.
2. Add Firebase config (`VITE_FIREBASE_*`).
3. Add Google Cloud service account JSON and set:
   - `GOOGLE_APPLICATION_CREDENTIALS`
   - `GCP_STORAGE_BUCKET`

## Run Frontend

```bash
npm install
npm run dev
```

Frontend runs on `http://localhost:5173` by default.

## Run Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Backend runs on `http://127.0.0.1:8000`.

## End-to-End Flow

1. Sign up or login
2. Upload CSV dataset
3. Run bias analysis
4. Train model
5. Run fairness audit
6. Generate XAI explanation
7. Apply mitigation
8. Refresh dashboard and download PDF report

All long-running tasks stream live status over WebSocket.
