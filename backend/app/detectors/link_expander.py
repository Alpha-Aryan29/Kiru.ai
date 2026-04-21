"""
Link Expander
═════════════
Async page fetcher for email → link chain enrichment.
Follows up to N redirects, extracts:
  - Final URL + full redirect chain
  - Page title
  - Visible text (HTML stripped, max 3KB)
  - All form actions + input field names  ← credential harvest detection
  - All embedded URLs

Zero LLM calls. Runs as a FastAPI BackgroundTask — never blocks scan response.
"""

import re
from typing import Dict, Any, List
import httpx
from app.config import settings

_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/120.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.5",
    "Accept-Encoding": "gzip, deflate",
    "Connection": "keep-alive",
}

_STRIP_TAGS_RE = re.compile(
    r'<(script|style|nav|footer|header|noscript|svg|aside)[^>]*>.*?</\1>',
    re.DOTALL | re.IGNORECASE,
)
_ALL_TAGS_RE   = re.compile(r'<[^>]+>')
_WHITESPACE_RE = re.compile(r'\s+')


def _extract_text(html: str) -> str:
    html = _STRIP_TAGS_RE.sub('', html)
    text = _ALL_TAGS_RE.sub(' ', html)
    return _WHITESPACE_RE.sub(' ', text).strip()[:3000]


def _extract_title(html: str) -> str:
    m = re.search(r'<title[^>]*>(.*?)</title>', html, re.IGNORECASE | re.DOTALL)
    return m.group(1).strip()[:200] if m else ""


def _extract_forms(html: str) -> List[Dict]:
    forms = []
    for form_match in re.finditer(
        r'<form[^>]*>(.*?)</form>', html, re.DOTALL | re.IGNORECASE
    ):
        form_html = form_match.group(0)
        action_m  = re.search(r'action=["\']?([^"\'> \t]+)', form_html, re.IGNORECASE)
        inputs    = re.findall(
            r'<input[^>]+name=["\']?([^"\'> \t]+)', form_html, re.IGNORECASE
        )
        forms.append({
            "action": action_m.group(1) if action_m else "",
            "inputs": inputs[:10],
        })
    return forms[:5]


def _extract_embedded_urls(html: str) -> List[str]:
    hrefs = re.findall(r'href=["\']?(https?://[^"\'> \t]+)', html, re.IGNORECASE)
    srcs  = re.findall(r'src=["\']?(https?://[^"\'> \t]+)',  html, re.IGNORECASE)
    return list(dict.fromkeys(hrefs + srcs))[:10]


async def expand_url(url: str) -> Dict[str, Any]:
    """
    Fetch URL, follow redirects, extract page content.
    Never raises — returns structured error dict on any failure.
    """
    if not settings.LINK_EXPAND_ENABLED:
        return {
            "url": url, "final_url": url, "redirect_chain": [],
            "skipped": True, "reason": "LINK_EXPAND_ENABLED=False",
            "title": "", "visible_text": "", "forms": [],
            "embedded_urls": [], "redirected": False, "error": None,
        }

    redirect_chain: List[str] = []
    final_url = url

    try:
        async with httpx.AsyncClient(
            headers=_HEADERS,
            timeout=settings.LINK_EXPAND_TIMEOUT,
            follow_redirects=True,
            max_redirects=settings.LINK_EXPAND_MAX_REDIRECTS,
            verify=False,
        ) as client:
            response       = await client.get(url)
            final_url      = str(response.url)
            redirect_chain = [str(r.url) for r in response.history] + [final_url]

            content_type = response.headers.get("content-type", "")
            if "text/html" not in content_type:
                return {
                    "url": url, "final_url": final_url,
                    "redirect_chain": redirect_chain,
                    "skipped": True,
                    "reason": f"Non-HTML content-type: {content_type}",
                    "title": "", "visible_text": "", "forms": [],
                    "embedded_urls": [],
                    "redirected": url.rstrip('/') != final_url.rstrip('/'),
                    "error": None,
                }

            html = response.text
            return {
                "url":            url,
                "final_url":      final_url,
                "redirect_chain": redirect_chain,
                "status_code":    response.status_code,
                "title":          _extract_title(html),
                "visible_text":   _extract_text(html),
                "forms":          _extract_forms(html),
                "embedded_urls":  _extract_embedded_urls(html),
                "redirected":     url.rstrip('/') != final_url.rstrip('/'),
                "skipped":        False,
                "error":          None,
            }

    except httpx.TimeoutException:
        return {
            "url": url, "final_url": final_url,
            "redirect_chain": redirect_chain,
            "skipped": False, "error": "timeout",
            "title": "", "visible_text": "", "forms": [],
            "embedded_urls": [], "redirected": False,
        }
    except Exception as e:
        return {
            "url": url, "final_url": final_url,
            "redirect_chain": redirect_chain,
            "skipped": False, "error": str(e)[:200],
            "title": "", "visible_text": "", "forms": [],
            "embedded_urls": [], "redirected": False,
        }