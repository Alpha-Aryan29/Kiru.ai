import razorpay
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from app.config import settings
from app.storage.user_store import (
    get_or_create_user,
    get_scan_status,
    add_paid_scans,
    can_scan,
    PAID_TIER_SCANS,
)

router = APIRouter()

# Initialize Razorpay client
razorpay_client = razorpay.Client(
    auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET)
)

# Plan: ₹99 for 200 scans
PLAN_AMOUNT_INR = 99
PLAN_AMOUNT_PAISE = PLAN_AMOUNT_INR * 100  # Razorpay uses paise


class CreateOrderRequest(BaseModel):
    firebase_uid: str


class VerifyPaymentRequest(BaseModel):
    firebase_uid: str
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


class ScanStatusResponse(BaseModel):
    firebase_uid: str
    tier: str
    scans_used: int
    scans_limit: int
    scans_remaining: int
    total_purchased: int


@router.post(
    "/payment/create-order",
    summary="Create Razorpay order for subscription",
)
async def create_order(request: CreateOrderRequest):
    """Create a Razorpay payment order. Returns order_id for frontend checkout."""
    if not settings.RAZORPAY_KEY_ID or not settings.RAZORPAY_KEY_SECRET:
        raise HTTPException(
            status_code=500,
            detail="Razorpay credentials not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend/.env",
        )

    user = get_or_create_user(request.firebase_uid)

    try:
        order_data = {
            "amount": PLAN_AMOUNT_PAISE,
            "currency": "INR",
            "receipt": f"fishnet_{request.firebase_uid[:12]}",
            "payment_capture": 1,  # Auto-capture
            "notes": {
                "firebase_uid": request.firebase_uid,
                "scans_to_add": str(PAID_TIER_SCANS),
                "plan": "200_scans",
            },
        }
        order = razorpay_client.order.create(data=order_data)
        return {
            "order_id": order["id"],
            "amount": PLAN_AMOUNT_INR,
            "currency": "INR",
            "key_id": settings.RAZORPAY_KEY_ID,
            "scans_to_add": PAID_TIER_SCANS,
        }
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Failed to create payment order: {str(e)}"
        )


@router.post(
    "/payment/verify",
    summary="Verify Razorpay payment and add scans",
)
async def verify_payment(request: VerifyPaymentRequest):
    """Verify payment signature and add scans to user account."""
    try:
        # Verify payment signature
        razorpay_client.utility.verify_payment_signature(
            {
                "razorpay_order_id": request.razorpay_order_id,
                "razorpay_payment_id": request.razorpay_payment_id,
                "razorpay_signature": request.razorpay_signature,
            }
        )

        # Add paid scans to user account
        user = add_paid_scans(
            firebase_uid=request.firebase_uid,
            payment_id=request.razorpay_payment_id,
            scans_added=PAID_TIER_SCANS,
        )

        return {
            "success": True,
            "message": f"Successfully added {PAID_TIER_SCANS} scans to your account!",
            "scan_status": get_scan_status(request.firebase_uid),
        }
    except razorpay.errors.SignatureVerificationError:
        raise HTTPException(
            status_code=400, detail="Payment verification failed. Invalid signature."
        )
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Payment verification failed: {str(e)}"
        )


@router.get(
    "/payment/scan-status/{firebase_uid}",
    response_model=ScanStatusResponse,
    summary="Get user scan usage status",
)
async def get_user_scan_status(firebase_uid: str):
    """Get current scan usage and limits for a user."""
    return get_scan_status(firebase_uid)


@router.get(
    "/payment/can-scan/{firebase_uid}",
    summary="Check if user can perform a scan",
)
async def check_can_scan(firebase_uid: str):
    """Check if user has remaining scans available."""
    allowed = can_scan(firebase_uid)
    status = get_scan_status(firebase_uid)
    return {
        "can_scan": allowed,
        "scan_status": status,
    }
