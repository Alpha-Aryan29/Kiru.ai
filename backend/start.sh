#!/bin/bash
# FishNet — one-command startup with auto ngrok tunnel

set -e

echo ""
echo "🐟  FishNet — Cyber Defense Platform"
echo "──────────────────────────────────────"

if [ ! -f ".env" ]; then
    echo "❌  .env file not found!"
    echo "    Create one with at least:"
    echo "      GROQ_API_KEY=your_key"
    echo "      NGROK_AUTH_TOKEN=your_token"
    exit 1
fi

export $(grep -v '^#' .env | grep -v '^$' | xargs)

if [ -z "$GROQ_API_KEY" ] && [ -z "$NVIDIA_API_KEY" ]; then
    echo "⚠️   No LLM key found (GROQ_API_KEY / NVIDIA_API_KEY)"
fi

if [ -z "$NGROK_AUTH_TOKEN" ]; then
    echo "⚠️   NGROK_AUTH_TOKEN missing — no public tunnel"
    echo "    Get free token: https://dashboard.ngrok.com/get-started/your-authtoken"
fi

if ! python -c "import pyngrok" 2>/dev/null; then
    echo "📦  Installing pyngrok..."
    pip install pyngrok --quiet
fi

mkdir -p data

echo ""
echo "🚀  Starting server on http://localhost:8000"
echo "    Swagger UI  : http://localhost:8000/docs"
echo "    ngrok URL   : printed below once ready..."
echo "──────────────────────────────────────"
echo ""

uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload