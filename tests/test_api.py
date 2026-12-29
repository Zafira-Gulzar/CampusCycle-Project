"""Tests for the CampusCycle FastAPI backend.

Run from the project root:
    pytest -q
"""

from pathlib import Path
import sys

import pytest
from fastapi.testclient import TestClient

# Allow running pytest from any directory
PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.main import app  # noqa: E402

client = TestClient(app)


# --------------------------------
# Home and health
# --------------------------------

def test_home():
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["status"] == "running"


def test_health():
    data = client.get("/health").json()
    assert data["status"] == "healthy"
    assert data["model_loaded"] is True
    assert data["dataset_loaded"] is True
    assert data["records"] > 0


# --------------------------------
# Summary and insights
# --------------------------------

def test_summary_numbers():
    data = client.get("/api/summary").json()
    assert data["total_records"] == 10886
    assert data["average_demand"] == pytest.approx(191.57, abs=0.01)
    assert data["maximum_demand"] == 977
    assert data["minimum_demand"] == 1


def test_insights_match_data():
    data = client.get("/api/insights").json()
    assert data["peak_demand_hour"] == 17
    assert data["lowest_demand_hour"] == 4
    assert data["peak_demand_month"] == 6
    assert data["peak_hour_average_demand"] == pytest.approx(468.77, abs=0.01)


def test_hourly_has_24_hours():
    data = client.get("/api/hourly").json()["hourly_average_demand"]
    assert len(data) == 24
    assert data["17"] == pytest.approx(468.77, abs=0.01)


# --------------------------------
# Filters and KPIs
# --------------------------------

def test_kpis_are_computed_from_data():
    all_data = client.get("/api/kpis").json()
    filtered = client.get("/api/kpis", params={"season": 2}).json()

    assert filtered["records"] < all_data["records"]
    assert filtered["total_rentals"] < all_data["total_rentals"]
    assert filtered["records"] > 0


def test_filters_change_grouped_results():
    summer = client.get("/api/analytics/grouped", params={"group_by": "weather", "season": 2}).json()
    winter = client.get("/api/analytics/grouped", params={"group_by": "weather", "season": 4}).json()

    summer_clear = next(g for g in summer["groups"] if g["key"] == "1")
    winter_clear = next(g for g in winter["groups"] if g["key"] == "1")

    assert summer_clear["average_demand"] != winter_clear["average_demand"]
    assert summer_clear["records"] > 0 and winter_clear["records"] > 0


def test_grouped_invalid_dimension():
    response = client.get("/api/analytics/grouped", params={"group_by": "not_a_column"})
    assert response.status_code == 400


def test_heatmap_shape():
    data = client.get("/api/analytics/heatmap").json()
    assert len(data["rows"]) == 24
    assert data["days"] == ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    assert all(len(row) == 8 for row in data["rows"])  # hour + 7 days


def test_weekly_series():
    data = client.get("/api/analytics/weekly", params={"season": 3}).json()
    assert len(data["series"]) > 0
    assert data["series"][0]["total_rentals"] > 0


def test_hour_day_comparison():
    data = client.get("/api/analytics/hours").json()
    assert len(data["workingday"]) == 24
    assert len(data["non_workingday"]) == 24
    # Working days have a sharp morning peak at 8 AM
    assert data["workingday"][8] > data["non_workingday"][8]


# --------------------------------
# Dataset records
# --------------------------------

def test_data_pagination():
    data = client.get("/api/data", params={"limit": 10, "offset": 0}).json()
    assert data["returned_records"] == 10
    assert data["total_matching_records"] == 10886
    assert len(data["data"]) == 10


def test_data_sorting():
    data = client.get("/api/data", params={"sort_by": "count", "sort_order": "desc", "limit": 5}).json()
    counts = [row["count"] for row in data["data"]]
    assert counts == sorted(counts, reverse=True)
    assert counts[0] == 977


def test_data_search():
    data = client.get("/api/data", params={"search": "2012-06-01", "limit": 1000}).json()
    assert data["total_matching_records"] > 0
    assert all(row["datetime"].startswith("2012-06-01") for row in data["data"])


def test_data_invalid_sort():
    response = client.get("/api/data", params={"sort_by": "casual; DROP TABLE"})
    assert response.status_code == 400


# --------------------------------
# Prediction
# --------------------------------

SAMPLE_INPUT = {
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
    "dayofweek": 2,
}


def test_predict_sample():
    response = client.post("/api/predict", json=SAMPLE_INPUT)
    assert response.status_code == 200
    body = response.json()
    assert body["predicted_demand"] == pytest.approx(523.59, abs=0.05)
    assert "estimate" in body["note"].lower()


def test_predict_legacy_route_works():
    response = client.post("/predict", json=SAMPLE_INPUT)
    assert response.status_code == 200
    assert "predicted_demand" in response.json()


def test_predict_never_negative():
    quiet_input = dict(SAMPLE_INPUT, hour=4, temp=0.5, atemp=0.5, humidity=100)
    body = client.post("/api/predict", json=quiet_input).json()
    assert body["predicted_demand"] >= 0


def test_predict_validation_errors():
    bad_hour = dict(SAMPLE_INPUT, hour=25)
    assert client.post("/api/predict", json=bad_hour).status_code == 422

    bad_day = dict(SAMPLE_INPUT, holiday=1, workingday=1)
    assert client.post("/api/predict", json=bad_day).status_code == 422


def test_scenario_comparison():
    body = client.post("/api/scenario", json={"scenarios": [SAMPLE_INPUT, dict(SAMPLE_INPUT, weather=3)]}).json()
    scenarios = body["scenarios"]
    assert len(scenarios) == 2
    assert scenarios[0]["difference_from_first"] == 0
    assert scenarios[1]["difference_from_first"] < 0  # bad weather lowers demand


def test_model_metrics_endpoint():
    data = client.get("/api/model/metrics").json()
    assert data["metrics"]["mae"] == pytest.approx(98.38, abs=0.01)
    assert data["metrics"]["r2"] == pytest.approx(0.6361, abs=0.0001)
    assert len(data["limitations"]) > 0


def test_options_endpoint():
    data = client.get("/api/options").json()
    assert len(data["seasons"]) == 4
    assert len(data["weather"]) == 4
    assert len(data["hours"]) == 24
    assert len(data["days"]) == 7


# --------------------------------
# RAG knowledge assistant
# --------------------------------

def test_assistant_sources():
    response = client.get("/api/assistant/sources")
    assert response.status_code == 200
    body = response.json()
    assert body["count"] >= 8
    titles = [doc["title"] for doc in body["documents"]]
    assert any("Rebalancing" in title for title in titles)


def test_assistant_numeric_question_uses_analytics_tool():
    response = client.post("/api/assistant/ask", json={"question": "How many rentals in summer on working days?"})
    assert response.status_code == 200
    body = response.json()
    assert body["mode"] == "analytics_tool"
    assert body["evidence_sufficient"] is True
    assert body["filters"] == {"season": 2, "workingday": 1}
    assert body["data"]["records"] == 1893
    assert body["data"]["total_rentals"] == 401220
    assert "401,220" in body["answer"]
    assert len(body["sources"]) == 1


def test_assistant_dimension_question():
    body = client.post("/api/assistant/ask", json={"question": "Which month has the highest average demand?"}).json()
    assert body["mode"] == "analytics_tool"
    assert body["data"]["dimension"] == "month"
    assert body["data"]["highest"]["key"] == "6"
    assert "June" in body["answer"]


def test_assistant_definition_question_not_routed_to_analytics():
    # "What does RMSLE mean?" contains "mean" but is a concept question
    body = client.post("/api/assistant/ask", json={"question": "What does RMSLE mean?"}).json()
    assert body["mode"] in ("extractive", "llm")
    assert "RMSLE" in body["answer"]


def test_assistant_retrieval_answer_has_sources():
    body = client.post("/api/assistant/ask", json={"question": "What is a good rebalancing strategy for morning peaks?"}).json()
    assert body["mode"] in ("extractive", "llm")
    assert body["evidence_sufficient"] is True
    assert len(body["sources"]) >= 1
    assert all(source["title"] and source["snippet"] for source in body["sources"])


def test_assistant_insufficient_evidence():
    body = client.post("/api/assistant/ask", json={"question": "Who won the football world cup in 2018?"}).json()
    assert body["evidence_sufficient"] is False
    assert body["mode"] == "retrieval"
    assert "enough evidence" in body["answer"]


def test_assistant_validation():
    assert client.post("/api/assistant/ask", json={"question": "   "}).status_code == 400
    assert client.post("/api/assistant/ask", json={"question": ""}).status_code == 422
