
import json
from pathlib import Path
from functools import lru_cache

import joblib
import numpy as np
import pandas as pd
import sklearn


ROOT = Path(__file__).resolve().parents[2]

MODEL_DIR = (
    ROOT
    / "ml"
    / "complete_journey"
    / "v3_full"
)

MODEL_PATH = MODEL_DIR / "repurchase_model.joblib"
METRICS_PATH = MODEL_DIR / "metrics.json"


EXPECTED_FEATURES = [
    "mean_gap",
    "median_gap",
    "last_gap",
    "gap_std",
    "purchase_count",
    "household_mean_shopping_gap",
    "mean_basket_size",
    "department",
    "commodity_desc",
]


def get_complete_journey_metrics():
    with open(
        METRICS_PATH,
        encoding="utf-8"
    ) as file:
        return json.load(file)


@lru_cache(maxsize=1)
def load_complete_journey_model():

    if not MODEL_PATH.is_file():
        raise FileNotFoundError(
            "Complete Journey model not found."
        )

    metrics = get_complete_journey_metrics()

    expected_version = metrics.get(
        "versions", {}
    ).get("scikit_learn")

    if (
        expected_version
        and expected_version != sklearn.__version__
    ):
        raise RuntimeError(
            "Scikit-learn version mismatch: "
            f"trained={expected_version}, "
            f"backend={sklearn.__version__}"
        )

    artifact = joblib.load(MODEL_PATH)

    features = artifact["features"]

    if list(features) != EXPECTED_FEATURES:
        raise RuntimeError(
            "Model feature schema does not match."
        )

    if artifact.get("model") is None:
        raise RuntimeError(
            "Random Forest model is unavailable."
        )

    return artifact


def predict_complete_journey(data: dict):

    artifact = load_complete_journey_model()

    model = artifact["model"]
    features = artifact["features"]

    missing = [
        feature
        for feature in features
        if feature not in data
    ]

    if missing:
        raise ValueError(
            f"Missing features: {missing}"
        )

    df = pd.DataFrame([data])

    df["department"] = (
        df["department"]
        .str.strip()
        .str.upper()
    )

    df = df[features]

    prediction = float(
        model.predict(df)[0]
    )

    if not np.isfinite(prediction):
        raise RuntimeError(
            "Invalid model prediction."
        )

    predicted_days = max(0.0, prediction)

    return {
        "model": "Random Forest",
        "model_version": "complete_journey_v3_full",
        "dataset": "Complete Journey",
        "prediction_type": "next_observed_purchase_gap",
        "predicted_days": round(predicted_days, 1),
        "purchase_count": data["purchase_count"],
        "meaning": (
            "Сүүлийн худалдан авалтаас дараагийн "
            "ажиглагдах худалдан авалт хүртэлх "
            "таамагласан хугацаа"
        ),
        "is_actual_consumption": False
    }
