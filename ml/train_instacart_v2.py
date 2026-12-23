"""AHUI AI: repeat-purchase interval regression (Instacart 2017).
Place this script in AHUI/ml/; CSVs in AHUI/ml/data/raw/.
This predicts the next observed purchase interval, not actual stock depletion.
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

ROOT = Path(__file__).resolve().parent
NUM = [
    "mean_gap", "last_gap", "gap_std", "purchase_count",
    "user_mean_order_gap", "mean_basket_size",
]
CAT = ["aisle_id", "department_id"]
FEATURES = NUM + CAT
SEED = 42


def read_data(data_dir, max_users):
    names = ["orders.csv", "order_products__prior.csv", "products.csv"]
    for name in names:
        if not (data_dir / name).is_file():
            raise FileNotFoundError(f"Missing {data_dir / name}; extract CSV files first.")

    use_train = (data_dir / "order_products__train.csv").is_file()
    observed = ["prior", "train"] if use_train else ["prior"]
    orders = pd.read_csv(
        data_dir / "orders.csv",
        usecols=["order_id", "user_id", "eval_set", "order_number", "days_since_prior_order"],
        dtype={"order_id": "int32", "user_id": "int32", "order_number": "int16"},
    )
    orders = orders.loc[orders["eval_set"].isin(observed)].copy()
    counts = orders.groupby("user_id").size()
    eligible = counts[counts >= 10].index.to_numpy()
    if not len(eligible):
        raise ValueError("No users with at least 10 observed orders.")
    chosen = np.random.default_rng(SEED).choice(
        eligible, size=min(max_users, len(eligible)), replace=False
    )
    orders = orders[orders["user_id"].isin(chosen)].copy()
    orders = orders.sort_values(["user_id", "order_number"])
    gaps = orders["days_since_prior_order"]
    bad = gaps.isna() & orders["order_number"].ne(1)
    if bad.any():
        raise ValueError("Unexpected missing order interval outside first order.")
    orders["event_day"] = gaps.fillna(0).groupby(orders["user_id"]).cumsum()
    orders["user_mean_order_gap"] = (
        orders["event_day"] / (orders["order_number"] - 1).replace(0, np.nan)
    )
    orders["last_observed_order"] = orders.groupby("user_id")["order_number"].transform("max")
    # Load the large order-product CSV in chunks; keep only sampled order IDs.
    keep_ids = set(orders["order_id"])
    parts = []
    item_names = ["order_products__prior.csv"]
    if use_train:
        item_names.append("order_products__train.csv")
    for name in item_names:
        for chunk in pd.read_csv(
            data_dir / name, usecols=["order_id", "product_id"],
            dtype={"order_id": "int32", "product_id": "int32"}, chunksize=1_000_000
        ):
            sub = chunk[chunk["order_id"].isin(keep_ids)]
            if not sub.empty:
                parts.append(sub)
    if not parts:
        raise ValueError("No product records matched sampled orders.")
    items = pd.concat(parts, ignore_index=True).drop_duplicates()
    del parts
    basket_size = items.groupby("order_id").size()
    orders["basket_size"] = orders["order_id"].map(basket_size)
    if orders["basket_size"].isna().any():
        raise ValueError("Missing basket records for selected observed orders.")
    orders["mean_basket_size"] = (
        orders.groupby("user_id")["basket_size"].cumsum()
        / (orders.groupby("user_id").cumcount() + 1)
    )
    products = pd.read_csv(
        data_dir / "products.csv",
        usecols=["product_id", "aisle_id", "department_id"],
        dtype={"product_id": "int32", "aisle_id": "int16", "department_id": "int16"},
    )
    events = items.merge(
        orders[["order_id", "user_id", "order_number", "event_day",
                "user_mean_order_gap", "mean_basket_size", "last_observed_order"]],
        on="order_id", validate="many_to_one"
    ).merge(products, on="product_id", validate="many_to_one")
    print(f"Selected users: {len(chosen):,}; observed orders: {len(orders):,}; product events: {len(events):,}")
    return events, len(chosen), use_train


def make_examples(events):
    keys = ["user_id", "product_id"]
    events = events.sort_values(keys + ["order_number"]).reset_index(drop=True)
    g = events.groupby(keys, sort=False)
    events["purchase_count"] = g.cumcount() + 1
    events["last_gap"] = g["event_day"].diff()
    n = events["purchase_count"] - 1
    # Only gaps ending at or before the feature event are included.
    events["mean_gap"] = (events["event_day"] - g["event_day"].transform("first")) / n.replace(0, np.nan)
    gap_sq = events["last_gap"].fillna(0) ** 2
    sum_sq = gap_sq.groupby([events[k] for k in keys], sort=False).cumsum()
    variance = (sum_sq / n.replace(0, np.nan) - events["mean_gap"] ** 2).clip(lower=0)
    events["gap_std"] = np.sqrt(variance)

    # At purchase t, predict time until purchase t+1 of the SAME product.
    events["target_days"] = g["event_day"].shift(-1) - events["event_day"]
    events["target_order"] = g["order_number"].shift(-1)
    # At least two previous observed purchases incl. the current one are needed.
    # Last purchases have unknown next intervals; do not fill their labels with 0.
    rows = events.dropna(subset=FEATURES + ["target_days", "target_order"]).copy()
    rows = rows[rows["target_days"] >= 0].copy()
    # Split by the order in which the interval ENDS, never randomly.
    cutoff = rows["last_observed_order"]
    rows["split"] = np.where(
        rows["target_order"].eq(cutoff), "test",
        np.where(rows["target_order"].eq(cutoff - 1), "validation", "train")
    )
    return rows


def build_model(name, trees, jobs):
    preprocessing = ColumnTransformer(
        [
            ("numbers", "passthrough", NUM),
            ("categories", OneHotEncoder(handle_unknown="ignore"), CAT),
        ]
    )
    model = (
        LinearRegression() if name == "linear_regression" else
        RandomForestRegressor(
            n_estimators=trees, max_depth=14, min_samples_leaf=5,
            max_features=0.8, random_state=SEED, n_jobs=jobs
        )
    )
    return Pipeline([("prep", preprocessing), ("model", model)])


def predict(model, df):
    pred = df["mean_gap"].to_numpy() if model is None else model.predict(df[FEATURES])
    return np.maximum(0, pred)


def evaluate(model, df):
    pred = predict(model, df)
    actual = df["target_days"]
    return {
        "MAE_days": float(mean_absolute_error(actual, pred)),
        "RMSE_days": float(np.sqrt(mean_squared_error(actual, pred))),
        "n": len(df)
    }


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--data-dir", type=Path, default=ROOT / "data" / "raw")
    p.add_argument("--out-dir", type=Path, default=ROOT / "models")
    p.add_argument("--users", type=int, default=5000)
    p.add_argument("--trees", type=int, default=100)
    p.add_argument("--jobs", type=int, default=-1)
    args = p.parse_args()
    if args.users < 1 or args.trees < 1:
        p.error("--users and --trees must be positive")
    args.out_dir.mkdir(parents=True, exist_ok=True)
    events, selected_users, used_train = read_data(args.data_dir, args.users)
    rows = make_examples(events)
    train = rows[rows["split"].eq("train")]
    val = rows[rows["split"].eq("validation")]
    test = rows[rows["split"].eq("test")]
    if min(len(train), len(val), len(test)) == 0:
        raise ValueError("Empty split. Try more users or check dataset contents.")
    print(f"Train={len(train):,}  Validation={len(val):,}  Test={len(test):,}")
    print("Selecting model using validation MAE, not test MAE...")

    names = ["historical_mean", "linear_regression", "random_forest"]
    val_scores = {}
    for name in names:
        print("Validation:", name, flush=True)
        model = None if name == "historical_mean" else build_model(name, args.trees, args.jobs)
        if model is not None:
            model.fit(train[FEATURES], train["target_days"])
        val_scores[name] = evaluate(model, val)
    best_name = min(names, key=lambda name: val_scores[name]["MAE_days"])

    # Refit every learned model on train + validation. Report the untouched
    # test set once; the selected model was already decided by validation MAE.
    trainval = pd.concat([train, val], ignore_index=True)
    test_scores = {}
    for name in names:
        print("Final test:", name, flush=True)
        model = None if name == "historical_mean" else build_model(name, args.trees, args.jobs)
        if model is not None:
            model.fit(trainval[FEATURES], trainval["target_days"])
        test_scores[name] = evaluate(model, test)
        if name == best_name:
            joblib.dump(
                {"model_name": name, "model": model, "features": FEATURES,
                 "target": "days_until_next_purchase", "sklearn_version": sklearn.__version__},
                args.out_dir / "repurchase_model.joblib",
                compress=3,
            )

    report = {
        "selected_model": best_name,
        "selection_metric": "validation MAE (days)",
        "selected_users": selected_users,
        "included_order_products_train": used_train,
        "train_rows": len(train), "validation_rows": len(val), "test_rows": len(test),
        "validation": val_scores, "test": test_scores,
        "versions": {"pandas": pd.__version__, "numpy": np.__version__,
                     "scikit_learn": sklearn.__version__, "joblib": joblib.__version__}
    }
    (args.out_dir / "metrics.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(pd.DataFrame(test_scores).T.to_string())
    print(f"Selected model: {best_name}; files saved in {args.out_dir}")


if __name__ == "__main__":
    main()
