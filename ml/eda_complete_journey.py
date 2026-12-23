import numpy as np
import pandas as pd

from train_complete_journey import prepare, ROOT


DATA_DIR = ROOT / "data" / "complete_journey"

# Одоогийн сургалттай ижил өгөгдөл бэлтгэх
rows, households, train_end, val_end = prepare(
    DATA_DIR,
    500
)

print("\n===== DATASET INFORMATION =====")
print("Selected households:", households)
print("Total ML rows:", len(rows))
print("Train end:", train_end)
print("Validation end:", val_end)
print("Unique products:", rows["product_id"].nunique())

print("\n===== TARGET DISTRIBUTION =====")

print(
    rows.groupby("split")["target_days"]
    .describe(
        percentiles=[0.25, 0.5, 0.75, 0.9, 0.95, 0.99]
    )
    .to_string()
)

print("\n===== LONG PURCHASE GAPS =====")

for split in ["train", "validation", "test"]:
    subset = rows[rows["split"] == split]

    print(f"\n{split.upper()}")

    for days in [30, 60, 90, 180, 365]:
        count = (subset["target_days"] > days).sum()
        percent = count / len(subset) * 100

        print(f"Over {days} days: {count:,} ({percent:.2f}%)")


print("\n===== PURCHASE HISTORY =====")

print(
    rows.groupby("split")["purchase_count"]
    .describe()
    .to_string()
)

print("\n===== TOP PRODUCT DEPARTMENTS =====")

department_stats = (
    rows.groupby("department")
    .agg(
        samples=("target_days", "size"),
        mean_gap=("target_days", "mean"),
        median_gap=("target_days", "median"),
        max_gap=("target_days", "max")
    )
    .sort_values("samples", ascending=False)
)

print(department_stats.head(20).to_string())


print("\n===== TIME SPLIT CHECK =====")

val = rows[rows["split"] == "validation"]
test = rows[rows["split"] == "test"]

print(
    "Validation feature days in training period:",
    (val["day"] <= train_end).sum()
)

print(
    "Test feature days before test period:",
    (test["day"] <= val_end).sum()
)


print("\n===== HISTORICAL BASELINE ERROR =====")

test = test.copy()

test["absolute_error"] = (
    test["target_days"] - test["mean_gap"]
).abs()

test["gap_group"] = pd.cut(
    test["target_days"],
    bins=[0, 7, 14, 30, 60, 90, 180, 365, np.inf],
    include_lowest=True
)

print(
    test.groupby("gap_group", observed=True)
    .agg(
        samples=("target_days", "size"),
        mae=("absolute_error", "mean")
    )
    .to_string()
)

print("\n===== WORST DEPARTMENTS =====")

worst_departments = (
    test.groupby("department")
    .agg(
        samples=("absolute_error", "size"),
        mae=("absolute_error", "mean")
    )
)

print(
    worst_departments[worst_departments["samples"] >= 100]
    .sort_values("mae", ascending=False)
    .head(15)
    .to_string()
)

print("\nEDA completed.")