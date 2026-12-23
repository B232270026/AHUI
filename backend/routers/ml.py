from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query
)

from pydantic import BaseModel, Field

from services.auth_service import get_current_user

from services.ml_service import predict_reorder

from services.product_mapping_service import (
    search_products,
    get_catalog_product
)

router = APIRouter(
    prefix="/ml",
    tags=["Machine Learning"]
)


class PredictionRequest(BaseModel):

    department: str
    order_number: int = Field(gt=0)
    product_id: int = Field(gt=0)


class AnalysisRequest(BaseModel):

    product_id: int = Field(gt=0)
    order_number: int = Field(ge=3, le=100)


@router.post("/predict")
def predict(
    request: PredictionRequest,
    user: dict = Depends(get_current_user)
):

    return predict_reorder(
        request.department,
        request.order_number,
        request.product_id
    )


@router.get("/catalog")
def catalog(
    q: str = "",
    limit: int = Query(default=30, ge=1, le=100),
    user: dict = Depends(get_current_user)
):

    return search_products(q, limit)


@router.post("/analyze")
def analyze(
    request: AnalysisRequest,
    user: dict = Depends(get_current_user)
):

    product = get_catalog_product(
        request.product_id
    )

    if product is None:

        raise HTTPException(
            status_code=404,
            detail="Product not found in dataset"
        )

    result = predict_reorder(
        department=product["department"],
        order_number=request.order_number,
        product_id=request.product_id
    )

    return {
        "product": product,
        "order_number": request.order_number,
        "result": result,
        "dataset": "Instacart",
        "analysis_type": "reorder_classification"
    }


@router.get("/metrics")
def metrics(
    user: dict = Depends(get_current_user)
):

    return {
        "model": "Logistic Regression",
        "dataset_rows": 124056,
        "test_samples": 25054,
        "accuracy": 0.6533,
        "precision": 0.6726,
        "recall": 0.8044,
        "f1_score": 0.7326,
        "roc_auc": 0.7018,
        "baseline_accuracy": 0.6056,
        "features": [
            "department",
            "order_number",
            "product_id"
        ]
    }
    
    
from pathlib import Path
from functools import lru_cache
import json
import joblib
import pandas as pd


CP2_PATH = (
    Path(__file__).resolve().parents[2]
    / "ml"
    / "cp2_instacart"
)


@lru_cache(maxsize=1)
def load_repurchase_model():
    return joblib.load(
        CP2_PATH / "random_forest.pkl"
    )


class RepurchaseRequest(BaseModel):
    prior_mean: float = Field(ge=0)
    prior_last: float = Field(ge=0)
    prior_std: float = Field(ge=0)
    prior_gap_count: int = Field(ge=1)
    shopping_mean: float = Field(ge=0)
    basket_mean: float = Field(gt=0)
    order_number: int = Field(ge=2)
    aisle_id: int = Field(gt=0)
    department_id: int = Field(gt=0)


@router.post("/repurchase")
def predict_repurchase(
    request: RepurchaseRequest,
    user: dict = Depends(get_current_user)
):
    model = load_repurchase_model()

    df = pd.DataFrame([
        request.model_dump()
    ])

    df = df[list(model.feature_names_in_)]

    days = max(
        0.0,
        float(model.predict(df)[0])
    )

    return {
        "model": "Random Forest",
        "dataset": "Instacart",
        "prediction_type": "repurchase_interval",
        "predicted_days": round(days, 1),
        "meaning": "Давтан худалдан авалт хүртэлх таамагласан хугацаа"
    }


@router.get("/repurchase/metrics")
def repurchase_metrics(
    user: dict = Depends(get_current_user)
):
    with open(
        CP2_PATH / "metrics.json",
        encoding="utf-8"
    ) as file:
        return json.load(file)
    

# =========================================
# Complete Journey V3 Full
# =========================================

import logging

from services.repurchase_service import (
    predict_complete_journey,
    get_complete_journey_metrics
)

logger = logging.getLogger(__name__)


class CompleteJourneyRequest(BaseModel):

    mean_gap: float = Field(
        ge=1, allow_inf_nan=False
    )

    median_gap: float = Field(
        ge=1, allow_inf_nan=False
    )

    last_gap: float = Field(
        ge=1, allow_inf_nan=False
    )

    gap_std: float = Field(
        ge=0, allow_inf_nan=False
    )

    purchase_count: int = Field(ge=2)

    household_mean_shopping_gap: float = Field(
        gt=0, allow_inf_nan=False
    )

    mean_basket_size: float = Field(
        gt=0, allow_inf_nan=False
    )

    department: str = Field(min_length=1)

    commodity_desc: str = Field(min_length=1)


@router.post("/complete-journey/repurchase")
def complete_journey_repurchase(
    request: CompleteJourneyRequest,
    user: dict = Depends(get_current_user)
):
    try:
        return predict_complete_journey(
            request.model_dump()
        )

    except Exception:
        logger.exception(
            "Complete Journey prediction failed"
        )

        raise HTTPException(
            status_code=503,
            detail="Complete Journey model unavailable"
        )


@router.get("/complete-journey/metrics")
def complete_journey_metrics(
    user: dict = Depends(get_current_user)
):
    try:
        return get_complete_journey_metrics()

    except Exception:
        logger.exception(
            "Complete Journey metrics unavailable"
        )

        raise HTTPException(
            status_code=503,
            detail="Model metrics unavailable"
        )



# =========================================
# Automatic household repurchase prediction
# =========================================

from database import products_collection

from routers.products import check_household

from services.repurchase_feature_service import (
    build_household_repurchase_predictions
)


@router.get("/complete-journey/household")
def predict_household_repurchase(
    household_id: str,
    user: dict = Depends(get_current_user)
):

    check_household(
        household_id,
        user
    )

    products = list(
        products_collection.find({
            "household_id": household_id
        })
    )

    return build_household_repurchase_predictions(
        household_id,
        products
    )

