---
title: "CampusCycle — Data Dictionary and Project Methodology"
source: "CampusCycle project (data/data_dictionary.md, reports/EDA_Findings.md, reports/Model_Evaluation.md)"
publisher: "CampusCycle"
---
# CampusCycle — Data Dictionary and Project Methodology

CampusCycle is a bicycle demand analytics application built on the Kaggle Bike Sharing Demand dataset (Capital Bikeshare, Washington, D.C., 2011-2012).

## Columns

- datetime: date and hour of the rental record.
- season: 1 = spring, 2 = summer, 3 = fall, 4 = winter. This is a calendar grouping, not a strict meteorological season.
- holiday: 1 if the day is a holiday, otherwise 0.
- workingday: 1 if the day is neither a weekend nor a holiday, otherwise 0.
- weather: 1 = clear or few clouds, 2 = mist or cloudy, 3 = light rain or snow, 4 = heavy rain or snow.
- temp: temperature in Celsius.
- atemp: feeling temperature in Celsius.
- humidity: relative humidity in percent.
- windspeed: wind speed.
- casual: rentals by non-registered users.
- registered: rentals by registered users.
- count: total rentals, equal to casual plus registered. This is the prediction target.

## Cleaning decisions

The original training file has 10,886 hourly rows and the test file has 6,493 rows. There are no missing values, no duplicate rows and no duplicate timestamps. The cleaning script checks value ranges (humidity 0 to 100, non-negative counts, valid categories) and checks that count equals casual plus registered. Time features are added: year, month, hour, dayofweek, day and dayofyear. Missing hours inside the date range are not filled because the rental count is unknown for them.

## Features used by the model

The Linear Regression model uses hour, month, year, dayofweek, season, holiday, workingday, weather, temp, atemp, humidity and windspeed. The columns casual and registered are excluded because they are parts of the target and would cause data leakage. The datetime column is replaced by its time components.

## Model and evaluation

The model is a Scikit-learn Linear Regression pipeline with one-hot encoding for categorical features and standard scaling for numeric features. It is trained on the first 80 percent of hours and validated on the last 20 percent in chronological order, which avoids using future data to predict the past.

On the chronological validation period the model achieves MAE 98.38, RMSE 131.27 and R-squared 0.6361. Two simple baselines were computed on the same validation period: predicting the training mean gives MAE 176.58 (RMSE 233.93, R-squared -0.16), and predicting the average demand of the same hour of the day gives MAE 110.29 (RMSE 163.29, R-squared 0.44). The model beats both baselines on MAE and RMSE.

## Known limitations

Linear Regression cannot represent sharp peak-hour spikes or interactions such as hour combined with working day. The largest errors occur at 8 AM and 5 to 6 PM. Weather category 4 has only one observation in the training data, so its coefficient is unreliable. The model was trained on Washington, D.C. data from 2011 and 2012; demand in another city or a later year may follow different levels. Predictions are model estimates for planning, not a live operational forecast.
