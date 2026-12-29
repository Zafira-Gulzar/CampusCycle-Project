---
title: "CampusCycle — Key Findings from the Data"
source: "CampusCycle reports/EDA_Findings.md and reports/Model_Evaluation.md"
publisher: "CampusCycle"
---
# CampusCycle — Key Findings from the Data

These are the main findings from the CampusCycle exploratory data analysis and the Linear Regression model, calculated from the cleaned training data (10,886 hourly records, 2011-01-01 to 2012-12-19).

## Demand patterns

- Hourly demand peaks at 5 PM (average 468.77 rentals) and is lowest at 4 AM (average 6.41 rentals).
- On working days there are two commuting peaks: 8 AM and 5 PM. Weekend demand is a single broad afternoon hump.
- The strongest months are June (average 242.03 rentals) and July; the weakest month is January (average 90.37 rentals).
- Fall has the highest seasonal average (234.42 rentals), followed by Summer (215.25), Winter (198.99) and Spring (116.34).
- Clear weather averages 205.24 rentals per hour, mist or cloudy weather 178.96 and light rain or snow 118.85.
- 2012 averages 238.56 rentals per hour against 144.22 in 2011, so demand grew between the two years.
- Registered users dominate casual users: on average 155.55 against 36.02 rentals per hour, which is about 81 percent of all rentals.

## Model results

- Linear Regression on a chronological 80/20 split: MAE 98.38, RMSE 131.27, R-squared 0.6361.
- Baselines on the same validation period: training mean MAE 176.58 (R-squared -0.16); same-hour average MAE 110.29 (R-squared 0.44).
- The largest errors occur at the commuting peaks, especially 8 AM, because the linear model underfits sharp peaks.

For exact totals and averages for any filter, use the dashboard or the analytics endpoints; the assistant can call the analytics tool for numeric questions.
