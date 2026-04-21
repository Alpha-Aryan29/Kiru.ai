from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
import json
import os
from app.config import settings
from app.api.routes import scan, incidents, whatsapp, payment
from app.api.prediction_routes import router as prediction_router
import httpx
from app.api.routes.campaign_routes import router as campaign_router
from app.api.routes.attachment_routes import router as attachment_router
from app.api.routes.sandbox_routes import router as sandbox_router


# ─── ngrok tunnel helper ──────────────────────────────────────────────────────
def _start_ngrok():
    token = os.getenv("NGROK_AUTH_TOKEN", getattr(settings, "NGROK_AUTH_TOKEN", ""))
    if not token:
        print("   ⚠️  NGROK_AUTH_TOKEN not set — skipping tunnel")
        return None, None
    try:
        from pyngrok import ngrok, conf
        conf.get_default().auth_token = token
        tunnel = ngrok.connect(8000, "http")
        url = tunnel.public_url
        if url.startswith("http://"):
            url = url.replace("http://", "https://", 1)
        return url, tunnel
    except ImportError:
        print("   ⚠️  pyngrok not installed — run: pip install pyngrok")
        return None, None
    except Exception as e:
        print(f"   ⚠️  ngrok error: {e}")
        return None, None


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("\n=== FishNet - Cyber Defense Platform ===")
    print(f"   LLM Provider  : {settings.LLM_PROVIDER.upper()}")
    print(f"   Threat Areas  : Phishing | URL | Prompt Injection | Anomaly | AI Content | Sandbox | Deepfake")
    print(f"   Fusion Engine : ENABLED - Multi-vector compound threat detection")
    print(f"   Agent Mode    : Deterministic Detector Pipeline")
    print(f"   Local Docs    : http://localhost:8000/docs")

    public_url, _tunnel = _start_ngrok()
    if public_url:
        print(f"\n   🌐 Public URL  : {public_url}")
        print(f"   📖 Swagger UI  : {public_url}/docs")
        print(f"   🔗 Share with judges ↑\n")

    yield

    try:
        from pyngrok import ngrok
        ngrok.kill()
        print("\n🛑 ngrok tunnel closed.")
    except Exception:
        pass
    print("Shutting down FishNet.")


app = FastAPI(
    title="FishNet - AI Cyber Defense Platform",
    description="AI-powered multi-threat detection with Explainable AI, Agentic tool-calling, and Multi-vector Fusion Engine.",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_origin_regex=r".*",
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(scan.router, prefix="/api", tags=["Threat Scan — Text"])
app.include_router(incidents.router, prefix="/api", tags=["Incident Log"])
app.include_router(whatsapp.router, prefix="/api", tags=["WhatsApp"])
app.include_router(payment.router, prefix="/api", tags=["Payment & Subscription"])
app.include_router(prediction_router)
app.include_router(campaign_router, prefix="/api", tags=["Campaigns"])
app.include_router(attachment_router, prefix="/api", tags=["Attachment Analysis"])
app.include_router(sandbox_router, prefix="/api", tags=["Sandbox Simulation"])

from app.api.routes import scan_image, scan_video, scan_audio
app.include_router(scan_image.router, prefix="/api", tags=["Threat Scan — Image (Deepfake)"])
app.include_router(scan_video.router, prefix="/api", tags=["Threat Scan — Video"])
app.include_router(scan_audio.router, prefix="/api", tags=["Threat Scan — Audio"])


@app.get("/api/health", tags=["Health"])
async def health():
    return {
        "status": "ok",
        "version": "2.0.0",
        "llm_provider": settings.LLM_PROVIDER,
        "chat_engine": "nvidia-nim",
        "fusion_engine": "enabled",
        "threat_areas": [
            "phishing",
            "url",
            "prompt_injection",
            "anomaly_login",
            "ai_content",
            "attachment_sandbox",
            "deepfake",
        ],
        "valid_input_types": [
            "email",
            "url",
            "prompt",
            "login_log",
            "ai_text",
            "attachment",
            "image",
            "video",
            "audio",
        ],
    }


from fastapi.responses import StreamingResponse
import json


@app.post("/api/chat", tags=["Chat"])
async def chat_proxy(payload: dict):
    if settings.NVIDIA_API_KEY:
        primary_url = "https://integrate.api.nvidia.com/v1/chat/completions"
        primary_key = settings.NVIDIA_API_KEY
        primary_model = "meta/llama-3.1-8b-instruct"

        fallback_url = "https://api.groq.com/openai/v1/chat/completions"
        fallback_key = settings.GROQ_API_KEY
        fallback_model = "llama-3.1-8b-instant"
    else:
        primary_url = "https://api.groq.com/openai/v1/chat/completions"
        primary_key = settings.GROQ_API_KEY
        primary_model = "llama-3.1-8b-instant"

        fallback_url = ""
        fallback_key = ""
        fallback_model = ""

    async def stream():
        if not primary_key:
            yield "\n\n**Error: Neither NVIDIA_API_KEY nor GROQ_API_KEY is configured in backend/.env**"
            return

        async def try_call(api_url, api_key, model_name):
            chat_payload = {
                **payload,
                "model": model_name,
                "stream": True,
            }
            # Increased timeout to 300s to allow large prompt processing
            client = httpx.AsyncClient(timeout=300.0)
            req = client.build_request(
                "POST",
                api_url,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json=chat_payload,
            )
            res = await client.send(req, stream=True)
            return client, res

        try:
            client, res = await try_call(primary_url, primary_key, primary_model)

            if res.status_code == 429 and fallback_key:
                await res.aclose()
                await client.aclose()
                client, res = await try_call(fallback_url, fallback_key, fallback_model)

            if res.status_code != 200:
                error_text = await res.aread()
                await res.aclose()
                await client.aclose()
                yield f"\n\n**API Error ({res.status_code}):** {error_text.decode('utf-8', errors='ignore')}"
                return

            async for line in res.aiter_lines():
                if line.startswith("data:"):
                    chunk = line[5:].strip()
                    if chunk == "[DONE]":
                        break
                    try:
                        data = json.loads(chunk)
                        token = data["choices"][0]["delta"].get("content", "")
                        if token:
                            yield token
                    except Exception:
                        if '"error"' in chunk.lower() or '"message"' in chunk.lower():
                            yield f"\n\n**Provider Error:** {chunk}"
                        continue
                elif line.startswith("event: error") or line.startswith(":"):
                    if "exception" in line.lower() or "error" in line.lower() or "limit" in line.lower() or "max_tokens" in line.lower():
                        yield f"\n\n**Provider Inference Error:** {line}"
                else:
                    # If the API returned a plain JSON instead of a stream format
                    if line.strip() and line.startswith("{") and '"error"' in line:
                         yield f"\n\n**Provider Error:** {line}"
            await res.aclose()
            await client.aclose()

        except Exception as e:
            yield f"\n\n**Stream error: {str(e)}**"

    return StreamingResponse(stream(), media_type="text/plain")
