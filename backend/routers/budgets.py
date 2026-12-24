from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends

from database import purchases_collection
from services.auth_service import get_current_user
from routers.products import check_household

router = APIRouter(
    prefix="/budgets",
    tags=["Budgets"]
)


@router.get("")
def get_budget(
    household_id: str,
    user: dict = Depends(get_current_user)
):
    household = check_household(household_id, user)

    local_tz = ZoneInfo("Asia/Ulaanbaatar")
    now = datetime.now(local_tz)

    month_start = datetime(
        now.year,
        now.month,
        1,
        tzinfo=local_tz
    )

    if now.month == 12:
        month_end = datetime(
            now.year + 1, 1, 1, tzinfo=local_tz
        )
    else:
        month_end = datetime(
            now.year, now.month + 1, 1, tzinfo=local_tz
        )

    purchases = list(
        purchases_collection.find({
            "household_id": household_id,
            "created_at": {
                "$gte": month_start.astimezone(timezone.utc),
                "$lt": month_end.astimezone(timezone.utc)
            }
        })
    )

    monthly_budget = household["monthly_budget"]

    total_spent = sum(
        purchase["total_price"]
        for purchase in purchases
    )

    remaining = monthly_budget - total_spent

    used_percentage = (
        total_spent / monthly_budget * 100
        if monthly_budget > 0 else None
    )

    return {
        "household_id": household_id,
        "month": now.strftime("%Y-%m"),
        "monthly_budget": monthly_budget,
        "total_spent": total_spent,
        "remaining_budget": remaining,
        "used_percentage": (
            round(used_percentage, 2)
            if used_percentage is not None else None
        ),
        "purchase_count": len(purchases),
        "status": (
            "over_budget" if remaining < 0
            else "normal"
        )
    }
