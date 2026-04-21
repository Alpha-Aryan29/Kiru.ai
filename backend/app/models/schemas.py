from pydantic import BaseModel
from typing import List, Dict, Optional


class ScanRequest(BaseModel):
    input_type: str
    content: str


class FeatureWeight(BaseModel):
    feature: str
    weight: float


class ModuleResult(BaseModel):
    threat_type: str
    risk_score: float
    confidence: float
    signals: List[str]


class ScanResponse(BaseModel):
    scan_id: str
    input_type: str

    # Primary verdict
    threat_type: str
    verdict: str
    risk_score: float
    confidence: float

    # Explainability
    explanation: str
    signals: List[str]
    feature_weights: List[FeatureWeight]
    recommendations: List[str]
    highlighted_segments: List[str]

    # Fusion fields
    fusion_score: float = 0.0
    fusion_verdict: str = "SAFE"
    threats_detected: List[str] = []
    per_module_scores: Dict[str, float] = {}
    is_compound_threat: bool = False
    compound_threat_label: str = ""
    modules_triggered: int = 0
    detector_results: List[ModuleResult] = []

    timestamp: str

    # MITRE ATT&CK
    mitre_tactic: Optional[str] = None
    mitre_stage: Optional[int] = None
    mitre_total_stages: int = 14
    mitre_predictions: Optional[list] = None
    mitre_source: Optional[dict] = None

    # ── Enrichment fields (populated async by background task) ────────────────
    # enrichment_status values:
    #   None       → initial scan, background task not yet started
    #   "pending"  → page fetch in progress (poll again in ~2s)
    #   "complete" → analysis done, page_* fields below are populated
    #   "failed"   → exception during fetch/analysis
    #   "skipped"  → no URL in input or input_type ineligible
    enrichment_status: Optional[str] = None
    enrichment_started_at: Optional[str] = None
    enrichment_completed_at: Optional[str] = None
    page_content_verdict: Optional[str] = None
    page_content_signals: List[str] = []
    page_risk_score: Optional[float] = None
    page_title: Optional[str] = None
    redirect_chain: List[str] = []
    final_url: Optional[str] = None


class EnrichmentStatusResponse(BaseModel):
    """
    Lightweight polling response for GET /scan/{scan_id}/status.
    Client polls at ~2s intervals until enrichment_status != "pending".
    """

    scan_id: str
    verdict: Optional[str] = None
    risk_score: Optional[float] = None
    enrichment_status: Optional[str] = None
    enrichment_url: Optional[str] = None
    enrichment_started_at: Optional[str] = None
    enrichment_completed_at: Optional[str] = None
    page_content_verdict: Optional[str] = None
    page_content_signals: List[str] = []
    page_risk_score: Optional[float] = None
    page_title: Optional[str] = None
    redirect_chain: List[str] = []
    final_url: Optional[str] = None
    enrichment_error: Optional[str] = None


class IncidentSummary(BaseModel):
    scan_id: str
    input_type: str
    threat_type: str
    verdict: str
    risk_score: float
    timestamp: str
    content_preview: str


class ConfidenceInterval(BaseModel):
    lower: float
    upper: float


class TacticPrediction(BaseModel):
    next_tactic: str
    probability: float
    observed_in: int
    out_of_total: int
    confidence_interval: ConfidenceInterval
    reliability: str


class PredictionResponse(BaseModel):
    current_tactic: str
    tactic_display: str
    stage: int
    total_stages: int
    predictions: List[TacticPrediction]
    model_info: dict


class DeepfakeScanResponse(BaseModel):
    scan_id: str
    input_type: str = "image"
    threat_type: str = "Deepfake / AI-Generated Image"
    verdict: str
    risk_score: float
    confidence: float
    explanation: str
    recommendations: List[str]
    feature_weights: List[FeatureWeight]


class AudioScanResponse(BaseModel):
    scan_id: str
    input_type: str = "audio"
    threat_type: str = "Deepfake / AI-Cloned Audio"
    verdict: str
    risk_score: float
    confidence: float
    explanation: str
    signals: List[str]
