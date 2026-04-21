from fastapi import APIRouter, HTTPException, Request, Form
from fastapi.responses import Response
from pydantic import BaseModel
from twilio.rest import Client
from twilio.base.exceptions import TwilioRestException
from app.config import settings

router = APIRouter()

# SANDBOX_KEYWORD = "join protection-control"
# SANDBOX_PHONE = "+14155238886"
# Change this to your production URL when deployed
DASHBOARD_URL = "http://localhost:5173/dashboard"

class WhatsAppNotifyRequest(BaseModel):
    phone_number: str
    report_message: str

class WhatsAppVerifyRequest(BaseModel):
    phone_number: str

@router.post("/whatsapp/notify")
async def notify_whatsapp(payload: WhatsAppNotifyRequest):
    if not settings.TWILIO_ACCOUNT_SID or not settings.TWILIO_AUTH_TOKEN:
        print(f"\n[SIMULATED WHATSAPP] Not sending to {payload.phone_number} (missing keys).")
        print(payload.report_message)
        return {"status": "simulated"}

    try:
        client = Client(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN)
        to_number = payload.phone_number.strip()
        if not to_number.startswith("whatsapp:"):
            if not to_number.startswith("+"):
                to_number = f"+{to_number}"
            to_number = f"whatsapp:{to_number}"

        message = client.messages.create(
            from_=settings.TWILIO_WHATSAPP_NUMBER,
            body=payload.report_message,
            to=to_number
        )
        print(f"Successfully sent WhatsApp message to {to_number}. SID: {message.sid}")
        return {"status": "success", "message_sid": message.sid}
    except Exception as e:
        print(f"Twilio error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/whatsapp/verify")
async def verify_whatsapp_subscription(payload: WhatsAppVerifyRequest):
    """
    Verify if the user's phone number has opted into the Twilio WhatsApp Sandbox.
    """
    if not settings.TWILIO_ACCOUNT_SID or not settings.TWILIO_AUTH_TOKEN:
        return {"verified": True, "reason": "sandbox_disabled"}

    to_number = payload.phone_number.strip()
    if not to_number.startswith("+"):
        to_number = f"+{to_number}"
    to_number_wa = f"whatsapp:{to_number}"

    try:
        client = Client(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN)
        message = client.messages.create(
            from_=settings.TWILIO_WHATSAPP_NUMBER,
            body=f"✅ FishNet WhatsApp alerts are now ACTIVE!\n\nYou'll receive instant warnings whenever a high-risk threat (≥50 score) is detected on your account.\n\n🔗 Return to FishNet: {DASHBOARD_URL}",
            to=to_number_wa
        )
        print(f"[FishNet] Verification success for {to_number_wa}. SID: {message.sid}")
        return {"verified": True, "message_sid": message.sid}
    except TwilioRestException as e:
        if e.code == 63007:
            print(f"[FishNet] {to_number} has NOT joined sandbox yet (error 63007)")
            return {
                "verified": False,
                "reason": "not_subscribed",
                "sandbox_phone": settings.TWILIO_WHATSAPP_NUMBER.replace("whatsapp:", ""),
                "sandbox_keyword": f"join {settings.TWILIO_WHATSAPP_JOIN_PHRASE}"
            }
        print(f"[FishNet] Twilio verify error {e.code}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Twilio error {e.code}: {str(e)}")
    except Exception as e:
        print(f"[FishNet] Verify error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/whatsapp/sandbox-info")
async def get_sandbox_info():
    """Returns sandbox join details for the frontend to display."""
    phone = settings.TWILIO_WHATSAPP_NUMBER.replace("whatsapp:", "")
    phrase = settings.TWILIO_WHATSAPP_JOIN_PHRASE
    keyword = f"join {phrase}"
    return {
        "sandbox_phone": phone,
        "sandbox_keyword": keyword,
        "whatsapp_link": f"https://wa.me/{phone.replace('+','')}?text=join%20{phrase.replace(' ', '%20')}"
    }


@router.post("/whatsapp/webhook")
async def whatsapp_webhook(
    Body: str = Form(default=""),
    From: str = Form(default=""),
    To: str = Form(default=""),
):
    """
    Twilio webhook: called when a user sends a message to the sandbox.
    Replies with TwiML containing a welcome message + link back to FishNet dashboard.
    Configure this URL in Twilio Console > Messaging > Sandbox for WhatsApp > 'When a message comes in'
    """
    incoming_msg = Body.strip().lower()
    sender = From.strip()

    print(f"[FishNet Webhook] Incoming from {sender}: {Body!r}")

    # Respond with TwiML XML
    if "join" in incoming_msg:
        reply = (
            f"🎉 Welcome to FishNet Threat Intelligence!\n\n"
            f"✅ You've successfully subscribed to real-time WhatsApp security alerts.\n\n"
            f"You'll be notified instantly whenever a high-risk threat (≥50 score) is detected on your account.\n\n"
            f"👉 Return to FishNet Dashboard:\n{DASHBOARD_URL}"
        )
    else:
        reply = (
            f"👋 Hi! This is the FishNet threat alerts bot.\n\n"
            f"To activate alerts, send: *join {settings.TWILIO_WHATSAPP_JOIN_PHRASE}*\n\n"
            f"Then return to your dashboard: {DASHBOARD_URL}"
        )

    twiml = f"""<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Message>{reply}</Message>
</Response>"""

    return Response(content=twiml, media_type="application/xml")


