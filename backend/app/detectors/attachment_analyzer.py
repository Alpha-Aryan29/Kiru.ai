"""
Attachment Analyzer — zero LLM, zero paid APIs.
Supports: PDF, DOCX, XLSX, ZIP, images, and any file via MIME/extension checks.
"""

import io
import re
import zipfile
import hashlib
from typing import Dict, List, Tuple, Any


# ── Dangerous file type registry ─────────────────────────────────────────────

DANGEROUS_EXTENSIONS = {
    ".exe",
    ".bat",
    ".cmd",
    ".com",
    ".scr",
    ".pif",
    ".vbs",
    ".vbe",
    ".js",
    ".jse",
    ".wsf",
    ".wsh",
    ".ps1",
    ".ps2",
    ".msi",
    ".msp",
    ".hta",
    ".cpl",
    ".reg",
    ".dll",
    ".sys",
    ".drv",
    ".lnk",
    ".inf",
}

SUSPICIOUS_EXTENSIONS = {
    ".zip",
    ".rar",
    ".7z",
    ".tar",
    ".gz",  # archives — check contents
    ".iso",
    ".img",
    ".dmg",  # disk images
    ".docm",
    ".xlsm",
    ".pptm",  # macro-enabled Office
    ".html",
    ".htm",
    ".svg",  # can contain JS
}

MIME_EXTENSION_MAP = {
    "application/pdf": ".pdf",
    "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "application/vnd.ms-excel": ".xls",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
    "application/zip": ".zip",
    "application/x-zip-compressed": ".zip",
    "application/x-msdownload": ".exe",
    "application/x-executable": ".exe",
}

# Known malicious PDF patterns
PDF_MALICIOUS_PATTERNS = [
    (r"/JavaScript", "Embedded JavaScript in PDF"),
    (r"/JS\s", "Embedded JavaScript action"),
    (r"/OpenAction", "Auto-open action on PDF open"),
    (r"/AA\s", "Additional action trigger"),
    (r"/Launch", "Launch action — can execute files"),
    (r"/EmbeddedFile", "Embedded file inside PDF"),
    (r"/RichMedia", "RichMedia object — Flash/video exploit vector"),
    (r"/XFA", "XFA form — common exploit vehicle"),
    (r"eval\(", "eval() call in embedded script"),
    (r"unescape\(", "unescape() — obfuscated payload indicator"),
]

PHISHING_URL_PATTERN = re.compile(r'https?://[^\s<>"\']+', re.IGNORECASE)

SUSPICIOUS_KEYWORDS = [
    "verify your account",
    "confirm your identity",
    "urgent action required",
    "your account will be suspended",
    "click here to restore",
    "invoice attached",
    "payment overdue",
    "wire transfer",
    "bitcoin",
    "gift card",
    "western union",
    "act immediately",
    "limited time",
    "final notice",
]


# ── Helpers ───────────────────────────────────────────────────────────────────


def _compute_md5(data: bytes) -> str:
    return hashlib.md5(data).hexdigest()


def _detect_extension_mismatch(filename: str, mime_type: str) -> bool:
    if not filename or not mime_type:
        return False
    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    expected = MIME_EXTENSION_MAP.get(mime_type.split(";")[0].strip(), "")
    return bool(expected and ext and ext != expected)


def _check_double_extension(filename: str) -> bool:
    """Detect tricks like 'invoice.pdf.exe'"""
    parts = filename.lower().split(".")
    if len(parts) >= 3:
        last = "." + parts[-1]  # .exe
        second_last = "." + parts[-2]  # .pdf
        # Flag if LAST extension is dangerous (regardless of second-to-last)
        if last in DANGEROUS_EXTENSIONS:
            return True
        # Also flag if second-to-last is a known safe type (masking trick)
        COMMON_DOC_EXTS = {
            ".pdf",
            ".doc",
            ".docx",
            ".xls",
            ".xlsx",
            ".txt",
            ".jpg",
            ".png",
        }
        if (
            second_last in COMMON_DOC_EXTS
            and last in DANGEROUS_EXTENSIONS | SUSPICIOUS_EXTENSIONS
        ):
            return True
    return False


def _extract_urls(text: str) -> List[str]:
    return PHISHING_URL_PATTERN.findall(text)[:10]


def _check_suspicious_keywords(text: str) -> List[str]:
    text_lower = text.lower()
    return [kw for kw in SUSPICIOUS_KEYWORDS if kw in text_lower]


# ── Per-type analyzers ────────────────────────────────────────────────────────


def _analyze_pdf(data: bytes) -> Dict:
    signals = []
    risk = 0
    urls = []
    extracted_text = ""

    # Try proper PDF text extraction first
    try:
        import pdfplumber

        with pdfplumber.open(io.BytesIO(data)) as pdf:
            for page in pdf.pages:
                page_text = page.extract_text() or ""
                extracted_text += page_text + "\n"
    except Exception:
        try:
            from pypdf import PdfReader

            reader = PdfReader(io.BytesIO(data))
            for page in reader.pages:
                extracted_text += page.extract_text() or ""
        except Exception:
            extracted_text = data.decode("latin-1", errors="replace")

    # Always scan raw bytes for PDF structural patterns
    raw = data.decode("latin-1", errors="replace")

    for pattern, label in PDF_MALICIOUS_PATTERNS:
        if re.search(pattern, raw):
            signals.append(label)
            risk += 25 if "JavaScript" in label or "Launch" in label else 15

    if extracted_text:
        urls = _extract_urls(extracted_text)
        if urls:
            signals.append(f"Contains {len(urls)} URL(s) — verify before clicking")
            risk += min(len(urls) * 5, 20)

        kw_hits = _check_suspicious_keywords(extracted_text)
        if kw_hits:
            signals.append(f"Phishing keywords: {', '.join(kw_hits[:3])}")
            risk += len(kw_hits) * 8

    stream_count = raw.count("/FlateDecode") + raw.count("/LZWDecode")
    if stream_count > 10:
        signals.append(f"Heavily encoded content ({stream_count} compressed streams)")
        risk += 10

    return {
        "file_type": "PDF Document",
        "risk_score": min(risk, 100),
        "signals": signals,
        "urls_found": urls,
    }


def _analyze_office(data: bytes, filename: str) -> Dict:
    signals = []
    risk = 0
    urls = []
    kw_total = 0
    link_total = 0
    all_kw = []
    extracted_text = ""

    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""

    # Macro-enabled formats are always elevated risk
    if ext in ("docm", "xlsm", "pptm"):
        signals.append("Macro-enabled Office document (.docm/.xlsm/.pptm)")
        risk += 40

    # Try python-docx for proper text extraction (.docx)
    if ext in ("docx", "docm"):
        try:
            from docx import Document

            doc = Document(io.BytesIO(data))
            extracted_text = "\n".join(p.text for p in doc.paragraphs if p.text.strip())

            # Check for hyperlinks in document relationships
            for rel in doc.part.rels.values():
                if "http" in (rel.target_ref or ""):
                    urls.append(rel.target_ref)
                    link_total += 1

            # Check for form fields
            for p in doc.paragraphs:
                for run in p.runs:
                    if run.font.hidden:
                        signals.append(
                            "Hidden text detected — possible content obfuscation"
                        )
                        risk += 15
                        break

        except Exception as e:
            signals.append(f"DOCX parse error: {str(e)[:60]}")

    # Fallback: ZIP-based XML scanning for all Office formats
    if not extracted_text and zipfile.is_zipfile(io.BytesIO(data)):
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                for name in zf.namelist():
                    if name.endswith(".xml") or name.endswith(".rels"):
                        try:
                            content = zf.read(name).decode("utf-8", errors="replace")

                            # Extract text from <w:t> tags for Word docs
                            if "word/" in name:
                                text_parts = re.findall(
                                    r"<w:t[^>]*>([^<]*)</w:t>", content
                                )
                                extracted_text += " ".join(text_parts) + "\n"

                            if "vbaProject" in name or "vba" in name.lower():
                                signals.append("VBA macro project detected")
                                risk += 45

                            ext_links = re.findall(
                                r'Target="(https?://[^"]+)"', content
                            )
                            if ext_links:
                                urls.extend(ext_links[:5])
                                link_total += len(ext_links)

                            if "embed" in name.lower() or "object" in name.lower():
                                signals.append(
                                    "Embedded object detected — potential exploit vector"
                                )
                                risk += 20

                            kw_hits = _check_suspicious_keywords(content)
                            if kw_hits:
                                kw_total += len(kw_hits)
                                all_kw.extend(kw_hits)

                        except Exception:
                            continue
        except Exception as e:
            signals.append(f"Archive read error: {str(e)[:60]}")

    # Scan extracted text for URLs and keywords
    if extracted_text.strip():
        text_urls = _extract_urls(extracted_text)
        for u in text_urls:
            if u not in urls:
                urls.append(u)
                link_total += 1

        text_kw = _check_suspicious_keywords(extracted_text)
        kw_total += len(text_kw)
        all_kw.extend(text_kw)

    if link_total > 0:
        signals.append(f"{link_total} external link(s) in document")
        risk += min(link_total * 10, 30)

    if kw_total > 0:
        unique_kw = list(dict.fromkeys(all_kw))[:3]
        signals.append(f"Phishing keywords in document: {', '.join(unique_kw)}")
        risk += min(kw_total * 12, 40)

    return {
        "file_type": f"Office Document (.{ext.upper()})",
        "risk_score": min(risk, 100),
        "signals": signals,
        "urls_found": urls,
    }


def _analyze_zip(data: bytes) -> Dict:
    signals = []
    risk = 0
    entries = []

    try:
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            entries = zf.namelist()

            # Password-protected archive — classic malware delivery technique
            for info in zf.infolist():
                if info.flag_bits & 0x1:
                    signals.append(
                        "Password-protected archive — common malware delivery method"
                    )
                    risk += 35
                    break

            for name in entries:
                ext = "." + name.rsplit(".", 1)[-1].lower() if "." in name else ""
                if ext in DANGEROUS_EXTENSIONS:
                    signals.append(f"Dangerous executable inside archive: {name}")
                    risk += 50
                if _check_double_extension(name):
                    signals.append(f"Double extension trick detected: {name}")
                    risk += 40

            if len(entries) > 50:
                signals.append(
                    f"Archive contains {len(entries)} files — possible zip bomb or bulk payload"
                )
                risk += 15

    except zipfile.BadZipFile:
        signals.append("Malformed ZIP file — possible zip bomb or corrupted payload")
        risk += 20
    except Exception as e:
        signals.append(f"Archive read error: {str(e)[:60]}")

    return {
        "file_type": "ZIP Archive",
        "risk_score": min(risk, 100),
        "signals": signals,
        "archive_entries": entries[:20],
    }


def _analyze_image(data: bytes, filename: str) -> Dict:
    signals = []
    risk = 0

    try:
        from PIL import Image
        import struct

        img = Image.open(io.BytesIO(data))

        # Check EXIF for suspicious metadata
        exif_data = (
            img._getexif() if hasattr(img, "_getexif") and img._getexif() else {}
        )
        if exif_data:
            exif_str = str(exif_data).lower()
            if any(
                kw in exif_str for kw in ["script", "eval", "http", "cmd", "powershell"]
            ):
                signals.append("Suspicious content in image EXIF metadata")
                risk += 30

        # Unusually large images can indicate steganography
        w, h = img.size
        if w * h > 20_000_000:
            signals.append(
                f"Very large image ({w}x{h}) — possible steganography carrier"
            )
            risk += 10

    except ImportError:
        pass  # Pillow not installed — skip image checks
    except Exception:
        pass

    return {
        "file_type": f"Image ({filename.rsplit('.', 1)[-1].upper() if '.' in filename else 'Unknown'})",
        "risk_score": min(risk, 100),
        "signals": signals,
    }


# ── Main entry point ──────────────────────────────────────────────────────────


def analyze_attachment(
    filename: str,
    data: bytes,
    mime_type: str = "",
) -> Dict[str, Any]:
    """
    Analyze a file attachment for threats.
    Returns a dict compatible with the existing ScanResponse shape.
    """
    signals: List[str] = []
    risk = 0
    ext = ("." + filename.rsplit(".", 1)[-1].lower()) if "." in filename else ""

    # ── Universal checks ────────────────────────────────────────────────────
    if ext in DANGEROUS_EXTENSIONS:
        signals.append(f"Dangerous executable file type: {ext}")
        risk += 80

    if ext in SUSPICIOUS_EXTENSIONS:
        signals.append(f"Suspicious file type: {ext}")
        risk += 20

    if _check_double_extension(filename):
        signals.append(f"Double extension masking attack: {filename}")
        risk += 60

    if _detect_extension_mismatch(filename, mime_type):
        signals.append(
            f"MIME type mismatch — file claims to be {ext} but MIME is {mime_type}"
        )
        risk += 35

    file_md5 = _compute_md5(data)
    file_size_kb = round(len(data) / 1024, 1)

    # ── Type-specific deep analysis ──────────────────────────────────────────
    type_result: Dict = {}

    if ext == ".pdf":
        type_result = _analyze_pdf(data)
    elif ext in (
        ".doc",
        ".docx",
        ".docm",
        ".xls",
        ".xlsx",
        ".xlsm",
        ".ppt",
        ".pptx",
        ".pptm",
    ):
        type_result = _analyze_office(data, filename)
    elif ext == ".zip":
        type_result = _analyze_zip(data)
    elif ext in (".jpg", ".jpeg", ".png", ".gif", ".bmp", ".webp", ".tiff"):
        type_result = _analyze_image(data, filename)
    else:
        type_result = {
            "file_type": f"Unknown ({ext or 'no extension'})",
            "risk_score": 0,
            "signals": [],
        }

    # Merge signals and scores
    signals += type_result.get("signals", [])
    risk = max(risk, type_result.get("risk_score", 0))
    risk = min(risk, 100)

    verdict = (
        "HIGH"
        if risk >= 75
        else "MEDIUM"
        if risk >= 50
        else "LOW"
        if risk >= 25
        else "SAFE"
    )

    confidence = min(50 + len(signals) * 8, 97)

    return {
        "threat_type": "Malicious Attachment"
        if risk >= 50
        else "Suspicious Attachment"
        if risk >= 25
        else "Safe Attachment",
        "risk_score": risk,
        "confidence": confidence,
        "verdict": verdict,
        "signals": signals or ["No threats detected"],
        "explanation": _build_explanation(filename, risk, signals, type_result),
        "recommendations": _build_recommendations(risk, signals, ext),
        "highlighted_segments": [filename] + signals[:2],
        "feature_weights": [
            {"feature": s, "weight": round(risk / max(len(signals), 1), 1)}
            for s in signals[:5]
        ],
        "file_metadata": {
            "filename": filename,
            "file_type": type_result.get("file_type", ext.upper()),
            "size_kb": file_size_kb,
            "md5": file_md5,
            "mime_type": mime_type,
            "urls_found": type_result.get("urls_found", []),
        },
    }


def _build_explanation(
    filename: str, risk: int, signals: List[str], type_result: Dict
) -> str:
    file_type = type_result.get("file_type", "file")
    if risk >= 75:
        return (
            f"The attachment '{filename}' is highly dangerous. "
            f"Critical threats detected: {'; '.join(signals[:2])}. "
            f"Do not open this file. Report it to your IT security team immediately."
        )
    if risk >= 50:
        return (
            f"The attachment '{filename}' ({file_type}) shows suspicious characteristics. "
            f"Key concerns: {'; '.join(signals[:2])}. "
            f"Exercise caution and verify the sender before opening."
        )
    if risk >= 25:
        return (
            f"The attachment '{filename}' has minor indicators worth noting: {'; '.join(signals[:2])}. "
            f"The file appears mostly safe but verify the sender's identity."
        )
    return f"The attachment '{filename}' ({file_type}) appears safe. No malicious indicators detected."


def _build_recommendations(risk: int, signals: List[str], ext: str) -> List[str]:
    if risk >= 75:
        return [
            "Do NOT open this attachment under any circumstances",
            "Report to IT security / SOC team immediately",
            "Delete the email and block the sender",
        ]
    if risk >= 50:
        return [
            "Verify the sender's identity through a separate channel before opening",
            "Scan with antivirus before opening",
            "Do not enable macros or click any links inside the document",
        ]
    if risk >= 25:
        return [
            "Confirm the sender actually sent this file",
            "Open in a sandboxed environment if possible",
        ]
    return ["File appears safe — standard caution applies"]
