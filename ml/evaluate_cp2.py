
from pathlib import Path
import json
import warnings

import numpy as np
import pandas as pd
import joblib

from sklearn.exceptions import InconsistentVersionWarning
from sklearn.metrics import (
    mean_absolute_error,
    mean_squared_error,
    r2_score,
)

# Загварын хувилбар зөрвөл анхааруулгыг алдаа болгон гаргах
warnings.simplefilter("error", InconsistentVersionWarning)

# 1. Файлуудын байршил
BASE = Path(__file__).resolve().parent / "cp2_instacart"

# 2. Тест өгөгдөл унших
df = pd.read_csv(BASE / "test_features.csv")

# 3. Загварт ашиглах шинж чанарууд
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

X = df[features]
y = df["target_days"]

print("Test rows:", len(df))
print("Feature count:", X.shape[1])
print("Missing feature values:", X.isna().sum().sum())
print("Missing target values:", y.isna().sum())

# 4. Сургасан загваруудыг унших
linear = joblib.load(BASE / "linear_regression.pkl")
forest = joblib.load(BASE / "random_forest.pkl")

print("\nSaved models loaded successfully")

# 5. Таамаглал гаргах
predictions = {
    "Historical Mean": X["prior_mean"].to_numpy(),
    "Linear Regression": np.maximum(0, linear.predict(X)),
    "Random Forest": np.maximum(0, forest.predict(X)),
}

# 6. Загвар бүрийг үнэлэх
results = []

for name, predicted in predictions.items():
    results.append({
        "model": name,
        "MAE_days": mean_absolute_error(y, predicted),
        "RMSE_days": np.sqrt(mean_squared_error(y, predicted)),
        "R2": r2_score(y, predicted),
    })

results_df = pd.DataFrame(results)

print("\nMODEL EVALUATION")
print(results_df.to_string(index=False))

# 7. Checkpoint 2-ын анхны үр дүнг унших
with open(BASE / "metrics.json", encoding="utf-8") as f:
    original = json.load(f)

original_df = pd.DataFrame(original["metrics"])

# 8. Анхны болон дахин тооцоолсон үр дүнг харьцуулах
comparison = results_df.merge(
    original_df,
    on="model",
    suffixes=("_new", "_original"),
)

print("\nCHECKPOINT 2 VALIDATION")

for metric in ["MAE_days", "RMSE_days", "R2"]:
    matched = np.allclose(
        comparison[f"{metric}_new"],
        comparison[f"{metric}_original"],
        atol=1e-6,
        rtol=0,
    )

    print(f"{metric}: {'MATCH' if matched else 'DIFFERENT'}")

print("\nEvaluation completed.")
