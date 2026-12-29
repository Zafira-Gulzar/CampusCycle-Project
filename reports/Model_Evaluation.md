# CampusCycle — Model Evaluation Report

**Model:** Linear Regression (Scikit-learn `Pipeline`)
**Target:** `count` — total hourly bicycle rentals
**Training data:** `data/cleaned_train.csv` — 10,886 hourly records, 2011-01-01 00:00 to 2012-12-19 23:00
**Validation data:** chronological last 20% of hours — 2,178 records, 2012-08-05 05:00 to 2012-12-19 23:00

## 1. Features

| Type | Features |
|---|---|
| Categorical (one-hot encoded) | `season`, `holiday`, `workingday`, `weather`, `month`, `hour`, `dayofweek` |
| Numerical (standard scaled) | `temp`, `atemp`, `humidity`, `windspeed`, `year` |

`temp` and `atemp` are kept together because both are in the saved pipeline; they are almost duplicates (r = 0.985), so for an even simpler model one of them could be dropped.

`casual` and `registered` are **not** used as inputs because `count = casual + registered`; using them would be target leakage. `datetime` is also excluded and replaced by its time components.

## 2. Train / validation strategy

The split is **chronological**, not random:

```python
train_df = train_df.sort_values('datetime')
split_index = int(len(train_df) * 0.80)
train_data = train_df.iloc[:split_index]   # 8,708 rows
val_data   = train_df.iloc[split_index:]   # 2,178 rows
```

A random split would mix hours from December 2012 into training and hours from January 2011 into validation, which lets the model learn the future and overstates accuracy. The chronological split is the honest test of "predict next hour from past hours".

## 3. Results

| Model | MAE | RMSE | R² |
|---|---|---|---|
| Baseline 1 — predict training mean | 176.58 | 233.93 | -0.16 |
| Baseline 2 — predict same-hour average from training data | 110.29 | 163.29 | 0.44 |
| **Linear Regression (this model)** | **98.38** | **131.27** | **0.6361** |

**Interpretation**

- The model beats both baselines, so the weather, season and calendar features add real information beyond hour-of-day alone.
- R² = 0.6361 — the model explains about **63.6%** of the variation in hourly demand in the validation period.
- MAE = 98.38 — a typical prediction is about 98 rentals away from the truth. Average demand is about 191 rentals per hour, so the typical error is roughly half an average hour.
- RMSE (131.27) > MAE (98.38) — a small number of hours have errors far above the typical value.

## 4. Where the model does well and where it fails

Mean absolute error by hour (validation set):

| Hour | MAE | Hour | MAE |
|---|---|---|---|
| 0 | 64.16 | 12 | 100.27 |
| 1 | 70.01 | 13 | 108.24 |
| 2 | 73.18 | 14 | 110.35 |
| 3 | 70.07 | 15 | 95.27 |
| 4 | 75.74 | 16 | 91.80 |
| 5 | 70.17 | 17 | 194.57 |
| 6 | 52.70 | 18 | 187.41 |
| 7 | 169.08 | 19 | 111.76 |
| 8 | **272.44** | 20 | 69.74 |
| 9 | 57.18 | 21 | 50.48 |
| 10 | 75.85 | 22 | **44.09** |
| 11 | 94.40 | 23 | 50.37 |

- **Best:** 10 PM (44.09), 11 PM (50.37) and 9 PM (50.48) — flat, predictable night-time demand.
- **Worst:** 8 AM (272.44), then 5 PM (194.57) and 6 PM (187.41) — the commuting peaks.

The residual histogram is roughly centred on zero, so the model is not systematically biased, but the residuals are heavy-tailed: a few busy hours are badly under-predicted.

**Why it underfits at the peaks:** a linear model combines independent additive effects, so the effect of "8 AM" and the effect of "good weather" are added together. Real demand at 8 AM is much higher than that additive estimate because the commuting peak and pleasant weather interact. The single sharp peak hour cannot be represented by one straight line.

## 5. Feature coefficient analysis

Top coefficients (from `reports/model_coefficients.csv`):

| Feature | Coefficient |
|---|---|
| `hour_17` | +236.91 |
| `hour_18` | +208.69 |
| `hour_8` | +168.27 |
| `hour_3` | −152.70 |
| `hour_4` | −152.37 |
| `hour_2` | −140.87 |
| `hour_5` | −137.66 |
| `hour_1` | −131.43 |
| `hour_0` | −116.37 |
| `hour_19` | +106.93 |
| `weather_4` | −98.13 |
| `hour_16` | +90.72 |

Categorical coefficients are differences relative to the reference category of each column, so only the size and direction of the effect matter, not the absolute values. The picture is clear: hour of day dominates, then the small hours are strongly negative, and bad weather reduces demand.

`weather_4` (heavy rain/snow) has a large negative coefficient but only **one** observation in the training data, so it must not be trusted.

## 6. Model limitations

- **Linearity.** The model assumes additive, linear effects and cannot represent the sharp peak-hour spikes or interactions such as hour × working day.
- **Peak-hour error.** The largest errors are exactly at the commuting peaks (8 AM, 5–6 PM).
- **Rare categories.** Weather 4 has a single training record.
- **Geography and time.** The data is Washington, D.C. 2011–2012; a different city or a later year will have different absolute demand levels and seasonal patterns.
- **Unexplained variation.** About 36% of the validation variance is not captured.
- **Estimates, not promises.** Predictions are statistical estimates for planning, not a live operational forecast.

## 7. Saved artefact

The final pipeline is refitted on the full training set and saved to:

`backend/models/linear_regression_model.pkl`

The saved file contains the `OneHotEncoder`, the `StandardScaler` and the `LinearRegression` regressor, so the API can call `model.predict()` directly on raw feature columns without repeating any preprocessing.

**Notebook:** `notebooks/02_linear_regression.ipynb`
**Charts:** `reports/figures/model_*.png`
