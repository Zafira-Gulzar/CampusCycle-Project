# CampusCycle — Smart Bicycle Demand Intelligence

## Problem Statement

Bike-sharing operators must decide every day how many bicycles to put at each station and when to rebalance them. Demand changes sharply by hour of day (commuting peaks), season and weather, so fixed schedules waste bicycles at quiet hours and leave stations empty at busy ones. CampusCycle answers three practical questions from real rental data:

1. **What is happening?** — descriptive analytics of hourly rental demand (KPIs, filters, charts, a searchable data table).
2. **What will happen?** — an interpretable Linear Regression model that predicts rentals for a given hour, weather and calendar context, and compares what-if scenarios.
3. **Why / how?** — a Retrieval-Augmented Generation (RAG) assistant that answers questions about the dataset and bicycle-sharing operations, with sources for every answer.

## Project Overview
CampusCycle uses Machine Learning to analyze and predict bicycle rental demand.

## Key Features
- Cleaned datasets and reusable preprocessing (`backend/preprocessing/cleaning.py`), EDA notebook with 10 charts and written findings.
- Linear Regression demand model with baselines, chronological validation and an evaluation report.
- FastAPI backend: KPIs, insights, grouped analytics, heatmap, weekly trend, hourly profile, paginated data table, prediction, scenario simulator, model metrics, RAG assistant.
- React + Recharts dashboard with six pages: Overview, Explore Data, EDA & Insights, Predictions, AI Knowledge Assistant, About & Methodology.
- RAG knowledge assistant (LangChain + FAISS + sentence-transformers) with an analytics tool for numeric questions and grounded, cited answers.
- 29 automated API tests (pytest), Docker images and docker-compose, Render Blueprint (`render.yaml`).

## Architecture

```
                    +--------------------------------------+
   Browser  ----->  |  React dashboard (Vite + Recharts)   |
                    |  Overview, Explore, Insights,        |
                    |  Predictions, Assistant, About       |
                    +------------------+-------------------+
                                       | HTTP / JSON  (VITE_API_URL)
                                       v
                    +--------------------------------------+
                    |  FastAPI backend (backend/main.py)   |
                    |  - Analytics on cleaned_train.csv    |
                    |  - Linear Regression pipeline (.pkl) |
                    |  - Scenario simulator, model metrics |
                    |  - RAG assistant (optional lazy load)|
                    +-------+------------------+-----------+
                            |                  |
                   FAISS index +        reports/model_metrics.json
                   knowledge base       data/cleaned_train.csv
                   (backend/rag/)
```

The backend is stateless: every number is computed at request time from `data/cleaned_train.csv`, so the dashboard always shows the real data. The dashboard never contains hard-coded numbers; it only renders API responses.

## Technologies
- Python
- Pandas and NumPy
- Scikit-learn
- Matplotlib and Seaborn
- FastAPI
- Uvicorn
- LangChain, FAISS and sentence-transformers (RAG knowledge assistant)
- React, React Router and Recharts (dashboard)
- Vite (frontend build tool)

## Project Structure
- backend/main.py — FastAPI application (analytics, predictions, RAG assistant)
- backend/models/linear_regression_model.pkl — saved prediction pipeline
- backend/ml/train_model.py — model training, baselines and metrics script
- backend/preprocessing/cleaning.py — reusable cleaning and feature script
- backend/rag/ — RAG knowledge assistant (knowledge base, FAISS index, assistant code)
- backend/Dockerfile — backend container image
- frontend/ — React dashboard (Vite, React Router, Recharts)
- frontend/Dockerfile, frontend/nginx.conf — frontend container image and SPA server config
- docker-compose.yml — run backend + frontend together locally
- render.yaml — Render Blueprint (backend Web Service + frontend Static Site)
- data/ — original Kaggle files, cleaned datasets and data dictionary
- notebooks/ — EDA and machine-learning notebooks
- reports/ — EDA findings, model evaluation, final report, model metrics and charts
- tests/ — API and assistant tests (pytest)
- docs/ — API documentation, dashboard screenshots and project notes
- requirements.txt — runtime dependencies (API, ML, RAG)
- requirements-dev.txt — extra dependencies for notebooks and EDA charts (includes requirements.txt)
- README.md
- .env.example — environment variable template (copy to `.env`)

## Exploratory Data Analysis (EDA)

- Notebook: `notebooks/01_data_understanding.ipynb`
- Detailed Findings Report: [EDA_Findings.md](reports/EDA_Findings.md)
- Includes 10 visualizations and key demand patterns.

## Installation
From the project root directory, run:

    python -m venv .venv
    source .venv/bin/activate
    pip install -r requirements.txt
    # only for notebooks and EDA charts:
    pip install -r requirements-dev.txt

Build the FAISS index for the assistant once (this downloads the embedding model):

    python backend/rag/build_index.py

## Run Backend

    uvicorn backend.main:app --reload

## API Documentation
Open http://127.0.0.1:8000/docs

Full request/response documentation is in [docs/API.md](docs/API.md). The API is also self-documented at `/docs` (Swagger UI) and `/redoc`.

### Example requests

```bash
# Health check
curl http://127.0.0.1:8000/health

# Predict demand for one hour
curl -X POST http://127.0.0.1:8000/api/predict -H "Content-Type: application/json" \
  -d "{\"season\": 3, \"holiday\": 0, \"workingday\": 1, \"weather\": 1, \"temp\": 28.0, \"atemp\": 31.0, \"humidity\": 50, \"windspeed\": 12.0, \"year\": 2012, \"month\": 9, \"hour\": 8, \"dayofweek\": 1}"

# Filtered KPIs
curl "http://127.0.0.1:8000/api/kpis?season=2&workingday=1"

# Ask the knowledge assistant
curl -X POST http://127.0.0.1:8000/api/assistant/ask -H "Content-Type: application/json" \
  -d "{\"question\": \"How many rentals happened in summer on working days?\"}"
```

## Dataset Source and License

- **Dataset:** Bike Sharing Demand
- **Source:** Kaggle Competition
- **Dataset URL:** https://www.kaggle.com/competitions/bike-sharing-demand/data
- **Original Data Provider:** Hadi Fanaee Tork
- **Underlying Data:** Capital Bikeshare, Washington, D.C.
- **License:** Subject to Kaggle Competition Rules.

The dataset is used for academic and educational purposes.
Users should review and follow the original Kaggle competition rules before redistributing or reusing the dataset.

## Data Dictionary

See [data/data_dictionary.md](data/data_dictionary.md) for descriptions of all dataset columns.

## Environment Setup

- Python 3.12 or compatible version
- Install dependencies using requirements.txt (add requirements-dev.txt for notebooks and EDA charts)

### Linux / WSL

    python -m venv .venv
    source .venv/bin/activate
    pip install -r requirements.txt

### Windows PowerShell

    python -m venv .venv
    .venv\Scripts\Activate.ps1
    pip install -r requirements.txt

## Dataset Files

- train.csv: Original training dataset
- test.csv: Original test dataset
- cleaned_train.csv: Cleaned training dataset
- cleaned_test.csv: Cleaned test dataset
- data_dictionary.md: Dataset column descriptions

## Machine Learning Model

- Algorithm: Linear Regression (Scikit-learn `Pipeline` with one-hot encoding and standard scaling)
- Split: chronological 80/20 (training = earlier hours, validation = later hours)
- Validation MAE: 98.38
- Validation RMSE: 131.27
- Validation R-squared: 0.6361
- Baselines: training mean (MAE 176.58) and same-hour average (MAE 110.29) — the model beats both
- Model file: backend/models/linear_regression_model.pkl
- Training script: `backend/ml/train_model.py`
- Notebook: `notebooks/02_linear_regression.ipynb`
- Full report: [Model_Evaluation.md](reports/Model_Evaluation.md)

The saved model includes preprocessing and prediction steps.

### Evaluation results

Chronological 80/20 split: 8,708 training rows and 2,178 validation rows (2012-08-05 05:00 to 2012-12-19 23:00).

| Model | MAE | RMSE | R² |
|---|---|---|---|
| Baseline — training mean | 176.58 | 233.93 | −0.16 |
| Baseline — same-hour average | 110.29 | 163.29 | 0.44 |
| **Linear Regression** | **98.38** | **131.27** | **0.6361** |

- The model explains about 63.6% of the variation in hourly demand in the validation period.
- It beats both baselines, so weather, season and calendar features add information beyond hour-of-day alone.
- Largest errors are at commuting peaks (8 AM MAE 272.44, 5 PM 194.57, 6 PM 187.41); quiet night hours are predicted well (10 PM MAE 44.09).
- The linear model underfits sharp peaks because additive effects cannot represent hour × weather interactions. A tree-based model (e.g. Random Forest) is the natural next step.

## Testing

```bash
pytest -q
```

The suite contains 29 tests in `tests/test_api.py`: home and health, summary and insights, hourly profile, filterable KPIs, grouped analytics and filter effects, invalid dimension, heatmap shape, weekly trend, working vs non-working hours, data table (pagination, sorting, search, invalid sort), prediction (valid input, legacy route, non-negative output, validation errors), scenario simulator, model metrics, dropdown options, and the assistant (sources, numeric routing, dimension questions, definition questions not routed to analytics, retrieval with sources, insufficient evidence, validation errors).

## API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | API welcome message |
| GET | `/health` | Health check |
| POST | `/api/predict` (alias `/predict`) | Predict bicycle demand |
| POST | `/api/scenario` | Compare several prediction scenarios |
| GET | `/api/model/metrics` | Validation metrics and limitations |
| GET | `/api/summary` (alias `/analytics/summary`) | Dataset summary |
| GET | `/api/kpis` | Overview KPIs (filterable) |
| GET | `/api/insights` | Key demand insights |
| GET | `/api/hourly` (alias `/analytics/hourly`) | Hourly demand analytics |
| GET | `/api/data` | Dataset records with filters, search, sort and pagination |
| GET | `/api/analytics/grouped` | Average demand grouped by a dimension |
| GET | `/api/analytics/heatmap` | Hour × day-of-week demand heatmap |
| GET | `/api/analytics/weekly` | Daily total rentals trend |
| GET | `/api/analytics/hours` | Working vs non-working hourly demand |
| GET | `/api/options` | Dropdown options for filters |
| POST | `/api/assistant/ask` | Ask the RAG knowledge assistant |
| GET | `/api/assistant/sources` | Knowledge base documents used by the assistant |

Full request/response documentation is in [docs/API.md](docs/API.md).

## Frontend Dashboard

The dashboard is a React single-page application built with Vite, React Router and Recharts. It reads everything from the FastAPI backend, so the numbers on screen are always the real ones from the dataset.

- **Overview** — KPI cards (total rentals, average per hour, peak hour, busiest day), daily trend and hourly demand chart
- **Explore Data** — filters (year, season, month, weather, day type, day of week, hour, date range), a grouped chart with exact values, an hour × day-of-week heatmap and a searchable, sortable, paginated table of hourly records
- **EDA & Insights** — eight charts (hour, working vs non-working, month, season, weather, day of week, year, daily trend) with written findings
- **Predictions** — single demand prediction and a scenario simulator that compares up to 10 what-if cases
- **AI Knowledge Assistant** — chat with the RAG assistant, including the sources used for each answer
- **About & Methodology** — dataset, method, evaluation table, architecture and the API endpoints used

### Run the dashboard

```bash
cd frontend
npm install
cp .env.example .env      # set VITE_API_URL if the backend runs on another host/port
npm run dev
```

The dashboard is served at http://localhost:5173 and the backend at http://127.0.0.1:8000.

### Screenshots

| Page | Image |
|---|---|
| Overview | ![Overview](docs/screenshots/dashboard_overview.png) |
| Explore Data | ![Explore Data](docs/screenshots/dashboard_explore.png) |
| EDA & Insights | ![EDA & Insights](docs/screenshots/dashboard_insights.png) |
| Predictions | ![Predictions](docs/screenshots/dashboard_predictions.png) |
| Scenario simulator | ![Scenario simulator](docs/screenshots/dashboard_scenario_simulator.png) |
| AI Knowledge Assistant | ![AI Knowledge Assistant](docs/screenshots/dashboard_assistant.png) |
| About & Methodology | ![About & Methodology](docs/screenshots/dashboard_about.png) |

## RAG Knowledge Assistant

The assistant answers questions about bicycle demand, weather effects, bike sharing operations and the CampusCycle dataset.

- **Knowledge base:** 8 markdown documents in `backend/rag/knowledge_base/` (Kaggle dataset description, Capital Bikeshare system, CampusCycle data dictionary, demand responsive transport, factors affecting bike-sharing usage, weather and bicycle use, rebalancing operations, CampusCycle EDA findings).
- **Index:** LangChain `RecursiveCharacterTextSplitter` chunks the documents, `sentence-transformers/all-MiniLM-L6-v2` embeds the chunks and FAISS stores the vectors in `backend/rag/index/` (42 chunks).
- **Answering:** numeric questions (totals, averages, peaks, best/worst month or season) are sent to the **analytics tool**, which computes the answer from `data/cleaned_train.csv` with Pandas. Other questions are answered from the retrieved passages and always list their sources. If the best match is too weak, the assistant says that there is not enough evidence instead of guessing.
- **LLM (optional):** when `OPENAI_API_KEY` is set in `.env`, an OpenAI-compatible chat model writes the answer from the retrieved context; otherwise a grounded extractive answer is returned.

Rebuild the index after editing the knowledge base:

```bash
python backend/rag/build_index.py
```

Example:

```bash
curl -X POST http://127.0.0.1:8000/api/assistant/ask -H "Content-Type: application/json" -d "{\"question\": \"How many rentals in summer on working days?\"}"
```

## Verify Backend

1. Install dependencies.
2. Run the backend using:

       uvicorn backend.main:app --reload

3. Open http://127.0.0.1:8000/docs
4. Test the available endpoints through Swagger UI.
5. Check /health to verify model and dataset loading.
6. Run the API tests:

       pytest -q

## Data Preprocessing

Reusable data cleaning and preprocessing code is available at:

`backend/preprocessing/cleaning.py`

To regenerate the cleaned datasets, run this command from the project root:

```bash
python backend/preprocessing/cleaning.py
```

## Retraining the Model

To retrain and re-save the demand model, run:

```bash
python backend/ml/train_model.py
```

## Docker

Docker files are provided for both services:

- `backend/Dockerfile` — `python:3.12-slim`, installs `requirements.txt`, copies the backend code, the cleaned training data and `reports/model_metrics.json`, downloads the embedding model at build time, and starts `uvicorn` on `${PORT:-8000}`.
- `frontend/Dockerfile` — multi-stage build: `node:22-alpine` builds the Vite app (`VITE_API_URL` build argument), then `nginx:1.27-alpine` serves `dist/` with `frontend/nginx.conf` (SPA fallback to `index.html`).
- `docker-compose.yml` — runs both services: dashboard at http://localhost:3000, API at http://localhost:8000 (docs at http://localhost:8000/docs).

```bash
docker compose up --build
```

Stop with `Ctrl+C` or `docker compose down`. To run only the backend:

```bash
docker build -f backend/Dockerfile -t campuscycle-api .
docker run -p 8000:8000 campuscycle-api
```

The frontend image bakes `VITE_API_URL` at build time (default `http://localhost:8000`); rebuild the frontend image if the API address changes.

## Deployment (Render)

CampusCycle is deployed as two Render services: the FastAPI backend as a **Web Service** (Docker) and the React dashboard as a **Static Site**. The repository contains a Blueprint (`render.yaml`) that describes both services.

### Option A — Blueprint (recommended)

1. Push the repository to GitHub.
2. In the Render dashboard choose **New → Blueprint** and select the `CampusCycle-Project` repository.
3. Render reads `render.yaml` and creates:
   - `campuscycle-api` — Web Service, runtime Docker, Dockerfile `./backend/Dockerfile`, context `.`, health check `/health`, plan free.
   - `campuscycle-dashboard` — Static Site, root directory `frontend`, build `npm ci && npm run build`, publish `dist`, rewrite `/*` → `/index.html`.
4. The Blueprint asks for the two values marked `sync: false`. Leave them empty for now if you do not know the final URLs yet:
   - `CORS_ORIGINS` (backend) — the dashboard URL, e.g. `https://campuscycle-dashboard.onrender.com`.
   - `VITE_API_URL` (frontend) — the backend URL, e.g. `https://campuscycle-api.onrender.com`.
   - `OPENAI_API_KEY` (backend) is optional; leave it empty to use the grounded extractive answers.
5. Click **Apply**. Render creates both services and starts the first deploy.
6. After the deploy, check the real URLs in each service page. If a URL differs from the one above, open the service's **Environment** tab, set the correct value and redeploy. The Static Site must be rebuilt after changing `VITE_API_URL` because it is baked into the JavaScript at build time.

### Option B — Manual setup in the Render dashboard

**Backend — Web Service**

| Setting | Value |
|---|---|
| Type | Web Service |
| Runtime | Docker |
| Dockerfile path | `backend/Dockerfile` |
| Docker context | `.` (repository root) |
| Health check path | `/health` |
| Environment variables | `CORS_ORIGINS` = frontend URL, `EMBEDDING_MODEL` = `sentence-transformers/all-MiniLM-L6-v2`, optional `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL` |

**Frontend — Static Site**

| Setting | Value |
|---|---|
| Type | Static Site |
| Root directory | `frontend` |
| Build command | `npm ci && npm run build` |
| Publish directory | `dist` |
| Environment variable | `VITE_API_URL` = backend URL |
| Redirect/Rewrite rule | `/*` → `/index.html` (Rewrite, status 200) |

### Notes

- The free Render Web Service sleeps after inactivity, so the first request after a pause may take up to about a minute. The embedding model is already baked into the backend image; the first retrieval question only loads it into memory (a few seconds), later questions are fast.
- Check the deployment with `GET https://<backend-url>/health` and `GET https://<backend-url>/docs`.
- If the dashboard shows a CORS or network error, confirm that `CORS_ORIGINS` contains the exact dashboard URL (scheme and host, no trailing slash) and that `VITE_API_URL` points to the backend URL without a trailing slash.
- `.env` files are never committed; all secrets are set in the Render dashboard.

## Project Links

- **GitHub repository:** https://github.com/Zafira-Gulzar/CampusCycle-Project
- **Live dashboard (Render):** https://campuscycle-dashboard.onrender.com
- **Live API docs (Render):** https://campuscycle-api-1te3.onrender.com/docs
- **LinkedIn post:** https://lnkd.in/p/dwCAkTXB

## Final Report

A concise project report covering the problem, dataset, EDA, model, assistant, dashboard, testing, deployment and limitations is in [reports/Final_Report.md](reports/Final_Report.md).
