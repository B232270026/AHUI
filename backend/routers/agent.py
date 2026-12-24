from fastapi import APIRouter, Depends, HTTPException
from bson import ObjectId

from services.auth_service import get_current_user
from services.agent_service import generate_advice
from database import purchases_collection, receipts_collection

from routers.products import (
    check_household,
    get_products
)

from routers.budgets import get_budget
from routers.reminders import build_reminders
from routers.shopping_list import build_shopping_list

router = APIRouter(
    prefix="/agent",
    tags=["AI Agent"]
)


def build_receipt_price_comparisons(household_id, products):
    """Compare the latest observed unit price per store from confirmed receipts."""
    purchases = list(purchases_collection.find({
        "household_id": household_id,
        "receipt_id": {"$exists": True}
    }).sort("created_at", -1))

    receipt_ids = [
        ObjectId(item["receipt_id"])
        for item in purchases
        if ObjectId.is_valid(item.get("receipt_id"))
    ]
    if not receipt_ids:
        return []

    receipts = receipts_collection.find({
        "_id": {"$in": receipt_ids},
        "household_id": household_id
    })
    stores_by_receipt = {}
    for receipt in receipts:
        extracted = receipt.get("extracted_data") or {}
        store_name = extracted.get("store_name")
        if isinstance(store_name, str) and store_name.strip():
            stores_by_receipt[str(receipt["_id"])] = store_name.strip()

    product_details = {str(product["_id"]): product for product in products}
    latest_by_product = {}
    for purchase in purchases:
        store_name = stores_by_receipt.get(str(purchase.get("receipt_id")))
        quantity = purchase.get("quantity")
        total_price = purchase.get("total_price")
        product_id = purchase.get("product_id")
        if (not store_name or not product_id or
                not isinstance(quantity, (int, float)) or quantity <= 0 or
                not isinstance(total_price, (int, float)) or total_price <= 0):
            continue

        product_prices = latest_by_product.setdefault(product_id, {})
        store_key = store_name.casefold()
        if store_key in product_prices:
            continue

        purchased_at = purchase.get("created_at")
        product_prices[store_key] = {
            "product_id": product_id,
            "store_name": store_name,
            "unit_price": round(total_price / quantity, 2),
            "last_seen": purchased_at.isoformat() if hasattr(purchased_at, "isoformat") else None,
            "product_name": product_details.get(product_id, {}).get(
                "name", purchase.get("product_name", "Бүтээгдэхүүн")
            ),
            "unit": product_details.get(product_id, {}).get("unit")
        }

    comparisons = []
    for product_prices in latest_by_product.values():
        stores = list(product_prices.values())
        if len(stores) < 2:
            continue
        stores.sort(key=lambda entry: entry["unit_price"])
        cheapest = stores[0]
        highest = stores[-1]
        if cheapest["unit_price"] >= highest["unit_price"]:
            continue
        full_quantity = product_details.get(cheapest["product_id"], {}).get(
            "full_quantity"
        )
        difference_per_unit = round(
            highest["unit_price"] - cheapest["unit_price"], 2
        )
        comparisons.append({
            "product_name": cheapest["product_name"],
            "unit": cheapest["unit"],
            "full_quantity": full_quantity,
            "stores": [
                {
                    "store_name": item["store_name"],
                    "unit_price": item["unit_price"],
                    "last_seen": item["last_seen"]
                }
                for item in stores
            ],
            "cheapest_store": cheapest["store_name"],
            "lowest_recorded_unit_price": cheapest["unit_price"],
            "highest_recorded_unit_price": highest["unit_price"],
            "difference_per_unit": difference_per_unit,
            "difference_per_package": round(
                difference_per_unit * full_quantity, 2
            ) if isinstance(full_quantity, (int, float)) else None
        })

    return comparisons[:30]


@router.post("/analyze")
def analyze_household(
    household_id: str,
    user: dict = Depends(get_current_user)
):

    household = check_household(
        household_id,
        user
    )

    products = get_products(
        household_id,
        user
    )

    budget = get_budget(
        household_id,
        user
    )

    # Reuse the same authenticated product snapshot and its predictions.
    reminders = build_reminders(products)
    shopping = build_shopping_list(products, budget, reminders)

    context = {

        "household": {
            "member_count": household["member_count"]
        },

        "products": [
            {
                "name": product["name"],
                "category": product["category"],
                "quantity": product["quantity"],
                "unit": product["unit"],
                "remaining_percentage": product[
                    "remaining_percentage"
                ],
                "status": product["status"],
                "purchase_priority": product.get("purchase_priority", "regular"),
                "consumption_prediction": product.get(
                    "consumption_prediction"
                )
            }
            for product in products
        ],

        "budget": {
            "monthly_budget": budget["monthly_budget"],
            "total_spent": budget["total_spent"],
            "remaining_budget": budget["remaining_budget"]
        },

        "reminders": reminders["reminders"],

        "shopping_list": shopping["items"],

        "estimated_shopping_total": shopping[
            "estimated_total"
        ],

        "within_budget": (
            shopping["within_budget"]
            if shopping["budget_estimate_complete"]
            else False if not shopping["within_budget"] else None
        ),
        "budget_estimate_complete": shopping["budget_estimate_complete"],
        "unknown_price_items": shopping["unknown_price_items"],
        "prediction_source": "household_consumption_history",
        "inventory_quantity_meaning": "last_recorded_stock_not_live",
        "receipt_price_comparisons": build_receipt_price_comparisons(
            household_id, products
        )
    }

    try:

        advice = generate_advice(context)

        if not advice:
            raise ValueError("Empty AI response")

    except Exception as error:

        print(type(error).__name__)

        raise HTTPException(
            status_code=502,
            detail="AI advice generation failed"
        )

    return {
        "household_id": household_id,
        "advice": advice,
        "budget": budget,
        "reminders": reminders,
        "shopping_list": shopping
    }
