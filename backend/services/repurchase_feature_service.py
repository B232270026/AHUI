
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
from statistics import mean, median, pstdev
from collections import defaultdict
from math import isfinite, ceil
import logging

from database import purchases_collection

from services.repurchase_service import (
    predict_complete_journey
)


logger = logging.getLogger(__name__)

LOCAL_TZ = ZoneInfo("Asia/Ulaanbaatar")


def local_purchase_date(value):

    if not isinstance(value, datetime):
        return None

    if value.tzinfo is None:
        value = value.replace(
            tzinfo=timezone.utc
        )

    return value.astimezone(LOCAL_TZ).date()


def calculate_gaps(days):

    days = sorted(set(days))

    return [
        (days[i] - days[i - 1]).days
        for i in range(1, len(days))
    ]


def predict_product_repurchase(product, purchases):

    product_id = str(product["_id"])

    today = datetime.now(LOCAL_TZ).date()

    valid_rows = []

    # Clean purchase records
    for row in purchases:

        purchase_day = local_purchase_date(
            row.get("created_at")
        )

        if purchase_day is None:
            continue

        if purchase_day > today:
            continue

        try:
            quantity = float(
                row.get("quantity", 0)
            )
        except (TypeError, ValueError):
            continue

        if not isfinite(quantity) or quantity <= 0:
            continue

        if not row.get("product_id"):
            continue

        valid_rows.append(
            (purchase_day, row)
        )

    # Unique purchase days of target product
    product_days = sorted({
        day
        for day, row in valid_rows
        if str(row["product_id"]) == product_id
    })

    result = {
        "product_id": product_id,
        "product_name": product["name"],
        "purchase_count": len(product_days),
        "prediction_status": "insufficient_history",
        "prediction_method": None,
        "predicted_gap_days": None,
        "last_purchase_date": None,
        "estimated_next_purchase_date": None,
        "days_until_repurchase": None,
        "due_soon": False,
        "is_actual_consumption": False,
    }

    if product_days:
        result["last_purchase_date"] = (
            product_days[-1].isoformat()
        )

    # Need at least two distinct purchase days
    if len(product_days) < 2:
        result["reason"] = (
            "At least two distinct purchase days required"
        )
        return result

    last_day = product_days[-1]

    gaps = calculate_gaps(product_days)

    # Only use information available at
    # the latest purchase day of the target product
    historical_rows = [
        (day, row)
        for day, row in valid_rows
        if day <= last_day
    ]

    household_days = sorted({
        day
        for day, _ in historical_rows
    })

    household_gaps = calculate_gaps(
        household_days
    )

    # A confirmed receipt represents one basket.
    # Do not invent basket IDs for manual purchases.
    baskets = defaultdict(set)

    for day, row in historical_rows:

        receipt_id = row.get("receipt_id")

        if receipt_id:
            baskets[(day, str(receipt_id))].add(
                str(row["product_id"])
            )

    basket_sizes = [
        len(product_ids)
        for product_ids in baskets.values()
        if product_ids
    ]

    # Historical median fallback
    # when model inputs are incomplete
    predicted_days = float(median(gaps))

    method = "historical_median"

    reason = "insufficient_basket_history"

    if household_gaps and len(basket_sizes) >= 2:

        features = {
            "mean_gap": float(mean(gaps)),

            "median_gap": float(
                median(gaps)
            ),

            "last_gap": float(gaps[-1]),

            "gap_std": float(pstdev(gaps)),

            "purchase_count": len(product_days),

            "household_mean_shopping_gap": float(
                mean(household_gaps)
            ),

            "mean_basket_size": float(
                mean(basket_sizes)
            ),

            # Use verified taxonomy mapping if available.
            # UNKNOWN is safe for the current encoder.
            "department": (
                product.get(
                    "complete_journey_department"
                ) or "UNKNOWN"
            ),

            "commodity_desc": (
                product.get(
                    "complete_journey_commodity"
                ) or "UNKNOWN"
            )
        }

        try:
            prediction = predict_complete_journey(
                features
            )

            model_days = float(
                prediction["predicted_days"]
            )

            if not isfinite(model_days) or model_days <= 0:
                raise ValueError(
                    "Invalid model prediction"
                )

            predicted_days = model_days

            method = "complete_journey_v3_full"

            reason = None

        except Exception:
            # Keep the application working if
            # the new model is temporarily unavailable
            logger.exception(
                "Complete Journey prediction failed"
            )

            reason = "model_unavailable"

    elapsed_days = (today - last_day).days

    remaining_days = max(
        0.0,
        predicted_days - elapsed_days
    )

    estimated_date = (
        last_day
        + timedelta(days=ceil(predicted_days))
    )

    result.update({
        "prediction_status": "estimated",
        "prediction_method": method,
        "predicted_gap_days": round(
            predicted_days, 1
        ),
        "estimated_next_purchase_date": (
            estimated_date.isoformat()
        ),
        "days_until_repurchase": round(
            remaining_days, 1
        ),
        "due_soon": remaining_days <= 3,
        "basket_count": len(basket_sizes),
        "basket_basis": "confirmed_receipts_only",
        "reason": reason,
    })

    return result


def build_household_repurchase_predictions(
    household_id,
    products
):

    purchases = list(
        purchases_collection.find(
            {
                "household_id": household_id
            },
            {
                "product_id": 1,
                "quantity": 1,
                "receipt_id": 1,
                "created_at": 1
            }
        )
    )

    predictions = [
        predict_product_repurchase(
            product,
            purchases
        )
        for product in products
    ]

    return {
        "household_id": household_id,
        "total": len(predictions),

        "estimated_count": sum(
            item["prediction_status"] == "estimated"
            for item in predictions
        ),

        "due_soon_count": sum(
            item["due_soon"]
            for item in predictions
        ),

        "predictions": predictions
    }
