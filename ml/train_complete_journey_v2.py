"""AHUI AI / Complete Journey: separate receipt-feature experiment.
Place in AHUI/ml/, raw CSVs in AHUI/data/complete_journey/.
Run from AHUI: python ml/train_complete_journey.py --households 500
Predicts the next observed purchase gap, NOT actual product consumption.
"""
import argparse
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

ROOT = Path(__file__).resolve().parents[1]
SEED = 42
COMMON = [
    "mean_gap",
    "median_gap",
    "last_gap",
    "gap_std",
    "purchase_count",
    "household_mean_shopping_gap",
    "mean_basket_size",
]
CATEGORIES = ["department", "commodity_desc"]
EXTRA = [
    "log_last_quantity", "log_mean_quantity",
    "log_relative_quantity", "log_relative_unit_value",
]


def read_csv(path, columns):
    if not path.is_file():
        raise FileNotFoundError(f"Missing: {path}")
    df = pd.read_csv(path, usecols=lambda c: c.strip().lower() in columns)
    df.columns = df.columns.str.strip().str.lower()
    missing = set(columns) - set(df.columns)
    if missing:
        raise ValueError(f"{path.name}: missing columns {sorted(missing)}")
    return df


def prepare(data_dir, count):
    t = read_csv(data_dir / "transaction_data.csv", [
        "household_key", "basket_id", "day", "product_id", "quantity", "sales_value"
    ])
    for c in ["day", "quantity", "sales_value"]:
        t[c] = pd.to_numeric(t[c], errors="coerce").replace([np.inf, -np.inf], np.nan)
    t = t.dropna(subset=["household_key", "basket_id", "day", "product_id", "quantity", "sales_value"])
    t = t[(t["day"] >= 1) & (t["quantity"] > 0) & (t["sales_value"] >= 0)].copy()
    if t.empty:
        raise ValueError("No valid transaction rows.")
    # The shared DAY index allows a global chronological hold-out.
    first_day, last_day = int(t["day"].min()), int(t["day"].max())
    # Eligibility is based only on the early training period (not future visits).
    train_end = first_day + int(0.70 * (last_day - first_day))
    val_end = first_day + int(0.85 * (last_day - first_day))
    early = t[t["day"] <= train_end]
    visit_counts = early.groupby("household_key")["day"].nunique()
    eligible = visit_counts[visit_counts >= 10].index.to_numpy()
    if len(eligible) == 0:
        raise ValueError("No households with >=10 distinct training-period shopping days.")
    selected = np.random.default_rng(SEED).choice(eligible, min(count, len(eligible)), replace=False)
    t = t[t["household_key"].isin(selected)].copy()
    print(f"Selected households: {len(selected):,}; valid transaction rows: {len(t):,}")

    # A basket contains distinct products. Aggregate to a household day so
    # multiple purchases of the same product on one day form one purchase event.
    hk, p = "household_key", "product_id"
    baskets = (t.groupby([hk, "day", "basket_id"], sort=False)[p].nunique()
               .rename("basket_size").reset_index())
    daily = (baskets.groupby([hk, "day"], sort=False)["basket_size"]
             .agg(basket_item_count="sum", basket_count="size").reset_index()
             .sort_values([hk, "day"]))
    dg = daily.groupby(hk, sort=False)
    daily["mean_basket_size"] = dg["basket_item_count"].cumsum() / dg["basket_count"].cumsum()
    daily["household_mean_shopping_gap"] = (
        (daily["day"] - dg["day"].transform("min")) / dg.cumcount().replace(0, np.nan)
    )

    events = (t.groupby([hk, p, "day"], sort=False)[["quantity", "sales_value"]]
              .sum().reset_index())
    events["unit_value"] = events["sales_value"] / events["quantity"]
    # SALES_VALUE is retailer net revenue, not necessarily consumer expenditure.
    # Only use a within-household/product relative unit-value feature so the
    # input is unitless; treat it as a proxy, not a verified paid price.
    products = read_csv(data_dir / "product.csv", [p, *CATEGORIES])
    if products[p].duplicated().any():
        raise ValueError("Duplicate product_id values in product.csv")
    events = events.merge(products, on=p, how="left", validate="many_to_one")
    events[CATEGORIES] = events[CATEGORIES].fillna("UNKNOWN").astype(str)
    events = events.merge(
        daily[[hk, "day", "mean_basket_size", "household_mean_shopping_gap"]],
        on=[hk, "day"], validate="many_to_one"
    ).sort_values([hk, p, "day"]).reset_index(drop=True)

    g = events.groupby([hk, p], sort=False)
    events["purchase_count"] = g.cumcount() + 1
    n = events["purchase_count"] - 1
    events["last_gap"] = g["day"].diff()
    events["mean_gap"] = (events["day"] - g["day"].transform("min")) / n.replace(0, np.nan)

    # NEW: Historical median gap
    events["median_gap"] = (
        g["last_gap"]
        .expanding(min_periods=1)
        .median()
        .reset_index(level=[0, 1], drop=True)
        .reindex(events.index)
    )

    sq = events["last_gap"].fillna(0) ** 2
    sum_sq = sq.groupby([events[hk], events[p]], sort=False).cumsum()
    events["gap_std"] = np.sqrt((sum_sq / n.replace(0, np.nan) - events["mean_gap"]**2).clip(lower=0))

    # All quantity and unit-value information comes from the feature day or
    # earlier. Logs reduce the influence of unusual/weighted product quantities.
    cum_qty = g["quantity"].cumsum()
    previous_qty = (cum_qty - events["quantity"]) / n.replace(0, np.nan)
    previous_value = (g["unit_value"].cumsum() - events["unit_value"]) / n.replace(0, np.nan)
    qty_ratio = (events["quantity"] / previous_qty.where(previous_qty > 0)).fillna(1).clip(0, 20)
    value_ratio = (events["unit_value"] / previous_value.where(previous_value > 0)).fillna(1).clip(0, 20)
    events["log_last_quantity"] = np.log1p(events["quantity"])
    events["log_mean_quantity"] = np.log1p(cum_qty / events["purchase_count"])
    events["log_relative_quantity"] = np.log1p(qty_ratio)
    events["log_relative_unit_value"] = np.log1p(value_ratio)

    # The label is the next OBSERVED purchase of that same product.
    # Unobserved future intervals stay unknown; never fill with zero.
    events["target_day"] = g["day"].shift(-1)
    events["target_days"] = events["target_day"] - events["day"]


    features = COMMON + EXTRA + CATEGORIES

    rows = events.dropna(
        subset=features + ["target_days", "target_day"]
    ).copy()

    rows = rows[rows["target_days"] > 0].copy()

    # NEW: AHUI-д хамааралгүй ангиллыг хасах
    excluded_departments = [
        "KIOSK-GAS",
        "MISC SALES TRAN",
        "MISC. TRANS."
    ]

    rows["department"] = (
        rows["department"]
        .str.strip()
        .str.upper()
    )

    before = len(rows)

    rows = rows[
        ~rows["department"].isin(excluded_departments)
    ].copy()

    print("Rows before filtering:", before)
    print("Excluded non-inventory rows:", before - len(rows))
    print("Rows after filtering:", len(rows))


    # NEW: Chronological split without crossing periods
    train_mask = (
        rows["target_day"] <= train_end
    )

    validation_mask = (
        (rows["day"] > train_end) &
        (rows["target_day"] <= val_end)
    )

    test_mask = (
        (rows["day"] > val_end) &
        (rows["target_day"] <= last_day)
    )

    rows["split"] = np.select(
        [train_mask, validation_mask, test_mask],
        ["train", "validation", "test"],
        default="excluded"
    )

    print(
        "Cross-period rows excluded:",
        (rows["split"] == "excluded").sum()
    )

    rows = rows[
        rows["split"] != "excluded"
    ].copy()

    return rows, len(selected), train_end, val_end


def make_model(name, features, trees, jobs):
    numeric = [c for c in features if c not in CATEGORIES]
    prep = ColumnTransformer([
        ("numeric", "passthrough", numeric),
        ("category", OneHotEncoder(handle_unknown="ignore", min_frequency=10), CATEGORIES)
    ])
    model = LinearRegression() if name == "linear_common" else RandomForestRegressor(
        n_estimators=trees, max_depth=14, min_samples_leaf=5,
        max_features=0.8, random_state=SEED, n_jobs=jobs,
    )
    return Pipeline([("preprocess", prep), ("regressor", model)])



def score(model, feats, df):
    predictions = (
        df[feats[0]].to_numpy()
        if model is None
        else model.predict(df[feats])
    )

    predictions = np.maximum(predictions, 0)

    return {
        "MAE_days": float(
            mean_absolute_error(
                df["target_days"], predictions
            )
        ),
        "RMSE_days": float(
            np.sqrt(
                mean_squared_error(
                    df["target_days"], predictions
                )
            )
        ),
        "n": len(df),
    }



def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=ROOT / "data" / "complete_journey")
    parser.add_argument("--out-dir", type=Path, default=ROOT / "ml" / "complete_journey")
    parser.add_argument("--households", type=int, default=500)
    parser.add_argument("--trees", type=int, default=50)
    parser.add_argument("--jobs", type=int, default=2)
    args = parser.parse_args()
    if min(args.households, args.trees) < 1:
        parser.error("households and trees must be positive.")
    args.out_dir.mkdir(parents=True, exist_ok=True)
    rows, selected, train_end, val_end = prepare(args.data_dir, args.households)
    train, val, test = (rows[rows["split"].eq(s)] for s in ["train", "validation", "test"])
    print(f"Train={len(train):,}; Validation={len(val):,}; Test={len(test):,}")
    if min(len(train), len(val), len(test)) == 0:
        raise ValueError("A chronological split is empty; try more households.")
    common = COMMON + CATEGORIES
    enhanced = COMMON + EXTRA + CATEGORIES
    designs = {
        "historical_mean": ["mean_gap"],
        "historical_median": ["median_gap"],
        "linear_common": common,
        "rf_common": common,
        "rf_enhanced": enhanced,
    }

    validation = {}

    for name, feats in designs.items():
        print("Validation:", name, flush=True)

        model = (
            None
            if name.startswith("historical_")
            else make_model(
                name, feats, args.trees, args.jobs
            )
        )

        if model is not None:
            model.fit(
                train[feats],
                train["target_days"]
            )

        validation[name] = score(
            model, feats, val
        )

    chosen = min(
        validation,
        key=lambda name: validation[name]["MAE_days"]
    )



    trainval = pd.concat(
        [train, val],
        ignore_index=True
    )

    scores = {}

    for name, feats in designs.items():
        print("Test:", name, flush=True)

        model = (
            None
            if name.startswith("historical_")
            else make_model(
                name, feats, args.trees, args.jobs
            )
        )

        if model is not None:
            model.fit(
                trainval[feats],
                trainval["target_days"]
            )

        scores[name] = score(
            model, feats, test
        )

        if name == chosen:
            joblib.dump(
                {
                    "model_name": name,
                    "model": model,
                    "features": feats,
                    "target": "days_until_next_purchase",
                    "sklearn_version": sklearn.__version__,
                },
                args.out_dir / "repurchase_model.joblib",
                compress=3
            )

    report = {
        "dataset": "Complete Journey", "selected_model": chosen,
        "selection_metric": "validation MAE (days)",
        "households": selected, "train_last_target_day": train_end,
        "validation_last_target_day": val_end,
        "train_rows": len(train), "validation_rows": len(val), "test_rows": len(test),
        "validation": validation, "test": scores,
        "versions": {"pandas": pd.__version__, "numpy": np.__version__,
                     "scikit_learn": sklearn.__version__, "joblib": joblib.__version__},
        "limitation": "Only observed repeat purchases; not inventory depletion or all products.",
    }
    (args.out_dir / "metrics.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    table = pd.DataFrame(scores).T
    table.to_csv(args.out_dir / "metrics.csv", index_label="model")
    print(table.to_string())
    print(f"Selected: {chosen}; outputs: {args.out_dir}")


if __name__ == "__main__":
    main()
