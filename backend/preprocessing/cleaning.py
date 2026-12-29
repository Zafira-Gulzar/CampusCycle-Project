"""
CampusCycle data preparation.

Loads the original Kaggle "Bike Sharing Demand" files (data/train.csv and
data/test.csv), checks them for quality problems and writes the cleaned
datasets used by the notebooks and the API.

Cleaning decisions (also documented in reports/EDA_Findings.md):
  1. Parse the `datetime` column and sort rows chronologically.
  2. Check for missing values, duplicate timestamps and invalid value ranges.
  3. Remove duplicate timestamps if any exist.
  4. Add time features: year, month, hour, dayofweek, day, dayofyear.
  5. Keep every valid row. Missing hours are NOT filled because the target
     `count` is unknown for them; they are only counted and reported.

Run from the project root:
    python backend/preprocessing/cleaning.py
"""

from pathlib import Path
import pandas as pd


TIME_FEATURES = ["year", "month", "hour", "dayofweek", "day", "dayofyear"]

# Allowed (minimum, maximum) values for each numeric column.
# None means the bound is not enforced.
VALID_RANGES = {
    "season": (1, 4),
    "holiday": (0, 1),
    "workingday": (0, 1),
    "weather": (1, 4),
    "humidity": (0, 100),
    "temp": (0, 100),
    "atemp": (0, 100),
    "windspeed": (0, 100),
    "casual": (0, None),
    "registered": (0, None),
    "count": (0, None),
}

REQUIRED_COLUMNS = [
    "datetime", "season", "holiday", "workingday", "weather",
    "temp", "atemp", "humidity", "windspeed",
]


def validate_bike_data(df, dataset_name="dataset"):
    """Raise a clear error if the data has structural problems."""
    missing_columns = [col for col in REQUIRED_COLUMNS if col not in df.columns]
    if missing_columns:
        raise ValueError(f"{dataset_name} is missing columns: {missing_columns}")

    missing = df.isnull().sum()
    if missing.any():
        raise ValueError(
            f"Missing values found in {dataset_name}:\n{missing[missing > 0]}"
        )

    for col, (low, high) in VALID_RANGES.items():
        if col not in df.columns:
            continue
        if low is not None and (df[col] < low).any():
            raise ValueError(f"{dataset_name}: {col} has values below {low}")
        if high is not None and (df[col] > high).any():
            raise ValueError(f"{dataset_name}: {col} has values above {high}")

    # The target is the sum of the two user types.
    if {"casual", "registered", "count"}.issubset(df.columns):
        if not (df["casual"] + df["registered"] == df["count"]).all():
            raise ValueError(f"{dataset_name}: count is not casual + registered")


def clean_bike_data(df, dataset_name="dataset"):
    """Clean and preprocess the CampusCycle bike-sharing dataset.

    Returns a new DataFrame with parsed datetime and time features added.
    """
    df = df.copy()
    validate_bike_data(df, dataset_name)

    # Convert datetime and sort chronologically
    df["datetime"] = pd.to_datetime(df["datetime"])
    df = df.sort_values("datetime")

    # Drop duplicate timestamps (none exist in the original Kaggle files,
    # but this keeps the function safe for future uploads).
    before = len(df)
    df = df.drop_duplicates(subset="datetime", keep="first")
    removed = before - len(df)
    if removed:
        print(f"{dataset_name}: removed {removed} duplicate timestamps")

    # Extract date and time features
    df["year"] = df["datetime"].dt.year
    df["month"] = df["datetime"].dt.month
    df["hour"] = df["datetime"].dt.hour
    df["dayofweek"] = df["datetime"].dt.day_of_week
    df["day"] = df["datetime"].dt.day
    df["dayofyear"] = df["datetime"].dt.dayofyear

    df = df.reset_index(drop=True)

    # Count gaps in the hourly coverage (informational only)
    expected_hours = pd.date_range(df["datetime"].min(), df["datetime"].max(), freq="h")
    missing_hours = len(set(expected_hours) - set(df["datetime"]))
    print(f"{dataset_name}: {removed} duplicate timestamps, "
          f"{missing_hours} missing hours in range, final shape {df.shape}")

    return df


def main():
    # Project root directory
    project_dir = Path(__file__).resolve().parents[2]
    data_dir = project_dir / "data"

    # Load original datasets
    train_df = pd.read_csv(data_dir / "train.csv")
    test_df = pd.read_csv(data_dir / "test.csv")

    # Preprocess datasets
    cleaned_train = clean_bike_data(train_df, "Training data")
    cleaned_test = clean_bike_data(test_df, "Test data")

    # Save cleaned datasets
    cleaned_train.to_csv(data_dir / "cleaned_train.csv", index=False)
    cleaned_test.to_csv(data_dir / "cleaned_test.csv", index=False)

    print("Cleaned datasets saved successfully!")


if __name__ == "__main__":
    main()
