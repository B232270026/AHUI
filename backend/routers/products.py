from bson import ObjectId
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException

from database import (
    products_collection,
    households_collection
)

from models.schemas import ProductCreate, ProductUpdate
from services.auth_service import get_current_user

from database import consumption_history_collection
from services.consumption_service import calculate_consumption

router = APIRouter(
    prefix="/products",
    tags=["Products"]
)


def check_household(household_id, user):

    if not ObjectId.is_valid(household_id):
        raise HTTPException(400, "Invalid household ID")

    household = households_collection.find_one({
        "_id": ObjectId(household_id),
        "members": str(user["_id"])
    })

    if not household:
        raise HTTPException(403, "Access denied")

    return household


def product_response(product):

    product["_id"] = str(product["_id"])
    product.setdefault("purchase_priority", "regular")

    percentage = (
        product["quantity"] /
        product["full_quantity"]
    ) * 100

    product["remaining_percentage"] = round(
        min(100, percentage), 2
    )

    product["status"] = (
        "empty"
        if product["quantity"] == 0
        else "low"
        if product["quantity"] <= product["min_quantity"]
        else "normal"
    )

    product["consumption_prediction"] = (
        calculate_consumption(product)
    )

    return product


@router.post("", status_code=201)
def create_product(
    product: ProductCreate,
    user: dict = Depends(get_current_user)
):
    check_household(product.household_id, user)

    if product.min_quantity > product.full_quantity:
        raise HTTPException(
            400,
            "Minimum quantity exceeds full quantity"
        )

    new_product = product.model_dump()

    new_product["created_at"] = datetime.now(timezone.utc)
    new_product["updated_at"] = datetime.now(timezone.utc)

    result = products_collection.insert_one(new_product)

    new_product["_id"] = result.inserted_id

    return product_response(new_product)


@router.get("")
def get_products(
    household_id: str,
    user: dict = Depends(get_current_user)
):
    check_household(household_id, user)

    products = list(
        products_collection.find({
            "household_id": household_id
        })
    )

    return [
        product_response(product)
        for product in products
    ]


@router.patch("/{product_id}")
def update_product(
    product_id: str,
    update: ProductUpdate,
    user: dict = Depends(get_current_user)
):

    if not ObjectId.is_valid(product_id):
        raise HTTPException(
            400, "Invalid product ID"
        )

    product = products_collection.find_one({
        "_id": ObjectId(product_id)
    })

    if not product:
        raise HTTPException(
            404, "Product not found"
        )

    check_household(
        product["household_id"],
        user
    )

    previous_quantity = product["quantity"]
    current_quantity = update.quantity
    now = datetime.now(timezone.utc)
    update_fields = {"quantity": current_quantity, "updated_at": now}
    if update.purchase_priority is not None:
        update_fields["purchase_priority"] = update.purchase_priority

    consumed_quantity = (
        previous_quantity - current_quantity
    )

    client = products_collection.database.client

    with client.start_session() as session:

        with session.start_transaction():

            result = products_collection.update_one(
                {
                    "_id": ObjectId(product_id),
                    "quantity": previous_quantity
                },
                {
                    "$set": update_fields
                },
                session=session
            )

            if result.matched_count == 0:
                raise HTTPException(
                    409,
                    "Product quantity changed. Please refresh."
                )

            if consumed_quantity > 0:

                consumption_history_collection.insert_one(
                    {
                        "household_id": product["household_id"],
                        "product_id": product_id,
                        "product_name": product["name"],
                        "user_id": str(user["_id"]),
                        "previous_quantity": previous_quantity,
                        "current_quantity": current_quantity,
                        "consumed_quantity": consumed_quantity,
                        "unit": product["unit"],
                        "created_at": now
                    },
                    session=session
                )

    updated_product = products_collection.find_one({
        "_id": ObjectId(product_id)
    })

    return product_response(updated_product)


@router.delete("/{product_id}")
def delete_product(
    product_id: str,
    user: dict = Depends(get_current_user)
):
    if not ObjectId.is_valid(product_id):
        raise HTTPException(400, "Invalid product ID")

    product = products_collection.find_one({
        "_id": ObjectId(product_id)
    })

    if not product:
        raise HTTPException(404, "Product not found")

    check_household(product["household_id"], user)

    products_collection.delete_one({
        "_id": ObjectId(product_id)
    })

    return {
        "message": "Product deleted successfully"
    }
