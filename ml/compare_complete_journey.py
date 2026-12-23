
import joblib
import pandas as pd

from train_complete_journey_v2 import prepare, score, ROOT

DATA_DIR = ROOT / "data" / "complete_journey"

# V2 сургалттай ижил Test өгөгдөл бэлтгэх
rows, _, _, _ = prepare(DATA_DIR, 500)

test = rows[rows["split"] == "test"].copy()

models = {
    "V1": ROOT / "ml/complete_journey/smoke/repurchase_model.joblib",
    "V2": ROOT / "ml/complete_journey/v2/repurchase_model.joblib",
}

results = {}

for version, path in models.items():
    artifact = joblib.load(path)

    results[version] = score(
        artifact["model"],
        artifact["features"],
        test
    )

    print(
        version,
        "Model:",
        artifact["model_name"]
    )

results["historical_mean"] = score(
    None, ["mean_gap"], test
)

results["historical_median"] = score(
    None, ["median_gap"], test
)

table = pd.DataFrame(results).T

print("\n===== SAME TEST DATA COMPARISON =====")
print(table.to_string())

output = ROOT / "ml/complete_journey/v2/comparison.csv"

table.to_csv(output, index_label="model")

print("\nSaved:", output)
