
"""AHUI AI - Complete Journey final model analysis."""

import gc
import json

import joblib
import numpy as np
import pandas as pd
import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt

from sklearn.inspection import permutation_importance
from train_complete_journey_v2 import prepare, score, ROOT


DATA_DIR = ROOT / "data" / "complete_journey"

V2_DIR = ROOT / "ml" / "complete_journey" / "v2"

V3_DIR = ROOT / "ml" / "complete_journey" / "v3_full"

OUTPUT_DIR = V3_DIR / "analysis"

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

plt.style.use("ggplot")


def save_chart(filename):
    plt.tight_layout()
    plt.savefig(
        OUTPUT_DIR / filename,
        dpi=300,
        bbox_inches="tight",
        facecolor="white"
    )
    plt.close()

    print("Saved:", filename)


def load_model(directory):
    return joblib.load(
        directory / "repurchase_model.joblib"
    )


# ==============================================
# 1. LOAD TRAINED MODELS
# ==============================================

print("\n===== LOADING MODELS =====")

v2 = load_model(V2_DIR)
v3 = load_model(V3_DIR)

print("V2:", v2["model_name"])
print("V3:", v3["model_name"])

v3_model = v3["model"]
features = v3["features"]


# ==============================================
# 2. SAME TEST DATA COMPARISON
# ==============================================

print("\n===== SAME TEST COMPARISON =====")

rows, _, _, _ = prepare(DATA_DIR, 500)

common_test = rows[
    rows["split"] == "test"
].copy()

comparison = {
    "Historical Mean": score(
        None, ["mean_gap"], common_test
    ),
    "Historical Median": score(
        None, ["median_gap"], common_test
    ),
    "V2 Random Forest": score(
        v2["model"],
        v2["features"],
        common_test
    ),
    "V3 Full Random Forest": score(
        v3["model"],
        v3["features"],
        common_test
    ),
}

comparison_df = pd.DataFrame(comparison).T

print(comparison_df.to_string())

comparison_df.to_csv(
    OUTPUT_DIR / "same_test_comparison.csv"
)

plt.figure(figsize=(10, 5))

bars = plt.bar(
    comparison_df.index,
    comparison_df["MAE_days"],
    color=["#94a3b8", "#64748b", "#2563eb", "#16a34a"]
)

plt.bar_label(bars, fmt="%.2f", padding=4)

plt.ylabel("MAE (Days)")
plt.title("V2 vs V3 - Identical Test Dataset")
plt.xticks(rotation=15)
plt.ylim(
    0,
    comparison_df["MAE_days"].max() * 1.20
)

save_chart("01_same_test_comparison.png")

del rows, common_test
gc.collect()


# ==============================================
# 3. FULL DATASET PREPARATION
# ==============================================

print("\n===== PREPARING FULL TEST DATA =====")

rows, households, _, _ = prepare(
    DATA_DIR,
    2500
)

test = rows[
    rows["split"] == "test"
].copy()

del rows
gc.collect()

print("Households:", households)
print("Test samples:", len(test))

actual = test["target_days"].to_numpy()

predicted = np.maximum(
    v3_model.predict(test[features]),
    0
)

test["predicted_days"] = predicted

test["error"] = predicted - actual

test["absolute_error"] = np.abs(
    test["error"]
)

print("Full test MAE:", test["absolute_error"].mean())

print(
    "Full test RMSE:",
    np.sqrt(np.mean(test["error"] ** 2))
)


# ==============================================
# 4. MODEL PERFORMANCE COMPARISON
# ==============================================

report = json.loads(
    (V3_DIR / "metrics.json").read_text(
        encoding="utf-8"
    )
)

metrics = pd.DataFrame(report["test"]).T

metrics.to_csv(
    OUTPUT_DIR / "full_model_metrics.csv"
)

plt.figure(figsize=(10, 5))

bars = plt.bar(
    metrics.index,
    metrics["MAE_days"],
    color="#2563eb"
)

plt.bar_label(bars, fmt="%.2f", padding=4)

plt.title("Complete Journey V3 - Model Comparison")
plt.ylabel("MAE (Days)")
plt.xticks(rotation=15)
plt.ylim(0, metrics["MAE_days"].max() * 1.20)

save_chart("02_full_model_comparison.png")


# ==============================================
# 5. FEATURE IMPORTANCE
# ==============================================

print("\n===== FEATURE IMPORTANCE =====")

sample = test.sample(
    n=min(4000, len(test)),
    random_state=42
)

importance = permutation_importance(
    v3_model,
    sample[features],
    sample["target_days"],
    scoring="neg_mean_absolute_error",
    n_repeats=3,
    random_state=42,
    n_jobs=1
)

importance_df = pd.DataFrame({
    "feature": features,
    "importance": importance.importances_mean,
    "std": importance.importances_std
}).sort_values(
    "importance",
    ascending=False
)

print(importance_df.to_string(index=False))

importance_df.to_csv(
    OUTPUT_DIR / "feature_importance.csv",
    index=False
)

plot_df = importance_df.sort_values("importance")

plt.figure(figsize=(10, 6))

plt.barh(
    plot_df["feature"],
    plot_df["importance"],
    xerr=plot_df["std"],
    color="#16a34a"
)

plt.axvline(0, color="black", linewidth=1)
plt.xlabel("Increase in MAE (Days)")
plt.title("Permutation Feature Importance")

save_chart("03_feature_importance.png")


# ==============================================
# 6. ACTUAL VS PREDICTED
# ==============================================

print("\n===== ACTUAL VS PREDICTED =====")

plot_sample = test.sample(
    n=min(5000, len(test)),
    random_state=42
)

plt.figure(figsize=(7, 7))

plt.scatter(
    plot_sample["target_days"],
    plot_sample["predicted_days"],
    alpha=0.20,
    s=12,
    color="#2563eb"
)

limit = max(
    plot_sample["target_days"].max(),
    plot_sample["predicted_days"].max()
)

plt.plot(
    [0, limit],
    [0, limit],
    "--",
    color="#dc2626",
    label="Perfect prediction"
)

plt.xlim(0, limit)
plt.ylim(0, limit)
plt.xlabel("Actual Days")
plt.ylabel("Predicted Days")
plt.title("Actual vs Predicted Purchase Gap")
plt.legend()

save_chart("04_actual_vs_predicted.png")


# ==============================================
# 7. ERROR DISTRIBUTION
# ==============================================

print("\n===== ERROR DISTRIBUTION =====")

plt.figure(figsize=(9, 5))

plt.hist(
    test["error"],
    bins=60,
    color="#2563eb",
    alpha=0.8
)

plt.axvline(
    0,
    color="#16a34a",
    linestyle="--",
    label="Zero error"
)

plt.xlabel("Prediction Error (Days)")
plt.ylabel("Frequency")
plt.title("Prediction Error Distribution")
plt.legend()

save_chart("05_error_distribution.png")


# ==============================================
# 8. ERROR BY PRODUCT DEPARTMENT
# ==============================================

print("\n===== ERROR BY DEPARTMENT =====")

department_errors = (
    test.groupby("department")
    .agg(
        samples=("absolute_error", "size"),
        MAE_days=("absolute_error", "mean"),
        average_actual=("target_days", "mean"),
        average_predicted=("predicted_days", "mean")
    )
    .sort_values("MAE_days", ascending=False)
)

print(department_errors.to_string())

department_errors.to_csv(
    OUTPUT_DIR / "department_errors.csv"
)

plot_departments = department_errors[
    department_errors["samples"] >= 100
].head(12).sort_values("MAE_days")

if not plot_departments.empty:
    plt.figure(figsize=(10, 6))

    plt.barh(
        plot_departments.index,
        plot_departments["MAE_days"],
        color="#d97706"
    )

    plt.xlabel("MAE (Days)")
    plt.title("Prediction Error by Department")

    save_chart("06_department_error.png")


# ==============================================
# 9. PREDICTION ERRORS SUMMARY
# ==============================================

summary = {
    "test_samples": len(test),
    "MAE": float(test["absolute_error"].mean()),
    "RMSE": float(
        np.sqrt(np.mean(test["error"] ** 2))
    ),
    "median_absolute_error": float(
        test["absolute_error"].median()
    ),
    "within_3_days_pct": float(
        (test["absolute_error"] <= 3).mean() * 100
    ),
    "within_7_days_pct": float(
        (test["absolute_error"] <= 7).mean() * 100
    ),
    "within_14_days_pct": float(
        (test["absolute_error"] <= 14).mean() * 100
    ),
    "within_30_days_pct": float(
        (test["absolute_error"] <= 30).mean() * 100
    ),
}

(OUTPUT_DIR / "error_summary.json").write_text(
    json.dumps(summary, indent=2),
    encoding="utf-8"
)

print("\n===== FINAL ERROR SUMMARY =====")

print(json.dumps(summary, indent=2))

print("\nAnalysis completed successfully.")
print("Output directory:", OUTPUT_DIR)
