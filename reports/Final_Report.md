# CampusCycle — Project Report

**Project:** CampusCycle — Smart Bicycle Demand Intelligence
**Course:** Tools and Techniques for Data Science
**Repository:** https://github.com/Zafira-Gulzar/CampusCycle-Project
**Live dashboard:** https://campuscycle-dashboard.onrender.com
**Live API:** https://campuscycle-api-1te3.onrender.com (interactive docs at `/docs`)

---

## 1. Problem Statement

Bike-sharing operators must decide every day how many bicycles to place at each station and when to rebalance them. Demand changes sharply by hour of day (commuting peaks), season and weather, so fixed schedules waste bicycles in quiet hours and leave stations empty at busy ones. The goal of CampusCycle is to turn two years of real hourly rental data into practical tools:

1. **Understand demand** — descriptive analytics, visual exploration and a searchable data table.
2. **Predict demand** — an interpretable Linear Regression model with an honest, chronological evaluation and a what-if scenario simulator.
3. **Explain demand** — a Retrieval-Augmented Generation (RAG) assistant that answers questions about the data and bicycle-sharing operations, with the sources it used.

## 2. Dataset

- **Source:** Kaggle *Bike Sharing Demand* competition — https://www.kaggle.com/competitions/bike-sharing-demand/data
- **Original data:** Capital Bikeshare, Washington, D.C., by Hadi Fanaee Tork.
- **Files:** `data/train.csv` (10,886 hourly records, 2011-01-01 00:00 to 2012-12-19 23:00, 12 columns) and `data/test.csv` (6,493 records, 9 columns, no `count`).
- **Target:** `count` = `casual` + `registered` (total hourly rentals). Verified true for every row.
- **Features:** `season`, `holiday`, `workingday`, `weather`, `temp`, `atemp`, `humidity`, `windspeed`, and time parts (`year`, `month`, `hour`, `dayofweek`, `day`, `dayofyear`).

## 3. Data Preparation

Implemented in `backend/preprocessing/cleaning.py` and executed in `notebooks/01_data_understanding.ipynb`.

| Check | Result |
|---|---|
| Missing values (train / test) | None |
| Duplicate rows / duplicate timestamps | 0 |
| Invalid values (humidity outside 0–100, negative counts, unknown categories) | None |
| `count = casual + registered` | True for every row |
| Missing hours inside the training range | 6,370 (mostly the 2011-01-01 to 2011-01-19 period, which appears only in the test file) |

Decisions: parse `datetime` and sort chronologically; add the time features above; do not fill missing hours (the rental count is unknown for them) and only report them; do not drop rows because no quality problems were found. The cleaned files are `data/cleaned_train.csv` (10,886 × 16) and `data/cleaned_test.csv` (6,493 × 13). `casual` and `registered` are kept for analysis only and are never used as model inputs (they would leak the target).

## 4. Exploratory Data Analysis

The EDA notebook (`notebooks/01_data_understanding.ipynb`) contains **10 visualizations** saved in `reports/figures/`: hourly demand, weekday demand, monthly demand, seasonal demand, weather demand, temperature vs demand, humidity vs demand, wind speed vs demand, working vs non-working day, and a correlation heatmap. Full written findings are in `reports/EDA_Findings.md`. Key results:

- **Hour of day dominates.** Average demand peaks at 5 PM (hour 17) with **468.77** rentals per hour and is lowest at 4 AM (hour 4) with **6.41**.
- **Two different daily shapes.** Working days have two commuting peaks — 8 AM (**479.9**) and 5 PM (**529.2**). Weekends have one broad afternoon hump, highest at 1 PM (**387.8**). This is why the overall working-day average (193.01) and non-working-day average (188.51) look similar even though the shapes are very different.
- **Season and month.** June is the strongest month (**242.03**) and January the weakest (**90.37**). By season: Fall 234.42, Summer 215.25, Winter 198.99, Spring 116.34.
- **Weather.** Clear weather averages **205.24** rentals per hour, mist/cloudy 178.96, and light rain/snow **118.85**. Weather category 4 (heavy rain/snow) has only **one** training row, so its average is not reliable.
- **Year trend.** 2012 averages **238.56** rentals per hour against **144.22** in 2011 — demand grew strongly between the two years.
- **Users.** Registered users average 155.55 rentals per hour against 36.02 casual (about 81% registered).
- **Distribution.** `count` ranges from 1 to 977, mean 191.57, median 145, skewness 1.24 (right-skewed). The busiest single day is 2012-09-15 with 8,714 rentals. The data covers 456 calendar days.
- **Correlations with `count`:** hour 0.40, temperature 0.39, "feeling" temperature 0.39, humidity −0.32, wind speed 0.10. `temp` and `atemp` are almost duplicates (r = 0.985).

## 5. Machine Learning Model

**Algorithm:** Linear Regression inside a Scikit-learn `Pipeline` (`ColumnTransformer` → `OneHotEncoder(handle_unknown="ignore")` for the 7 categorical features, `StandardScaler` for the 5 numerical features, then `LinearRegression`). Code: `backend/ml/train_model.py`, notebook `notebooks/02_linear_regression.ipynb`.

**Validation strategy:** chronological 80/20 split (not random). Training = first 8,708 hours, validation = last 2,178 hours (2012-08-05 05:00 to 2012-12-19 23:00). A random split would let the model learn from future hours and overstate accuracy; the chronological split tests "predict the next hour from past hours".

**Results** (`reports/model_metrics.json`, `reports/Model_Evaluation.md`):

| Model | MAE | RMSE | R² |
|---|---|---|---|
| Baseline 1 — predict the training mean | 176.58 | 233.93 | −0.16 |
| Baseline 2 — predict the same-hour average from training data | 110.29 | 163.29 | 0.44 |
| **Linear Regression** | **98.38** | **131.27** | **0.6361** |

- The model explains about **63.6%** of the variation in hourly demand in the validation period and beats both baselines, so weather, season and calendar features add real information beyond hour-of-day alone.
- A typical error (MAE 98.38) is roughly half of the average hourly demand (191.57). RMSE (131.27) is higher than MAE, which shows a few hours with large errors.

**Where it works and where it fails** (MAE by hour, validation set):

| Best hours | MAE | Worst hours | MAE |
|---|---|---|---|
| 10 PM (22) | 44.09 | 8 AM (8) | **272.44** |
| 11 PM (23) | 50.37 | 5 PM (17) | 194.57 |
| 9 PM (21) | 50.48 | 6 PM (18) | 187.41 |

**Interpretation of coefficients** (`reports/model_coefficients.csv`): `hour_17` +236.91, `hour_18` +208.69, `hour_8` +168.27 are the strongest positive effects; the small hours (0–5) are strongly negative (−116 to −153); `weather_4` is −98.13 but based on a single training row and must not be trusted. Hour of day dominates, followed by weather.

**Underfitting discussion.** The model underfits the commuting peaks. Linear Regression adds independent effects, so the effect of "8 AM" and the effect of "good weather" are summed. Real 8 AM demand is higher than that sum because the commuting peak and pleasant weather interact. A single linear term cannot represent a sharp peak or an interaction such as hour × working day. That is exactly where the largest errors occur (8 AM, 5–6 PM). A tree-based model (e.g. Random Forest) or interaction features would reduce this, at the cost of interpretability. About 36% of the validation variance remains unexplained.

**Limitations:** linearity; peak-hour error; rare weather category; trained on Washington, D.C. 2011–2012 only; predictions are statistical estimates for planning, not a live operational forecast.

**Saved artefact:** the pipeline is refitted on the full training set and saved to `backend/models/linear_regression_model.pkl`. It contains the encoder, scaler and regressor, so the API can call `predict()` on raw columns.

## 6. RAG Knowledge Assistant

Code: `backend/rag/assistant.py`, index builder `backend/rag/build_index.py`, knowledge base `backend/rag/knowledge_base/` (8 markdown documents), FAISS index `backend/rag/index/` (42 chunks).

- **Knowledge base:** Kaggle dataset description, Capital Bikeshare system, CampusCycle data dictionary, demand-responsive transport, factors affecting bike-sharing usage, weather and bicycle use, rebalancing and operations, CampusCycle EDA findings.
- **Pipeline:** LangChain `RecursiveCharacterTextSplitter` (chunk 500, overlap 80) → `sentence-transformers/all-MiniLM-L6-v2` embeddings → FAISS vector store (built once and saved).
- **Routing:** numeric questions (totals, averages, peaks, best/worst month, season or weather, single-hour filters) go to the **analytics tool**, which computes the answer from `data/cleaned_train.csv` with Pandas. Definition questions such as "What does RMSLE mean?" are not routed to analytics. Other questions use retrieval; the answer always lists its sources, and if the best match is too weak (FAISS distance ≥ 1.3) the assistant says there is not enough evidence instead of guessing.
- **Answer generation:** with `OPENAI_API_KEY` set, an OpenAI-compatible chat model writes the answer from the retrieved context; without a key (the default), a grounded extractive answer built from the retrieved passages is returned.
- **Performance:** numeric questions answer instantly; the first retrieval question loads the embedding model once (about 10 seconds on a laptop), later calls are fast.

Example answers verified by the tests: summer working days → 1,893 records, 401,220 rentals, average 211.95, peak hour 17:00 (592.05), busiest day 2012-06-08 (7,736); "Who won the football world cup in 2018?" → evidence not sufficient.

## 7. Backend API

FastAPI application in `backend/main.py`, documented in `docs/API.md` and at `/docs` (Swagger UI). Every number is computed at request time from `data/cleaned_train.csv`; nothing is hard-coded.

| Group | Endpoints |
|---|---|
| Health and meta | `/`, `/health`, `/api/summary`, `/api/options`, `/api/model/metrics` |
| Analytics | `/api/kpis`, `/api/insights`, `/api/hourly`, `/api/analytics/grouped`, `/api/analytics/heatmap`, `/api/analytics/weekly`, `/api/analytics/hours`, `/api/data` |
| Prediction | `/api/predict` (alias `/predict`), `/api/scenario` |
| Assistant | `/api/assistant/ask`, `/api/assistant/sources` |

- Shared filters: `hour`, `month`, `workingday`, `season`, `weather`, `year`, `dayofweek`, `start_date`, `end_date`.
- `/api/data` supports search, sorting by any column, and pagination.
- Pydantic v2 validates all prediction inputs (ranges and category values) and returns clear 422 errors; predictions are clipped at zero.
- CORS allows local origins plus any comma-separated origins in `CORS_ORIGINS` (used for the Render dashboard URL).

## 8. Interactive Dashboard

React 18 + Vite 6 + React Router 6 + Recharts, in `frontend/`. It reads everything from the FastAPI backend through `VITE_API_URL` and has six pages:

| Page | Contents |
|---|---|
| **Overview** | KPI cards (total rentals 2,085,476, average 191.57 per hour, peak hour 17:00, busiest day 2012-09-15), daily trend and hourly demand chart |
| **Explore Data** | Filters (year, season, month, weather, day type, day of week, hour, date range), grouped chart with exact values, hour × day-of-week heatmap (168 cells), searchable/sortable/paginated table of hourly records |
| **EDA & Insights** | Eight charts (hour, working vs non-working, month, season, weather, day of week, year, daily trend) with written findings |
| **Predictions** | Single demand prediction form and a scenario simulator comparing up to 10 what-if cases |
| **AI Knowledge Assistant** | Chat with the RAG assistant, mini KPI answers, sources for each answer, and the knowledge-base document list |
| **About & Methodology** | Dataset, method, evaluation table, RAG explanation, architecture and the API endpoints used |

Screenshots of every page are in `docs/screenshots/` and shown in the README. Example: prediction for a September working day at 8 AM, clear weather, 28 °C → 497.83 rentals.

## 9. Testing

`pytest -q` → **29 passed** (`tests/test_api.py`). Coverage: home, health, summary, insights, hourly profile, filterable KPIs, grouped analytics and filter effects, invalid dimension, heatmap shape, weekly trend, working vs non-working hours, data table (pagination, sorting, search, invalid sort), prediction (valid input, legacy route, non-negative output, validation errors), scenario simulator, model metrics, dropdown options, and the assistant (sources, numeric routing, dimension questions, definition questions, retrieval with sources, insufficient evidence, validation errors).

## 10. Docker and Deployment

- `backend/Dockerfile` — `python:3.12-slim`, installs `requirements.txt`, copies the backend, cleaned training data and `reports/model_metrics.json`, pre-downloads the embedding model, runs `uvicorn` on `${PORT:-8000}`.
- `frontend/Dockerfile` — `node:22-alpine` build stage (`VITE_API_URL` build argument) → `nginx:1.27-alpine` with `frontend/nginx.conf` (SPA fallback to `index.html`).
- `docker-compose.yml` — dashboard on http://localhost:3000, API on http://localhost:8000.
- `render.yaml` — Render Blueprint: `campuscycle-api` (Web Service, Docker, health check `/health`, free plan) and `campuscycle-dashboard` (Static Site, root `frontend`, build `npm ci && npm run build`, publish `dist`, rewrite `/*` → `/index.html`). Secrets (`CORS_ORIGINS`, `VITE_API_URL`, optional `OPENAI_API_KEY`) are set in the Render dashboard, never committed.
- The deployment steps are documented in the README (Blueprint option and manual option).

**Live deployment (Render, free plan):**

| Service | URL | Runtime |
| --- | --- | --- |
| Dashboard | https://campuscycle-dashboard.onrender.com | Static site (CDN) |
| API | https://campuscycle-api-1te3.onrender.com | Docker web service (Oregon) |
| API docs | https://campuscycle-api-1te3.onrender.com/docs | FastAPI / Swagger UI |
| Health check | https://campuscycle-api-1te3.onrender.com/health | returns `{"status":"healthy","model_loaded":true,"dataset_loaded":true,"records":10886}` |

The backend URL contains a random Render suffix, so the dashboard reads it at runtime: `scripts/write-config.mjs` writes `VITE_API_URL` into `frontend/public/config.js` during the build, and `frontend/src/api/config.js` prefers that value over the build-time variable. The URL can therefore be changed in the Render dashboard without touching the source code.

**Verification status:** the Docker configuration was syntax-checked (YAML parsing, Render Blueprint schema) and the frontend production build was verified (`vite build` succeeds and bakes `VITE_API_URL`). The Docker stack was additionally run locally with `docker compose up --build` (dashboard on port 3000, API on port 8000). The Render deployment is live and was verified end-to-end: `/health` returns `healthy` with the model and dataset loaded (10,886 records), and the dashboard loads the KPIs from the deployed API. The free Render Web Service sleeps after inactivity, so the first request after a pause can take up to about a minute.

## 11. Limitations and Future Work

- Linear Regression underfits the commuting peaks; a Random Forest / Gradient Boosting model with interaction features is the next step.
- Weather category 4 has a single observation; it should be merged with category 3 or flagged.
- The data is from one city and two years; absolute demand levels do not transfer to another city or a later year.
- The free Render Web Service sleeps when idle, so the first request after a pause is slow.
- The extractive assistant answer is conservative by design; setting `OPENAI_API_KEY` enables more fluent answers grounded in the same retrieved passages.
- Possible extensions: station-level data, live weather forecast as model input, and user accounts for saved scenarios.

## 12. Conclusion

CampusCycle delivers a complete, working pipeline from raw Kaggle data to a deployed interactive dashboard: cleaned data, an EDA with 10 charts and written findings, an interpretable Linear Regression model (MAE 98.38, RMSE 131.27, R² 0.6361) that beats two baselines on a chronological split, a FastAPI backend with 17 API endpoints (20 operations including legacy aliases) and 29 passing tests, a six-page React + Recharts dashboard, and a RAG assistant that computes numeric answers from the data and cites its sources. The main limitation — underfitting of the commuting peaks — is measured, explained and left as a clear next step.

## 13. How to Run

```bash
pip install -r requirements.txt
python backend/rag/build_index.py          # once, builds the FAISS index
uvicorn backend.main:app --reload           # API at http://127.0.0.1:8000

cd frontend
npm install
npm run dev                                 # dashboard at http://localhost:5173
```

Tests: `pytest -q`. Docker: `docker compose up --build`. Deployment: see the README section "Deployment (Render)".
