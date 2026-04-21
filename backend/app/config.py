from pydantic_settings import BaseSettings
from typing import List

import os
from dotenv import load_dotenv
load_dotenv(override=True)


class Settings(BaseSettings):
    GROQ_API_KEY: str = ""
    NVIDIA_API_KEY: str = ""
    NIM_API_KEY: str = ""
    HF_API_KEY: str = ""
    LLM_PROVIDER: str = "groq"
    EXTENSION_API_KEY: str = ""

    TWILIO_ACCOUNT_SID: str = "REDACTED"
    TWILIO_AUTH_TOKEN: str = "REDACTED"
    TWILIO_WHATSAPP_NUMBER: str = "whatsapp:+14155238886"
    TWILIO_WHATSAPP_JOIN_PHRASE: str = "protection-control"

    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:5173",
        "http://localhost:8000",
        "chrome-extension://eiiogncpmkfbjmbofdjdndfalalbfnal",
        "*",
    ]

    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""

    INCIDENTS_FILE: str = "data/incidents.json"

    RAZORPAY_KEY_ID: str = ""
    RAZORPAY_KEY_SECRET: str = ""
    EXTENSION_API_KEY: str = ""

    FIREBASE_PROJECT_ID: str = "sentinalai-48135"
    FIREBASE_API_KEY: str = "REDACTED"

    LINK_EXPAND_ENABLED: bool = True
    LINK_EXPAND_TIMEOUT: float = 5.0
    LINK_EXPAND_MAX_REDIRECTS: int = 3

    NGROK_AUTH_TOKEN: str = ""

    class Config:
        env_file = ".env"


settings = Settings()