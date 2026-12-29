# CampusCycle — Exploratory Data Analysis (EDA) Findings

## 1. Introduction

Exploratory Data Analysis (EDA) was performed on the Kaggle **Bike Sharing Demand** dataset to understand bicycle rental patterns and identify the factors associated with rental demand. The analysis covers time-related features, weather conditions and their relationship with hourly rental counts.

All numbers below were calculated from the cleaned training data (`data/cleaned_train.csv`, 10,886 hourly records from 2011-01-01 00:00 to 2012-12-19 23:00). The full analysis is in `notebooks/01_data_understanding.ipynb`; the charts are saved in `reports/figures/`.

## 2. Data Preparation Summary

| Check | Result |
|---|---|
| Training rows / columns | 10,886 rows, 12 original columns |
| Test rows / columns | 6,493 rows, 9 original columns (no `count`) |
| Missing values | None in train or test |
| Duplicate rows / duplicate timestamps | 0 |
| Invalid values (humidity outside 0–100, negative counts, unknown categories) | None |
| `count = casual + registered` | True for every row |
| Missing hours inside the training range | 6,370 hours (most are the 2011-01-01 to 2011-01-19 period that only appears in the test file) |

**Cleaning decisions**

- `datetime` is parsed and rows are sorted chronologically.
- Time features are added: `year`, `month`, `hour`, `dayofweek`, `day`, `dayofyear`.
- Missing hours are **not** filled because the rental count is unknown for them; they are only reported.
- No rows were removed: the original data had no quality problems, so cleaning only adds features and validates ranges. This is implemented in `backend/preprocessing/cleaning.py`.

## 3. Key Findings

### 3.1 Hourly Demand

- Bicycle rental demand varies strongly through the day.
- The highest average demand occurs at 5 PM (hour 17): **468.77 rentals** per hour.
- The lowest average demand occurs at 4 AM (hour 4): **6.41 rentals** per hour.
- On working days there are two clear commuting peaks: 8 AM (479.9 rentals) and 5 PM (529.2 rentals). Weekend demand is a single broad afternoon hump (highest at 1 PM with 387.8 rentals), which is why weekday and weekend averages look similar overall even though the shape is different.

### 3.2 Daily Demand

- Average demand is fairly flat across the week: Monday–Saturday are between 188 and 198 rentals, and Sunday is the lowest at **180.84**.
- The small gap between the best and worst weekday hides the weekday/weekend shape difference described in 3.1.

### 3.3 Monthly and Seasonal Demand

- Demand is higher in warmer months. June (month 6) has the highest average (**242.03** rentals); January has the lowest (**90.37** rentals).
- By season: Spring (1) = 116.34, Summer (2) = 215.25, Fall (3) = 234.42, Winter (4) = 198.99. Note that the Kaggle "season" label is a 4-level calendar grouping, not a strict meteorological season.
- 2012 averages 238.56 rentals per hour against 144.22 in 2011, so demand grew substantially between the two years. This year effect is a strong predictor and is captured by the `year` feature.

### 3.4 Weather Conditions

- Demand falls as weather gets worse: clear (1) = 205.24, mist/cloudy (2) = 178.96, light rain/snow (3) = 118.85 rentals.
- Weather category 4 (heavy rain/snow) appears only **once** in the training data, so its average (164.0) is not a reliable estimate.
- Temperature has a moderate positive correlation with demand (r = 0.39); "feeling" temperature behaves similarly (r = 0.39).
- Humidity has a moderate negative correlation (r = -0.32).
- Wind speed has a very weak positive correlation (r = 0.10).

### 3.5 Working Days and Holidays

- Working days average 193.01 rentals and non-working days 188.51; the difference is small because of the shape effect in 3.1.
- Holidays are rare (311 rows, 13 distinct dates) and average 185.88 rentals, slightly below non-holidays (191.74).

### 3.6 Target Distribution and Outliers

- `count` ranges from 1 to 977, with mean 191.57 and median 145. It is right-skewed (skewness 1.24), so a few very busy hours pull the average up.
- The maximum (977) is far above the 75th percentile (284). High values are plausible peak-hour counts, not data errors, so they were kept.
- The busiest single day is 2012-09-15 with 8,714 rentals; the data covers 456 calendar days.
- Registered users (average 155.55 rentals per hour) dominate casual users (36.02). Because `count = casual + registered`, the correlation of `registered` with `count` is 0.97 while `casual` is 0.69; neither column is used as a model input (that would be target leakage).

### 3.7 Correlation Analysis

- The strongest simple correlations with `count` are hour (0.40), temperature (0.39) and humidity (-0.32). Wind speed is weak (0.10).
- `temp` and `atemp` are almost duplicates of each other (r = 0.985), so they carry nearly the same information.
- Correlation does not imply causation; these numbers only show linear association.

## 4. Visualizations

The EDA notebook includes the following 10 visualizations (saved as PNG files in `reports/figures/`):

1. Average Bicycle Rentals by Hour (`01_hourly_demand.png`)
2. Average Bicycle Rentals by Day of Week (`02_weekday_demand.png`)
3. Average Bicycle Rentals by Month (`03_monthly_demand.png`)
4. Average Bicycle Rentals by Season (`04_seasonal_demand.png`)
5. Average Bicycle Rentals by Weather (`05_weather_demand.png`)
6. Temperature vs Bicycle Rentals (`06_temperature_vs_demand.png`)
7. Humidity vs Bicycle Rentals (`07_humidity_vs_demand.png`)
8. Windspeed vs Bicycle Rentals (`08_windspeed_vs_demand.png`)
9. Working Day vs Non-Working Day Demand (`09_workingday_demand.png`)
10. Correlation Heatmap (`10_correlation_heatmap.png`)

## 5. Implications for Machine Learning

The EDA findings guided the feature selection for the Linear Regression model:

- Time-related features: `hour`, `month`, `year`, `dayofweek`.
- Weather-related features: `temp`, `humidity`, `windspeed`.
- Categorical context: `season`, `weather`, `holiday`, `workingday`.

`casual` and `registered` are **not** used as inputs because they are parts of the target (`count = casual + registered`) and would cause data leakage.

## 6. Conclusion

Bicycle rental demand is strongly tied to the hour of the day, the season and the weather. Demand peaks at 5 PM and at 8 AM on working days, is highest in June and lowest in January, and drops when the weather worsens. Temperature and humidity show useful correlations with demand, while wind speed is weak. These findings form the basis of the CampusCycle demand prediction model and the interactive dashboard.

**Notebook References:** `notebooks/01_data_understanding.ipynb`, `notebooks/02_linear_regression.ipynb`

**Dataset:** Bike Sharing Demand — Kaggle Competition (https://www.kaggle.com/competitions/bike-sharing-demand/data).
