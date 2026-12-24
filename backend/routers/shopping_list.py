import math

from fastapi import APIRouter, Depends

from database import products_collection
from services.auth_service import get_current_user
from routers.products import check_household
from routers.reminders import build_reminders, reminder_sort_key, LOW_DAYS
from routers.budgets import get_budget

router = APIRouter(prefix="/shopping-list", tags=["Shopping List"])


def build_shopping_list(products, budget, reminders):
    """Build estimates without modifying stock or committing any purchase."""
    by_id = {
        str(item["product_id"]): item
        for item in reminders["reminders"]
    }
    items = []

    for product in products:
        reminder = by_id.get(str(product["_id"]))
        if not reminder:
            continue

        full_quantity = product["full_quantity"]
        current_quantity = product["quantity"]
        if not math.isfinite(full_quantity) or full_quantity <= 0:
            continue

        daily = reminder["average_daily_consumption"]
        rate_known = (
            isinstance(daily, (int, float)) and
            math.isfinite(daily) and daily > 0
        )
        days = reminder["estimated_days_remaining"]
        target_quantity = max(full_quantity, daily * LOW_DAYS) if rate_known else full_quantity

        # Recorded quantity is the most recent actual reading, not live stock.
        # A due forecast can refer to a recorded large quantity from days ago.
        # For shopping estimates only, use projected stock when the reminder
        # is forecast-driven. Never write the estimate back to inventory.
        estimated_current_quantity = None
        quantity_basis = "recorded"
        basis_quantity = current_quantity
        if reminder["status"] in {"urgent", "predicted_low"} and rate_known and days is not None:
            estimated_current_quantity = min(
                current_quantity, max(0, days * daily)
            )
            basis_quantity = estimated_current_quantity
            quantity_basis = "forecast"

        needed_quantity = max(0, target_quantity - basis_quantity)
        if needed_quantity <= 0:
            continue

        package_count = math.ceil(needed_quantity / full_quantity)
        purchase_quantity = package_count * full_quantity
        unit_price = product.get("price", 0)
        price_known = (
            isinstance(unit_price, (int, float)) and
            math.isfinite(unit_price) and unit_price > 0
        )
        estimated_price = round(package_count * unit_price, 2) if price_known else 0

        items.append({
            "product_id": str(product["_id"]),
            "name": product["name"],
            "category": product["category"],
            "current_quantity": current_quantity,
            "estimated_current_quantity": (
                round(estimated_current_quantity, 2) if estimated_current_quantity is not None else None
            ),
            "quantity_basis": quantity_basis,
            "needed_quantity": round(needed_quantity, 2),
            "purchase_quantity": purchase_quantity,
            "package_count": package_count,
            "unit": product["unit"],
            "estimated_price": estimated_price,
            "price_known": price_known,
            "priority": reminder["priority"],
            "purchase_priority": reminder.get("purchase_priority", "regular"),
            "status": reminder["status"],
            "message": reminder["message"],
            "estimated_days_remaining": days,
            "prediction_method": reminder["prediction_method"],
        })

    items.sort(key=reminder_sort_key)
    estimated_total = round(sum(item["estimated_price"] for item in items), 2)
    remaining_budget = budget["remaining_budget"]
    unknown_price_items = sum(not item["price_known"] for item in items)

    return {
        "items": items,
        "total_items": len(items),
        "estimated_total": estimated_total,
        "remaining_budget": remaining_budget,
        # Compatibility with the existing client: this compares only the
        # known subtotal. budget_estimate_complete tells whether it is complete.
        "within_budget": estimated_total <= remaining_budget,
        "budget_estimate_complete": unknown_price_items == 0,
        "unknown_price_items": unknown_price_items,
    }


@router.get("")
def get_shopping_list(household_id: str, user: dict = Depends(get_current_user)):
    check_household(household_id, user)
    products = list(products_collection.find({"household_id": household_id}))
    reminders = build_reminders(products)
    budget = get_budget(household_id, user)
    return build_shopping_list(products, budget, reminders)
