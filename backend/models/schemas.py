from pydantic import BaseModel, Field, EmailStr
from typing import Optional, Literal


class UserCreate(BaseModel):
    name: str
    email: EmailStr
    password: str = Field(min_length=8)


class HouseholdCreate(BaseModel):
    name: str
    member_count: int = Field(gt=0)
    monthly_budget: float = Field(ge=0)


class ProductCreate(BaseModel):
    household_id: str
    name: str
    category: str
    quantity: float = Field(ge=0)
    unit: str
    full_quantity: float = Field(gt=0)
    min_quantity: float = Field(ge=0)
    price: float = Field(default=0, ge=0)
    purchase_priority: Literal["essential", "regular", "optional"] = "regular"


class ProductUpdate(BaseModel):
    quantity: float = Field(ge=0)
    purchase_priority: Optional[Literal["essential", "regular", "optional"]] = None


class PurchaseCreate(BaseModel):
    household_id: str
    product_id: str
    quantity: float = Field(gt=0)
    total_price: float = Field(ge=0)


class BudgetCreate(BaseModel):
    household_id: str
    month: str
    amount: float = Field(ge=0)


class ShoppingItemCreate(BaseModel):
    household_id: str
    product_name: str
    quantity: float = Field(gt=0)
    estimated_price: float = Field(ge=0)
    priority: Literal["low", "medium", "high"] = "medium"
    purchased: bool = False

class UserLogin(BaseModel):
    email: EmailStr
    password: str
    
from datetime import date

class ReceiptConfirmItem(BaseModel):
    name: str = Field(min_length=1)
    category: str
    quantity: float = Field(gt=0)
    unit: Literal["g", "ml", "pcs"]
    full_quantity: float = Field(gt=0)
    total_price: float = Field(ge=0)

class ReceiptConfirm(BaseModel):
    purchase_date: date
    items: list[ReceiptConfirmItem] = Field(min_length=1)
    total_amount: float = Field(ge=0)
