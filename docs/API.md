# CampusCycle — API Documentation

## 1. Overview

CampusCycle provides a FastAPI backend for bicycle demand analysis, prediction and the RAG knowledge assistant.

- **Base URL (local):** `http://127.0.0.1:8000`
- **Base URL (deployed):** set when the backend is deployed on Render, e.g. `https://campuscycle-api.onrender.com`
- **Interactive docs (Swagger UI):** `http://127.0.0.1:8000/docs`
- **OpenAPI JSON:** `http://127.0.0.1:8000/openapi.json`

All numbers are computed from `data/cleaned_train.csv` (10,886 hourly records) at request time.

### CORS

The backend allows the local dashboard origins (`http://localhost:3000`, `http://localhost:5173`, `http://127.0.0.1:5173`) plus any comma-separated origins in the `CORS_ORIGINS` environment variable. On Render, set `CORS_ORIGINS` to the deployed dashboard URL (for example `https://campuscycle-dashboard.onrender.com`). A value of `*` allows any origin.

## 2. Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | API welcome message |
| GET | `/health` | Check API, model and dataset status |
| GET | `/api/summary` (alias `/analytics/summary`) | Dataset summary statistics |
| GET | `/api/kpis` | Overview KPIs for the whole data or a filtered slice |
| GET | `/api/insights` | Key demand insights |
| GET | `/api/hourly` (alias `/analytics/hourly`) | Average demand by hour |
| GET | `/api/data` | Dataset records with filters, search, sort and pagination |
| GET | `/api/analytics/grouped` | Average/total demand grouped by one dimension |
| GET | `/api/analytics/heatmap` | Average demand by hour × day of week |
| GET | `/api/analytics/weekly` | Daily total rentals (time trend) |
| GET | `/api/analytics/hours` | Hourly demand on working vs non-working days |
| GET | `/api/options` | Dropdown options (seasons, weather, hours, days …) |
| POST | `/api/predict` (alias `/predict`) | Predict bicycle demand |
| POST | `/api/scenario` | Compare up to 10 prediction scenarios |
| GET | `/api/model/metrics` | Validation metrics, features and limitations |
| POST | `/api/assistant/ask` | Ask the RAG knowledge assistant (numeric questions go to the analytics tool) |
| GET | `/api/assistant/sources` | List the knowledge base documents indexed for the assistant |

### Shared filter parameters

These query parameters are accepted by `/api/kpis`, `/api/data` and `/api/analytics/grouped`, and by the relevant subsets of `/api/analytics/heatmap`, `/api/analytics/weekly` and `/api/analytics/hours`:

| Parameter | Type | Range | Meaning |
|---|---|---|---|
| `hour` | int | 0–23 | Hour of day |
| `month` | int | 1–12 | Month |
| `workingday` | int | 0/1 | 1 = working day |
| `season` | int | 1–4 | 1 Spring, 2 Summer, 3 Fall, 4 Winter |
| `weather` | int | 1–4 | 1 clear, 2 mist, 3 light rain/snow, 4 heavy |
| `year` | int | 2011–2012 | Year |
| `dayofweek` | int | 0–6 | 0 = Monday … 6 = Sunday |
| `start_date` | date | `YYYY-MM-DD` | Inclusive start date |
| `end_date` | date | `YYYY-MM-DD` | Inclusive end date (whole day) |

## 3. Example requests and responses

### 3.1 Health check

`GET /health`

```json
{
  "status": "healthy",
  "model_loaded": true,
  "dataset_loaded": true,
  "records": 10886
}
```

### 3.2 Dataset summary

`GET /api/summary`

```json
{
  "total_records": 10886,
  "average_demand": 191.57,
  "maximum_demand": 977,
  "minimum_demand": 1,
  "median_demand": 145.0,
  "date_start": "2011-01-01",
  "date_end": "2012-12-19"
}
```

### 3.3 Overview KPIs (filterable)

`GET /api/kpis?season=2&workingday=1`

```json
{
  "total_rentals": 401220,
  "average_rentals": 211.95,
  "average_daily_rentals": 5078.73,
  "peak_demand_hour": 17,
  "peak_hour_average_demand": 592.05,
  "peak_date": "2012-06-08",
  "peak_day_rentals": 7736,
  "date_start": "2011-04-01",
  "date_end": "2012-06-19",
  "records": 1893
}
```

### 3.4 Demand insights

`GET /api/insights`

```json
{
  "peak_demand_hour": 17,
  "peak_hour_average_demand": 468.77,
  "lowest_demand_hour": 4,
  "lowest_hour_average_demand": 6.41,
  "peak_demand_month": 6,
  "peak_month_average_demand": 242.03,
  "lowest_demand_month": 1,
  "lowest_month_average_demand": 90.37,
  "best_season": "Fall",
  "best_season_average_demand": 234.42,
  "best_weather": "Clear / few clouds",
  "best_weather_average_demand": 205.24,
  "worst_weather": "Light rain or snow",
  "worst_weather_average_demand": 118.85,
  "busiest_day": "2012-09-15",
  "busiest_day_rentals": 8714
}
```

### 3.5 Dataset records

`GET /api/data?limit=100&offset=0&sort_by=count&sort_order=desc`

Query parameters:

- Filters from the shared list above.
- `search`: text search on the datetime column (for example `2012-06-01`).
- `sort_by`: `datetime`, `count`, `temp`, `humidity`, `hour` or `windspeed`.
- `sort_order`: `asc` or `desc`.
- `limit`: 1–1000 (default 100).
- `offset`: rows to skip (default 0).

Response:

```json
{
  "total_matching_records": 10886,
  "returned_records": 3,
  "data": [
    {"datetime": "2012-09-12T18:00:00.000", "count": 977, "...": "..."}
  ]
}
```

### 3.6 Grouped analytics

`GET /api/analytics/grouped?group_by=weather&season=2`

`group_by` can be `hour`, `month`, `season`, `weather`, `workingday`, `holiday`, `dayofweek`, `year` or `date`.

```json
{
  "group_by": "weather",
  "groups": [
    {"key": "1", "label": "Clear / few clouds", "average_demand": 236.73, "total_rentals": 426350, "records": 1801},
    {"key": "2", "label": "Mist / cloudy", "average_demand": 189.52, "total_rentals": 249210, "records": 1315}
  ]
}
```

### 3.7 Demand heatmap

`GET /api/analytics/heatmap`

```json
{
  "days": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  "hours": [0, 1, 2, "...", 23],
  "rows": [
    {"hour": 0, "Mon": 35.49, "Tue": 27.33, "Wed": 36.25, "Thu": 37.42, "Fri": 37.24, "Sat": 66.05, "Sun": 81.55}
  ]
}
```

### 3.8 Daily trend

`GET /api/analytics/weekly?season=3`

```json
{
  "series": [
    {"date": "2011-07-01", "total_rentals": 5362},
    {"date": "2011-07-02", "total_rentals": 5119}
  ]
}
```

### 3.9 Working vs non-working hours

`GET /api/analytics/hours`

```json
{
  "hours": [0, 1, "..."],
  "workingday": [36.73, 16.0, "..."],
  "non_workingday": [97.2, 74.7, "..."]
}
```

### 3.10 Prediction

`POST /api/predict`

```json
{
  "season": 2,
  "holiday": 0,
  "workingday": 1,
  "weather": 1,
  "temp": 20,
  "atemp": 22,
  "humidity": 50,
  "windspeed": 12,
  "year": 2012,
  "month": 6,
  "hour": 17,
  "dayofweek": 2
}
```

```json
{
  "predicted_demand": 523.59,
  "model": "Linear Regression",
  "note": "Model estimate, not a live operational forecast."
}
```

Validation rules: `season` 1–4, `weather` 1–4, `hour` 0–23, `month` 1–12, `dayofweek` 0–6, `humidity` 0–100, `temp`/`atemp` 0–50, `windspeed` 0–100, `year` 2011–2012, and `holiday` and `workingday` cannot both be 1. Invalid input returns HTTP 422.

### 3.11 Scenario comparison

`POST /api/scenario`

```json
{
  "scenarios": [
    {"weather": 1, "hour": 17},
    {"weather": 3, "hour": 17},
    {"weather": 1, "hour": 17, "temp": 5, "atemp": 5}
  ]
}
```

```json
{
  "model": "Linear Regression",
  "note": "Model estimate, not a live operational forecast.",
  "scenarios": [
    {"input": {"weather": 1, "hour": 17}, "predicted_demand": 523.59, "difference_from_first": 0.0},
    {"input": {"weather": 3, "hour": 17}, "predicted_demand": 455.57, "difference_from_first": -68.02},
    {"input": {"weather": 1, "hour": 17, "temp": 5, "atemp": 5}, "predicted_demand": 449.75, "difference_from_first": -73.84}
  ]
}
```

Each scenario uses the same defaults as `/api/predict` for any field that is not given.

### 3.12 Model metrics

`GET /api/model/metrics`

```json
{
  "model": "Linear Regression",
  "split": "chronological 80/20",
  "features": ["season", "holiday", "workingday", "weather", "temp", "atemp", "humidity", "windspeed", "year", "month", "hour", "dayofweek"],
  "metrics": {
    "mae": 98.38,
    "rmse": 131.27,
    "r2": 0.6361,
    "baseline_mean_mae": 176.58,
    "baseline_hour_mae": 110.29
  },
  "limitations": ["..."]
}
```

### 3.13 RAG knowledge assistant

`POST /api/assistant/ask`

Request body:

```json
{"question": "How many rentals in summer on working days?"}
```

Numeric questions (counts, totals, averages, peaks, best/worst month or season) are answered by the **analytics tool**, which computes the answer from `data/cleaned_train.csv` with Pandas. The response has `mode: "analytics_tool"`:

```json
{
  "tool": "analytics",
  "question": "How many rentals in summer on working days?",
  "filters": {"season": 2, "workingday": 1},
  "data": {
    "total_rentals": 401220,
    "average_rentals": 211.95,
    "average_daily_rentals": 5078.73,
    "peak_demand_hour": 17,
    "peak_hour_average_demand": 592.05,
    "peak_date": "2012-06-08",
    "peak_day_rentals": 7736,
    "date_start": "2011-04-01",
    "date_end": "2012-06-19",
    "records": 1893
  },
  "answer": "For season=2, workingday=1: 1,893 hourly records, 401,220 total rentals, average 211.95 rentals per hour, average 5078.73 rentals per day, peak hour 17:00 with 592.05 rentals on average, busiest day 2012-06-08 with 7,736 rentals.",
  "mode": "analytics_tool",
  "evidence_sufficient": true,
  "sources": [
    {
      "title": "CampusCycle dataset analytics (data/cleaned_train.csv)",
      "url": "",
      "snippet": "Computed with Pandas over the cleaned dataset using filters: season=2, workingday=1.",
      "source_file": "data/cleaned_train.csv"
    }
  ]
}
```

(The analytics response also includes `"evidence_sufficient": true`.)

Other questions are answered from the knowledge base. The question is embedded with `sentence-transformers/all-MiniLM-L6-v2`, the closest chunks are retrieved from the FAISS index, and the answer is built from them with source references. `mode` is `"llm"` when `OPENAI_API_KEY` is set in `.env`, otherwise `"extractive"`:

```json
{
  "question": "What is a good rebalancing strategy for morning peaks?",
  "answer": "Based on the knowledge base://n- Working-day morning peaks (around 7 to 9 AM): residential and campus stations empty quickly as commuters leave, while offices and transit stations fill up.\n- Schedule rebalancing staff before the morning and evening peaks on working days.\nSee the source references below for the full passages.",
  "sources": [
    {
      "title": "CampusCycle — Rebalancing and Fleet Operations",
      "url": "",
      "snippet": "Working-day morning peaks (around 7 to 9 AM): residential and campus stations empty quickly as commuters leave, while offices and transit stations fill up.",
      "source_file": "07_rebalancing_and_operations.md",
      "score": 0.7055
    }
  ],
  "mode": "extractive",
  "evidence_sufficient": true
}
```

If the best match is too weak (score above 1.3), the assistant returns `evidence_sufficient: false` and says that the knowledge base does not contain enough evidence, instead of guessing. The first retrieval question takes about 10 seconds because the embedding model is loaded into memory; later questions are fast.

`GET /api/assistant/sources`

```json
{
  "count": 8,
  "documents": [
    {
      "title": "Bike Sharing Demand — Competition Description",
      "source": "Kaggle — Bike Sharing Demand",
      "url": "https://www.kaggle.com/competitions/bike-sharing-demand",
      "source_file": "01_kaggle_bike_sharing_dataset.md",
      "preview": "Bike sharing systems are a means of renting bicycles where ..."
    }
  ]
}
```

## 4. Running the backend

From the project root:

```bash
uvicorn backend.main:app --reload
```

## 5. Testing

```bash
pytest -q
```

The test suite (`tests/test_api.py`) checks health, summary numbers, filters changing the results, heatmap shape, sorting/search, prediction, validation errors, scenario comparison, model metrics and the assistant (numeric routing, retrieval with sources, insufficient evidence and validation).

Swagger UI can also be used manually: start the server, open `http://127.0.0.1:8000/docs`, expand an endpoint, click **Try it out**, enter parameters and click **Execute**.

## 6. Technical information

- Framework: FastAPI
- Machine learning: Scikit-learn Linear Regression pipeline (one-hot encoding + standard scaling)
- Data processing: Pandas and NumPy
- Model storage: Joblib (`backend/models/linear_regression_model.pkl`)
- Metrics file: `reports/model_metrics.json` (written by `backend/ml/train_model.py`)
- API server: Uvicorn
- RAG: LangChain text splitter and FAISS vector store, local HuggingFace embeddings (`sentence-transformers/all-MiniLM-L6-v2`)
- Knowledge base: 8 markdown documents in `backend/rag/knowledge_base/`, index saved in `backend/rag/index/` (rebuild with `python backend/rag/build_index.py`)

**Note:** Example responses were produced by the running API. Prediction values may change if the model or input data changes.
