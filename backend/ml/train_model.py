"""
CampusCycle machine-learning pipeline.

Trains the Linear Regression demand model on the cleaned training data and
saves the fitted pipeline (preprocessing + regressor) for the FastAPI backend.

The split is chronological: the model is trained on the earlier 80% of hours
and evaluated on the later 20%, so the validation period is never seen during
training. Two simple baselines (training mean and same-hour average) are
computed for comparison.

Run from the project root:
    python backend/ml/train_model.py
"""

from pathlib import Path
import json
import numpy as np
import pandas as pd
import joblib

from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler


PROJECT_DIR = Path(__file__).resolve().parents[2]
DATA_PATH = PROJECT_DIR / "data" / "cleaned_train.csv"
MODEL_PATH = PROJECT_DIR / "backend" / "models" / "linear_regression_model.pkl"
METRICS_PATH = PROJECT_DIR / "reports" / "model_metrics.json"

FEATURE_COLUMNS = [
    "season", "holiday", "workingday", "weather",
    "temp", "atemp", "humidity", "windspeed",
    "year", "month", "hour", "dayofweek",
]

CATEGORICAL_FEATURES = [
    "season", "holiday", "workingday", "weather", "month", "hour", "dayofweek",
]

NUMERICAL_FEATURES = ["temp", "atemp", "humidity", "windspeed", "year"]

TEST_SIZE = 0.20


def build_pipeline():
    """Create the preprocessing + Linear Regression pipeline."""
    preprocessor = ColumnTransformer(
        transformers=[
            ("categorical", OneHotEncoder(handle_unknown="ignore"), CATEGORICAL_FEATURES),
            ("numerical", StandardScaler(), NUMERICAL_FEATURES),
        ]
    )
    return Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            ("regressor", LinearRegression()),
        ]
    )


def evaluate(y_true, y_pred):
    """Return MAE, RMSE and R² for a set of predictions."""
    return {
        "mae": float(mean_absolute_error(y_true, y_pred)),
        "rmse": float(np.sqrt(mean_squared_error(y_true, y_pred))),
        "r2": float(r2_score(y_true, y_pred)),
    }


def main():
    df = pd.read_csv(DATA_PATH, parse_dates=["datetime"])
    df = df.sort_values("datetime").reset_index(drop=True)

    split_index = int(len(df) * (1 - TEST_SIZE))
    train_data = df.iloc[:split_index]
    val_data = df.iloc[split_index:]

    X_train = train_data[FEATURE_COLUMNS]
    y_train = train_data["count"]
    X_val = val_data[FEATURE_COLUMNS]
    y_val = val_data["count"]

    model = build_pipeline()
    model.fit(X_train, y_train)
    y_pred = model.predict(X_val)

    model_metrics = evaluate(y_val, y_pred)

    mean_baseline = evaluate(y_val, np.full(len(y_val), y_train.mean()))

    hour_profile = train_data.groupby("hour")["count"].mean()
    hour_baseline = evaluate(y_val, val_data["hour"].map(hour_profile))

    print("Validation period:",
          val_data["datetime"].min(), "to", val_data["datetime"].max())
    print("Linear Regression :", {k: round(v, 4) for k, v in model_metrics.items()})
    print("Baseline (mean)   :", {k: round(v, 4) for k, v in mean_baseline.items()})
    print("Baseline (hour)   :", {k: round(v, 4) for k, v in hour_baseline.items()})

    # Save validation metrics for the API (/api/model/metrics) and the report
    metrics_payload = {
        "mae": round(model_metrics["mae"], 2),
        "rmse": round(model_metrics["rmse"], 2),
        "r2": round(model_metrics["r2"], 4),
        "baseline_mean_mae": round(mean_baseline["mae"], 2),
        "baseline_mean_rmse": round(mean_baseline["rmse"], 2),
        "baseline_hour_mae": round(hour_baseline["mae"], 2),
        "baseline_hour_rmse": round(hour_baseline["rmse"], 2),
        "train_rows": int(len(train_data)),
        "validation_rows": int(len(val_data)),
        "validation_start": str(val_data["datetime"].min()),
        "validation_end": str(val_data["datetime"].max()),
    }
    METRICS_PATH.parent.mkdir(parents=True, exist_ok=True)
    METRICS_PATH.write_text(json.dumps(metrics_payload, indent=2), encoding="utf-8")
    print("Metrics saved to:", METRICS_PATH)

    # Refit on the full dataset for the deployed artefact
    final_model = build_pipeline()
    final_model.fit(df[FEATURE_COLUMNS], df["count"])

    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(final_model, MODEL_PATH)
    print("Model saved to:", MODEL_PATH)


if __name__ == "__main__":
    main()
