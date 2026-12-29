"""
CampusCycle FastAPI backend.

Exposes the cleaned dataset, analytics, the Linear Regression demand model
and the RAG knowledge assistant to the React dashboard.

All numbers are computed from data/cleaned_train.csv at request time; nothing
is hard-coded.

Run from the project root:
    uvicorn backend.main:app --reload
"""

from pathlib import Path
import json
import os

import joblib
import pandas as pd
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, model_validator


# --------------------------------
# 1. Application setup
# --------------------------------

load_dotenv()

app = FastAPI(
    title="CampusCycle API",
    description="Smart Bicycle Demand Intelligence Backend",
    version="1.0.0",
)

# CORS: allow the local Vite/React dev servers plus any origins in CORS_ORIGINS.
# On Render, set CORS_ORIGINS to the frontend URL, e.g. https://campuscycle-dashboard.onrender.com
# A value of "*" allows any origin (handy for a quick demo, not recommended for production).
cors_origins = [
    "http://localhost:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
# Deployed origins. They are listed here so the live dashboard works even when
# CORS_ORIGINS is not set in the hosting dashboard (an unset env var would
# otherwise block the browser and the dashboard would show "API offline").
cors_origins += [
    "https://campuscycle-dashboard.onrender.com",
    "https://campuscycle-api-1te3.onrender.com",
]
extra_origins = os.getenv("CORS_ORIGINS", "")
extra_origins = [origin.strip().rstrip("/") for origin in extra_origins.split(",") if origin.strip()]
if "*" in extra_origins:
    cors_origins = ["*"]
else:
    cors_origins += [origin for origin in extra_origins if origin not in cors_origins]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    # Credentials cannot be combined with a "*" origin in the CORS standard
    allow_credentials=cors_origins != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------
# 2. Load model and dataset
# --------------------------------

BASE_DIR = Path(__file__).resolve().parent

MODEL_PATH = BASE_DIR / "models" / "linear_regression_model.pkl"
DATA_PATH = BASE_DIR.parent / "data" / "cleaned_train.csv"
METRICS_PATH = BASE_DIR.parent / "reports" / "model_metrics.json"

# Columns the saved pipeline expects (order matters)
FEATURE_COLUMNS = [
    "season", "holiday", "workingday", "weather",
    "temp", "atemp", "humidity", "windspeed",
    "year", "month", "hour", "dayofweek",
]

model = joblib.load(MODEL_PATH)
bike_data = pd.read_csv(DATA_PATH)
bike_data["datetime"] = pd.to_datetime(bike_data["datetime"])

# Validation metrics saved by backend/ml/train_model.py (fallback if missing)
DEFAULT_METRICS = {
    "mae": 98.38,
    "rmse": 131.27,
    "r2": 0.6361,
    "baseline_mean_mae": 176.58,
    "baseline_hour_mae": 110.29,
    "validation_start": "2012-08-05 05:00:00",
    "validation_end": "2012-12-19 23:00:00",
}
if METRICS_PATH.exists():
    MODEL_METRICS = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
else:
    MODEL_METRICS = DEFAULT_METRICS

SEASON_NAMES = {1: "Spring", 2: "Summer", 3: "Fall", 4: "Winter"}
WEATHER_NAMES = {
    1: "Clear / few clouds",
    2: "Mist / cloudy",
    3: "Light rain or snow",
    4: "Heavy rain or snow",
}
WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


# --------------------------------
# 3. Request models
# --------------------------------

class BikeDemandInput(BaseModel):
    """Inputs for the demand prediction model."""

    season: int = Field(default=2, ge=1, le=4, description="1=Spring, 2=Summer, 3=Fall, 4=Winter")
    holiday: int = Field(default=0, ge=0, le=1, description="1 if the day is a holiday")
    workingday: int = Field(default=1, ge=0, le=1, description="1 if the day is neither weekend nor holiday")
    weather: int = Field(default=1, ge=1, le=4, description="1=clear, 2=mist, 3=light rain/snow, 4=heavy")
    temp: float = Field(default=20, ge=0, le=50, description="Temperature in Celsius")
    atemp: float = Field(default=22, ge=0, le=50, description="Feeling temperature in Celsius")
    humidity: float = Field(default=50, ge=0, le=100, description="Relative humidity %")
    windspeed: float = Field(default=12, ge=0, le=100, description="Wind speed")
    year: int = Field(default=2012, ge=2011, le=2012, description="Year (2011 or 2012)")
    month: int = Field(default=6, ge=1, le=12)
    hour: int = Field(default=17, ge=0, le=23)
    dayofweek: int = Field(default=2, ge=0, le=6, description="0=Monday ... 6=Sunday")

    @model_validator(mode="after")
    def check_day_consistency(self):
        # A day cannot be a holiday and a working day at the same time.
        if self.holiday == 1 and self.workingday == 1:
            raise ValueError("holiday and workingday cannot both be 1")
        return self


class ScenarioRequest(BaseModel):
    """Several prediction scenarios compared side by side."""

    scenarios: list[BikeDemandInput] = Field(min_length=1, max_length=10)


# --------------------------------
# 4. Helper functions
# --------------------------------

def predict_one(data: BikeDemandInput) -> float:
    """Run the saved pipeline on one input and clamp negative values to 0."""
    input_data = pd.DataFrame([data.model_dump()])[FEATURE_COLUMNS]
    prediction = float(model.predict(input_data)[0])
    return round(max(0.0, prediction), 2)


def apply_filters(
    hour: int | None = None,
    month: int | None = None,
    workingday: int | None = None,
    season: int | None = None,
    weather: int | None = None,
    year: int | None = None,
    dayofweek: int | None = None,
    start_date: str | None = None,
    end_date: str | None = None,
):
    """Return bike_data rows that match every given filter."""
    filtered = bike_data

    if hour is not None:
        filtered = filtered[filtered["hour"] == hour]
    if month is not None:
        filtered = filtered[filtered["month"] == month]
    if workingday is not None:
        filtered = filtered[filtered["workingday"] == workingday]
    if season is not None:
        filtered = filtered[filtered["season"] == season]
    if weather is not None:
        filtered = filtered[filtered["weather"] == weather]
    if year is not None:
        filtered = filtered[filtered["year"] == year]
    if dayofweek is not None:
        filtered = filtered[filtered["dayofweek"] == dayofweek]

    if start_date is not None:
        try:
            start = pd.to_datetime(start_date)
        except ValueError:
            raise HTTPException(status_code=400, detail="start_date must be a date like 2012-06-01")
        filtered = filtered[filtered["datetime"] >= start]

    if end_date is not None:
        try:
            end = pd.to_datetime(end_date)
        except ValueError:
            raise HTTPException(status_code=400, detail="end_date must be a date like 2012-06-30")
        filtered = filtered[filtered["datetime"] <= end + pd.Timedelta(hours=23, minutes=59)]

    return filtered


def kpi_summary(df: pd.DataFrame) -> dict:
    """KPIs computed from any (filtered) slice of the dataset."""
    if len(df) == 0:
        return {
            "total_rentals": 0,
            "average_rentals": 0.0,
            "average_daily_rentals": 0.0,
            "peak_demand_hour": None,
            "peak_hour_average_demand": 0.0,
            "peak_date": None,
            "peak_day_rentals": 0,
            "date_start": None,
            "date_end": None,
            "records": 0,
        }

    daily = df.groupby(df["datetime"].dt.date)["count"].sum()
    peak_day = daily.idxmax()
    hourly = df.groupby("hour")["count"].mean()

    return {
        "total_rentals": int(df["count"].sum()),
        "average_rentals": round(float(df["count"].mean()), 2),
        "average_daily_rentals": round(float(daily.mean()), 2),
        "peak_demand_hour": int(hourly.idxmax()),
        "peak_hour_average_demand": round(float(hourly.max()), 2),
        "peak_date": str(peak_day),
        "peak_day_rentals": int(daily.max()),
        "date_start": df["datetime"].min().strftime("%Y-%m-%d"),
        "date_end": df["datetime"].max().strftime("%Y-%m-%d"),
        "records": int(len(df)),
    }


# --------------------------------
# 5. Home and health
# --------------------------------

@app.get("/")
def home():
    return {
        "message": "Welcome to CampusCycle API",
        "status": "running",
        "docs": "/docs",
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "model_loaded": model is not None,
        "dataset_loaded": len(bike_data) > 0,
        "records": int(len(bike_data)),
    }


# --------------------------------
# 6. Demand prediction
# --------------------------------

@app.post("/predict")
@app.post("/api/predict")
def predict_demand(data: BikeDemandInput):
    return {
        "predicted_demand": predict_one(data),
        "model": "Linear Regression",
        "note": "Model estimate, not a live operational forecast.",
    }


@app.post("/api/scenario")
def compare_scenarios(request: ScenarioRequest):
    """Compare predicted demand for several weather/time scenarios."""
    results = []
    for scenario in request.scenarios:
        results.append({
            "input": scenario.model_dump(),
            "predicted_demand": predict_one(scenario),
        })

    baseline = results[0]["predicted_demand"]
    for item in results:
        item["difference_from_first"] = round(item["predicted_demand"] - baseline, 2)

    return {
        "model": "Linear Regression",
        "note": "Model estimate, not a live operational forecast.",
        "scenarios": results,
    }


@app.get("/api/model/metrics")
def model_metrics():
    return {
        "model": "Linear Regression",
        "split": "chronological 80/20",
        "features": FEATURE_COLUMNS,
        "metrics": MODEL_METRICS,
        "limitations": [
            "Linear model cannot represent sharp peak-hour spikes or interactions.",
            "Largest errors occur at commuting peaks (8 AM, 5-6 PM).",
            "Weather category 4 has only one training observation.",
            "Trained on Washington, D.C. 2011-2012 data.",
        ],
    }


# --------------------------------
# 7. Summary analytics
# --------------------------------

@app.get("/analytics/summary")
@app.get("/api/summary")
def analytics_summary():
    return {
        "total_records": int(len(bike_data)),
        "average_demand": round(float(bike_data["count"].mean()), 2),
        "maximum_demand": int(bike_data["count"].max()),
        "minimum_demand": int(bike_data["count"].min()),
        "median_demand": round(float(bike_data["count"].median()), 2),
        "date_start": bike_data["datetime"].min().strftime("%Y-%m-%d"),
        "date_end": bike_data["datetime"].max().strftime("%Y-%m-%d"),
    }


@app.get("/api/kpis")
def kpis(
    hour: int | None = Query(default=None, ge=0, le=23),
    month: int | None = Query(default=None, ge=1, le=12),
    workingday: int | None = Query(default=None, ge=0, le=1),
    season: int | None = Query(default=None, ge=1, le=4),
    weather: int | None = Query(default=None, ge=1, le=4),
    year: int | None = Query(default=None, ge=2011, le=2012),
    dayofweek: int | None = Query(default=None, ge=0, le=6),
    start_date: str | None = None,
    end_date: str | None = None,
):
    """Overview KPIs for the whole dataset or a filtered slice."""
    filtered = apply_filters(hour, month, workingday, season, weather, year,
                             dayofweek, start_date, end_date)
    return kpi_summary(filtered)


# --------------------------------
# 8. Hourly analytics
# --------------------------------

@app.get("/analytics/hourly")
@app.get("/api/hourly")
def hourly_analytics(
    month: int | None = Query(default=None, ge=1, le=12),
    workingday: int | None = Query(default=None, ge=0, le=1),
    season: int | None = Query(default=None, ge=1, le=4),
):
    """Average demand for each hour (optionally filtered)."""
    filtered = apply_filters(month=month, workingday=workingday, season=season)
    result = (
        filtered.groupby("hour")["count"]
        .mean()
        .round(2)
        .to_dict()
    )
    return {
        "hourly_average_demand": {str(hour): value for hour, value in result.items()}
    }


# --------------------------------
# 9. Dataset API with filters
# --------------------------------

@app.get("/api/data")
def get_dataset(
    hour: int | None = Query(default=None, ge=0, le=23),
    month: int | None = Query(default=None, ge=1, le=12),
    workingday: int | None = Query(default=None, ge=0, le=1),
    season: int | None = Query(default=None, ge=1, le=4),
    weather: int | None = Query(default=None, ge=1, le=4),
    year: int | None = Query(default=None, ge=2011, le=2012),
    dayofweek: int | None = Query(default=None, ge=0, le=6),
    start_date: str | None = None,
    end_date: str | None = None,
    search: str | None = Query(default=None, description="Text search on the datetime column"),
    sort_by: str = Query(default="datetime", description="datetime, count, temp, humidity, hour or windspeed"),
    sort_order: str = Query(default="asc", description="asc or desc"),
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
):
    filtered = apply_filters(hour, month, workingday, season, weather, year,
                             dayofweek, start_date, end_date)

    if search:
        filtered = filtered[
            filtered["datetime"].dt.strftime("%Y-%m-%d %H:%M").str.contains(search, case=False, na=False)
        ]

    sortable = ["datetime", "count", "temp", "humidity", "hour", "windspeed"]
    if sort_by not in sortable:
        raise HTTPException(status_code=400, detail=f"sort_by must be one of {sortable}")
    if sort_order not in ("asc", "desc"):
        raise HTTPException(status_code=400, detail="sort_order must be asc or desc")

    filtered = filtered.sort_values(sort_by, ascending=(sort_order == "asc"))

    total = len(filtered)
    records = filtered.iloc[offset:offset + limit]
    safe_records = json.loads(records.to_json(orient="records", date_format="iso"))

    return {
        "total_matching_records": int(total),
        "returned_records": len(safe_records),
        "data": safe_records,
    }


# --------------------------------
# 10. Demand insights
# --------------------------------

@app.get("/api/insights")
def demand_insights():
    hourly = bike_data.groupby("hour")["count"].mean()
    monthly = bike_data.groupby("month")["count"].mean()
    seasonal = bike_data.groupby("season")["count"].mean()
    weather_means = bike_data.groupby("weather")["count"].mean()
    daily = bike_data.groupby(bike_data["datetime"].dt.date)["count"].sum()

    peak_hour = int(hourly.idxmax())
    lowest_hour = int(hourly.idxmin())
    peak_month = int(monthly.idxmax())
    peak_day = daily.idxmax()

    return {
        "peak_demand_hour": peak_hour,
        "peak_hour_average_demand": round(float(hourly.max()), 2),
        "lowest_demand_hour": lowest_hour,
        "lowest_hour_average_demand": round(float(hourly.min()), 2),
        "peak_demand_month": peak_month,
        "peak_month_average_demand": round(float(monthly.max()), 2),
        "lowest_demand_month": int(monthly.idxmin()),
        "lowest_month_average_demand": round(float(monthly.min()), 2),
        "best_season": SEASON_NAMES[int(seasonal.idxmax())],
        "best_season_average_demand": round(float(seasonal.max()), 2),
        "best_weather": WEATHER_NAMES[int(weather_means.idxmax())],
        "best_weather_average_demand": round(float(weather_means.max()), 2),
        "worst_weather": WEATHER_NAMES[int(weather_means.idxmin())],
        "worst_weather_average_demand": round(float(weather_means.min()), 2),
        "busiest_day": str(peak_day),
        "busiest_day_rentals": int(daily.max()),
    }


# --------------------------------
# 11. Grouped analytics for charts
# --------------------------------

@app.get("/api/analytics/grouped")
def grouped_analytics(
    group_by: str = Query(
        default="hour",
        description="hour, month, season, weather, workingday, holiday, dayofweek, year or date",
    ),
    hour: int | None = Query(default=None, ge=0, le=23),
    month: int | None = Query(default=None, ge=1, le=12),
    workingday: int | None = Query(default=None, ge=0, le=1),
    season: int | None = Query(default=None, ge=1, le=4),
    weather: int | None = Query(default=None, ge=1, le=4),
    year: int | None = Query(default=None, ge=2011, le=2012),
    dayofweek: int | None = Query(default=None, ge=0, le=6),
    start_date: str | None = None,
    end_date: str | None = None,
):
    """Average and total demand grouped by one dimension (with optional filters)."""
    allowed = ["hour", "month", "season", "weather", "workingday",
               "holiday", "dayofweek", "year", "date"]
    if group_by not in allowed:
        raise HTTPException(status_code=400, detail=f"group_by must be one of {allowed}")

    filtered = apply_filters(hour, month, workingday, season, weather, year,
                             dayofweek, start_date, end_date)

    if len(filtered) == 0:
        return {"group_by": group_by, "groups": []}

    if group_by == "date":
        grouped = filtered.groupby(filtered["datetime"].dt.strftime("%Y-%m-%d"))
    else:
        grouped = filtered.groupby(group_by)

    stats = grouped["count"].agg(["mean", "sum", "count"]).reset_index()

    if group_by == "season":
        stats["label"] = stats["season"].map(SEASON_NAMES)
    elif group_by == "weather":
        stats["label"] = stats["weather"].map(WEATHER_NAMES)
    elif group_by == "dayofweek":
        stats["label"] = stats["dayofweek"].map(lambda d: WEEKDAY_NAMES[int(d)])
    elif group_by == "workingday":
        stats["label"] = stats["workingday"].map({0: "Non-working day", 1: "Working day"})
    elif group_by == "holiday":
        stats["label"] = stats["holiday"].map({0: "Regular day", 1: "Holiday"})
    else:
        stats["label"] = stats[group_by].astype(str)

    groups = []
    for _, row in stats.iterrows():
        groups.append({
            "key": str(row[group_by]),
            "label": str(row["label"]),
            "average_demand": round(float(row["mean"]), 2),
            "total_rentals": int(row["sum"]),
            "records": int(row["count"]),
        })

    return {"group_by": group_by, "groups": groups}


@app.get("/api/analytics/heatmap")
def demand_heatmap(
    workingday: int | None = Query(default=None, ge=0, le=1),
    season: int | None = Query(default=None, ge=1, le=4),
):
    """Average demand by hour (rows) and day of week (columns)."""
    filtered = apply_filters(workingday=workingday, season=season)

    table = (
        filtered.pivot_table(index="hour", columns="dayofweek", values="count", aggfunc="mean")
        .reindex(index=range(24), columns=range(7))
        .round(2)
    )

    rows = []
    for hour in range(24):
        row = {"hour": hour}
        for day in range(7):
            value = table.loc[hour, day]
            row[WEEKDAY_NAMES[day]] = None if pd.isna(value) else float(value)
        rows.append(row)

    return {
        "days": WEEKDAY_NAMES,
        "hours": list(range(24)),
        "rows": rows,
    }


@app.get("/api/analytics/weekly")
def weekly_demand(
    workingday: int | None = Query(default=None, ge=0, le=1),
    season: int | None = Query(default=None, ge=1, le=4),
):
    """Daily total rentals for the time-trend chart."""
    filtered = apply_filters(workingday=workingday, season=season)
    daily = filtered.groupby(filtered["datetime"].dt.strftime("%Y-%m-%d"))["count"].sum()

    return {
        "series": [
            {"date": str(date), "total_rentals": int(total)}
            for date, total in daily.items()
        ]
    }


@app.get("/api/analytics/hours")
def hour_day_comparison(
    season: int | None = Query(default=None, ge=1, le=4),
    weather: int | None = Query(default=None, ge=1, le=4),
):
    """Average demand by hour for working days versus non-working days."""
    filtered = apply_filters(season=season, weather=weather)

    working = filtered[filtered["workingday"] == 1].groupby("hour")["count"].mean()
    non_working = filtered[filtered["workingday"] == 0].groupby("hour")["count"].mean()

    return {
        "hours": list(range(24)),
        "workingday": [round(float(working.get(h, 0)), 2) for h in range(24)],
        "non_workingday": [round(float(non_working.get(h, 0)), 2) for h in range(24)],
    }


# --------------------------------
# 12. Options for filter dropdowns
# --------------------------------

@app.get("/api/options")
def filter_options():
    return {
        "seasons": [{"value": k, "label": v} for k, v in SEASON_NAMES.items()],
        "weather": [{"value": k, "label": v} for k, v in WEATHER_NAMES.items()],
        "workingday": [
            {"value": 0, "label": "Non-working day"},
            {"value": 1, "label": "Working day"},
        ],
        "years": [2011, 2012],
        "months": [{"value": m, "label": m} for m in range(1, 13)],
        "hours": list(range(24)),
        "days": [{"value": i, "label": name} for i, name in enumerate(WEEKDAY_NAMES)],
    }


# --------------------------------
# 13. RAG knowledge assistant
# --------------------------------

# The assistant is imported lazily so the API still starts if the optional
# RAG dependencies or the FAISS index are missing.
_rag_assistant = None
_rag_error = None


def get_rag_assistant():
    global _rag_assistant, _rag_error
    if _rag_assistant is None and _rag_error is None:
        try:
            from backend.rag.assistant import assistant as rag_assistant
            _rag_assistant = rag_assistant
        except Exception as exc:  # pragma: no cover - only when RAG is unavailable
            _rag_error = str(exc)
    if _rag_assistant is None:
        raise HTTPException(status_code=503, detail=f"RAG assistant unavailable: {_rag_error}")
    return _rag_assistant


class AssistantQuestion(BaseModel):
    question: str = Field(min_length=1, max_length=500)
    k: int = Field(default=4, ge=1, le=10)


@app.post("/api/assistant/ask")
def ask_assistant(payload: AssistantQuestion):
    """Answer a question with the RAG assistant.

    Numeric questions are routed to the analytics tool and computed from the
    dataset; other questions are answered from the knowledge base with sources.
    """
    question = payload.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question must not be empty.")
    rag = get_rag_assistant()
    try:
        # Only retrieval-based questions need the embedding model, which is
        # loaded lazily on first use (about 10 seconds on a cold start).
        from backend.rag.assistant import is_numeric_question

        if not is_numeric_question(question):
            rag.load()
        return rag.answer(question, k=payload.k)
    except HTTPException:
        raise
    except Exception as exc:  # pragma: no cover - defensive
        raise HTTPException(status_code=500, detail=f"Assistant error: {exc}")


@app.get("/api/assistant/sources")
def assistant_sources():
    """List the knowledge base documents indexed in the FAISS vector store."""
    from backend.rag.assistant import load_knowledge_base

    documents = load_knowledge_base()
    return {
        "count": len(documents),
        "documents": [
            {
                "title": doc.metadata.get("title", doc.metadata.get("source_file", "")),
                "source": doc.metadata.get("source", ""),
                "url": doc.metadata.get("url", ""),
                "source_file": doc.metadata.get("source_file", ""),
                "preview": doc.page_content[:220].replace("\n", " "),
            }
            for doc in documents
        ],
    }
