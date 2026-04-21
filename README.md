# FishNet - AI-Powered Email Phishing Detection Platform

<div align="center">

![Fish](https://img.shields.io/badge/FishNet-v1.0.0-blue?style=for-the-badge)
![Python](https://img.shields.io/badge/Python-3.11-green?style=for-the-badge&logo=python)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115.6-009688?style=for-the-badge&logo=fastapi)
![LangChain](https://img.shields.io/badge/LangChain-0.3.13-orange?style=for-the-badge)
![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react)

**An explainable AI security analyst that detects threats across six attack vectors — and tells you exactly why.**

[Live Demo](#) · [API Docs](#api-documentation) · [Report Bug](#) · [Request Feature](#)

</div>

---

## Executive Summary

FishNet is an advanced AI-powered cybersecurity platform designed for comprehensive threat detection across multiple attack vectors. The system provides explainable AI analysis with visual evidence and actionable recommendations, distinguishing it from traditional security tools that only flag threats without explanation.

**Current Version:** 1.0.0
**Technology Stack:** Python 3.11, FastAPI, React 18, Vite
**Deployment:** Multi-platform (Web App, Browser Extension, API)

## Architecture Overview

### System Components

FishNet consists of three main components working in concert:

1. **Backend API** (FastAPI)
   - Core detection engine
   - RESTful API endpoints
   - Model serving infrastructure

2. **Frontend Web Application** (React + Vite)
   - User dashboard and analysis interface
   - Real-time threat visualization
   - Subscription management

3. **Browser Extension** (Chrome Manifest V3)
   - Real-time content scanning
   - Integration with Gmail, Outlook, WhatsApp Web
   - Instant threat notifications

### Detection Capabilities

FishNet employs a multi-layered threat detection approach covering **six primary attack vectors**:

#### 1. Phishing Detection
- **Technology:** DistilBERT-based ML model + rule-based features
- **Features:** Email/SMS content analysis, sender verification, urgency detection
- **Scoring:** 0-1 risk score with detailed signal breakdown
- **Example Output:** ML Score: 0.0, Final Score: 0.3 (for safe content)

#### 2. URL Analysis
- **Technology:** Feature extraction + risk scoring
- **Capabilities:** Domain reputation, URL structure analysis, redirect detection
- **Integration:** TLD extraction, validation libraries

#### 3. Prompt Injection Detection
- **Technology:** Pattern matching + ML classification
- **Target:** LLM manipulation attempts in user inputs

#### 4. Brand Impersonation
- **Technology:** Entity recognition + similarity analysis
- **Focus:** Corporate brand spoofing detection

#### 5. Email Header Analysis
- **Technology:** RFC compliance checking + anomaly detection
- **Capabilities:** DKIM, SPF, DMARC validation

#### 6. AI Content Detection
- **Technology:** Content analysis for AI-generated text
- **Purpose:** Identify synthetic malicious content

#### 7. Additional Detectors
- **SMS Analysis:** Mobile phishing detection
- **Anomaly Detection:** Statistical outlier identification
- **Deepfake Detection:** Audio/video manipulation analysis
- **Attachment Analysis:** File-based threat scanning
- **Sandbox Simulation:** Isolated execution environment

### Fusion Engine

The system's core innovation is the **Fusion Engine** - a compound threat detection system that:

- Combines multiple detector outputs
- Identifies sophisticated multi-vector attacks
- Provides weighted scoring based on threat combinations
- Recognizes patterns like:
  - "Phishing + Malicious URL"
  - "AI-Crafted Phishing Attack"
  - "Multi-Vector AI Phishing Attack"
  - "Elite Phishing Campaign"

### MITRE ATT&CK Integration

- **Markov Chain Prediction:** Forecasts attacker next moves based on current tactics
- **MITRE Mapping:** Correlates detected threats to ATT&CK framework
- **Predictive Analysis:** 14-stage attack progression modeling
- **Data Source:** Enterprise CTI campaigns analysis

## Technical Implementation

### Backend Architecture

```
backend/
├── app/
│   ├── main.py                 # FastAPI application
│   ├── config.py              # Settings management
│   ├── agent/
│   │   ├── threat_agent.py    # Deterministic detection pipeline
│   │   ├── fusion_engine.py   # Multi-vector threat correlation
│   │   └── tools.py           # Utility functions
│   ├── detectors/             # Individual threat detectors
│   │   ├── phishing_detector.py
│   │   ├── url_analyzer.py
│   │   ├── prompt_injection_detector.py
│   │   └── ... (10+ detectors)
│   ├── services/              # Business logic
│   │   ├── mitre_predictor.py
│   │   ├── enrichment_service.py
│   │   └── campaign_service.py
│   └── api/                   # REST endpoints
│       ├── prediction_routes.py
│       └── routes/
├── models/                    # ML models
│   ├── phishing_model/
│   ├── prompt_injection_model/
│   └── url_model/
└── data/                      # Training data & weights
    ├── mitre_weights.json
    └── incidents.json
```

### Frontend Architecture

```
frontend/
├── src/
│   ├── components/            # Reusable UI components
│   ├── pages/                 # Route-based pages
│   │   ├── DashboardPage.jsx
│   │   ├── AnalyzePage.jsx
│   │   ├── IncidentsPage.jsx
│   │   └── ... (8+ pages)
│   ├── context/               # React context providers
│   │   ├── AuthContext.jsx
│   │   └── SubscriptionContext.jsx
│   └── hooks/                 # Custom React hooks
├── public/                    # Static assets
└── package.json               # Dependencies
```

### Browser Extension

```
extension/
├── manifest.json              # Extension configuration
├── background.js              # Service worker
├── popup.html/js/css          # Extension popup interface
├── content.js                 # Page content scripts
└── icons/                     # Extension icons
```

## Key Features

### 1. Explainable AI
- **Visual Evidence:** Highlights specific threat indicators
- **Plain-English Explanations:** Non-technical threat descriptions
- **Actionable Recommendations:** Specific remediation steps

### 2. Real-Time Detection
- **Browser Integration:** Scans content as users browse
- **API Endpoints:** Programmatic threat analysis
- **Batch Processing:** Multiple input analysis

### 3. Multi-Platform Support
- **Email Clients:** Gmail, Outlook, Yahoo Mail
- **Messaging:** WhatsApp Web, SMS
- **Web Content:** Any webpage scanning
- **Teams Integration:** Microsoft Teams support

### 4. Advanced Analytics
- **Incident Tracking:** Historical threat database
- **Campaign Analysis:** Attack pattern recognition
- **Predictive Intelligence:** Next-attack forecasting

## Dependencies & Requirements

### Backend Requirements
- **Web Framework:** FastAPI 0.115+, Uvicorn
- **AI/ML:** LangChain 0.3+, Groq, OpenAI
- **Data Processing:** NumPy, Pandas
- **HTTP Clients:** HTTPX, Requests
- **Validation:** Pydantic 2.0+
- **Utilities:** python-dotenv, TLDExtract

### Frontend Dependencies
- **Core:** React 19, React Router 7
- **Styling:** Tailwind CSS 4
- **3D Graphics:** Three.js, React Three Fiber
- **Charts:** Recharts
- **PDF Generation:** jsPDF, html2canvas
- **Animations:** Framer Motion
- **Backend Integration:** Firebase 12

### Development Tools
- **Build:** Vite 7, ESLint
- **Testing:** Various test scripts for each detector
- **Deployment:** Vercel (frontend), ngrok tunneling

## API Endpoints

### Core Prediction API
```
POST /api/predict
```
- Accepts threat type input
- Returns MITRE-based attack predictions
- Includes Markov chain analysis
- Provides next-stage recommendations

### Additional Endpoints
- `/scan` - Content analysis
- `/incidents` - Threat database
- `/whatsapp` - Messaging integration
- `/campaigns` - Attack campaign tracking
- `/attachments` - File analysis
- `/sandbox` - Isolated execution

## Security & Performance

### Threat Detection Accuracy
- **Multi-Model Approach:** Combines ML and rule-based detection
- **Fusion Scoring:** Weighted combination of detector outputs
- **False Positive Reduction:** Compound threat validation

### Performance Characteristics
- **Local Processing:** No external API dependencies for core detection
- **GPU Support:** NVIDIA AI endpoints integration
- **Scalable Architecture:** Async processing with FastAPI

### Privacy & Security
- **Local Analysis:** Content processed on-device where possible
- **Secure Storage:** Firebase integration for user data
- **Extension Permissions:** Minimal required permissions

## Deployment & Usage

### Local Development
```bash
# Backend
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload

# Frontend
cd frontend
npm install
npm run dev

# Extension
# Load unpacked in Chrome developer mode
```

### Production Deployment
- **Backend:** FastAPI with Uvicorn server
- **Frontend:** Vercel deployment
- **Extension:** Chrome Web Store distribution
- **Tunneling:** ngrok for public access

## Future Enhancements

### Planned Features
- **Advanced Deepfake Detection:** Enhanced audio/video analysis
- **Behavioral Analysis:** User interaction pattern detection
- **Cloud Integration:** AWS/Azure security service integration
- **Mobile App:** Native iOS/Android applications

### Research Areas
- **Zero-Day Detection:** Novel attack pattern recognition
- **Adversarial ML:** Defense against detection evasion
- **Federated Learning:** Privacy-preserving model updates

## Conclusion

FishNet represents a comprehensive approach to modern cybersecurity, combining multiple detection technologies with explainable AI and predictive analytics. The multi-vector detection capability, real-time processing, and user-friendly interface position it as a significant advancement in threat detection technology.

The system's modular architecture allows for easy extension and integration with existing security infrastructure, making it suitable for both individual users and enterprise deployments.

---

**Report Generated:** April 9, 2026
**Analysis Based On:** Codebase review, configuration files, and test outputs
**Total Components:** 3 main modules, 15+ detectors, 50+ files
**Lines of Code:** ~10,000+ across Python, JavaScript, and configuration files