
from pathlib import Path

import numpy as np
import pandas as pd
import joblib
import warnings
from sklearn.exceptions import InconsistentVersionWarning

warnings.simplefilter("error", InconsistentVersionWarning)

BASE = Path(__file__).resolve().parent / "cp2_instacart"

# 1. Өгөгдөл болон загвар унших
df = pd.read_csv(BASE / "test_features.csv")

features = [
    "prior_mean",
    "prior_last",
    "prior_std",
    "prior_gap_count",
    "shopping_mean",
    "basket_mean",
    "order_number",
    "aisle_id",
    "department_id",
]

model = joblib.load(BASE / "random_forest.pkl")

# 2. Таамаглал гаргах
df["prediction"] = np.maximum(
    0, model.predict(df[features])
)

# 3. Алдаа тооцоолох
df["error"] = df["prediction"] - df["target_days"]
df["absolute_error"] = df["error"].abs()

df["baseline_error"] = (
    df["prior_mean"] - df["target_days"]
).abs()

# 4. Бодит болон таамагласан утгын статистик
print("\n=== ACTUAL VS PREDICTED ===")

print(
    df[["target_days", "prediction"]]
    .describe(percentiles=[0.25, 0.5, 0.75, 0.9, 0.95])
    .round(2)
    .to_string()
)

# 5. Алдааны статистик
print("\n=== ERROR SUMMARY ===")

print("Mean error:", round(df["error"].mean(), 2))
print("MAE:", round(df["absolute_error"].mean(), 2))
print("Median absolute error:",
      round(df["absolute_error"].median(), 2))
print("90th percentile absolute error:",
      round(df["absolute_error"].quantile(0.90), 2))
print("Maximum error:",
      round(df["absolute_error"].max(), 2))

# 6. Таамаглалын алдааны хязгаар
print("\n=== ERROR TOLERANCE ===")

for days in [1, 3, 7, 14, 30]:
    percentage = (df["absolute_error"] <= days).mean() * 100
    print(f"Within {days} days: {percentage:.2f}%")

# 7. Хэтрүүлсэн болон дутуу таамаглал
print("\n=== PREDICTION DIRECTION ===")

over = (df["error"] > 0).mean() * 100
under = (df["error"] < 0).mean() * 100

print(f"Overprediction: {over:.2f}%")
print(f"Underprediction: {under:.2f}%")

# 8. Бодит хугацаагаар бүлэглэх
df["target_group"] = pd.cut(
    df["target_days"],
    bins=[-np.inf, 7, 14, 30, 60, 90, np.inf],
    labels=["0-7", "7-14", "14-30",
            "30-60", "60-90", "90+"],
)

target_summary = df.groupby(
    "target_group", observed=True
).agg(
    count=("target_days", "size"),
    actual_mean=("target_days", "mean"),
    predicted_mean=("prediction", "mean"),
    forest_MAE=("absolute_error", "mean"),
    baseline_MAE=("baseline_error", "mean"),
)

print("\n=== ERROR BY TARGET INTERVAL ===")
print(target_summary.round(2).to_string())

# 9. Өмнөх худалдан авалтын интервалын тоогоор
# бүлэглэж алдааг шинжлэх
df["history_group"] = pd.cut(
    df["prior_gap_count"],
    bins=[-np.inf, 1, 3, 7, np.inf],
    labels=["1", "2-3", "4-7", "8+"],
)

history_summary = df.groupby(
    "history_group", observed=True
).agg(
    count=("target_days", "size"),
    forest_MAE=("absolute_error", "mean"),
    baseline_MAE=("baseline_error", "mean"),
)

print("\n=== ERROR BY PURCHASE HISTORY ===")
print(history_summary.round(2).to_string())

print("\nError analysis completed.")
