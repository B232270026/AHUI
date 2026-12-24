from datetime import datetime, timezone
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException

from database import purchases_collection, products_collection
from models.schemas import PurchaseCreate
from services.auth_service import get_current_user
from routers.products import check_household

router = APIRouter(
    prefix="/purchases",
    tags=["Purchases"]
)


@router.post("", status_code=201)
def create_purchase(
    purchase: PurchaseCreate,
    user: dict = Depends(get_current_user)
):
    check_household(purchase.household_id, user)

    if not ObjectId.is_valid(purchase.product_id):
        raise HTTPException(400, "Invalid product ID")

    product = products_collection.find_one({
        "_id": ObjectId(purchase.product_id),
        "household_id": purchase.household_id
    })

    if not product:
        raise HTTPException(404, "Product not found")

    new_purchase = purchase.model_dump()

    new_purchase["product_name"] = product["name"]
    new_purchase["user_id"] = str(user["_id"])
    new_purchase["created_at"] = datetime.now(timezone.utc)

    with purchases_collection.database.client.start_session() as session:
        with session.start_transaction():

            result = purchases_collection.insert_one(
                new_purchase,
                session=session
            )

            updated = products_collection.update_one(
                {
                    "_id": ObjectId(purchase.product_id),
                    "household_id": purchase.household_id
                },
                {
                    "$inc": {
                        "quantity": purchase.quantity
                    },
                    "$set": {
                        "updated_at": datetime.now(timezone.utc)
                    }
                },
                session=session
            )

            if updated.matched_count == 0:
                raise HTTPException(404, "Product not found")

    new_purchase["_id"] = str(result.inserted_id)

    return new_purchase


@router.get("")
def get_purchases(
    household_id: str,
    user: dict = Depends(get_current_user)
):
    check_household(household_id, user)

    purchases = list(
        purchases_collection.find({
            "household_id": household_id
        }).sort("created_at", -1)
    )

    for purchase in purchases:
        purchase["_id"] = str(purchase["_id"])

    return purchases
