# CampusCycle — Data Dictionary

| Column | Description | Data Type |
|---|---|---|
| datetime | Date and hour of bicycle rental | DateTime |
| season | Season (1: Spring, 2: Summer, 3: Fall, 4: Winter) | Integer |
| holiday | Whether the day is a holiday (0: No, 1: Yes) | Integer |
| workingday | Whether the day is neither weekend nor holiday (0: No, 1: Yes) | Integer |
| weather | Weather condition category (1–4) | Integer |
| temp | Temperature in Celsius | Float |
| atemp | Feeling temperature in Celsius | Float |
| humidity | Relative humidity percentage | Integer |
| windspeed | Wind speed | Float |
| casual | Number of rentals by non-registered users | Integer |
| registered | Number of rentals by registered users | Integer |
| count | Total bicycle rentals (casual + registered) | Integer |

## Notes
- `count` is the target variable for demand prediction.
- `casual` and `registered` are training dataset target-related columns and should not be used as prediction input features.
- The test dataset does not contain `casual`, `registered`, or `count`.
