/**
 * PhishGuard — Gmail Email Analyzer Content Script
 * Monitors Gmail for new emails and sends them to the backend for analysis
 * when they're not marked as spam (i.e., marked as legitimate by Gmail)
 */

const ANALYSIS_TIMEOUT = 5000; // 5 seconds

// Keep track of recently analyzed emails to avoid duplicate checks
const recentlyAnalyzed = new Set();
const ANALYSIS_CACHE_TTL = 60000; // 1 minute

/**
 * Extract email content from Gmail's DOM structure
 * Returns { subject, sender, bodyText, links } or null if email pane not found
 */
function extractEmailContent() {
  try {
    const bodyDiv = document.querySelector("div.a3s.aiL, div.a3s, .adn .gs");
    if (!bodyDiv) {
      console.log("[PhishGuard] Email body container not found (tried div.a3s.aiL, div.a3s, .adn .gs)");
      return null;
    }

    const subjectElement = document.querySelector("h2[data-thread-id], h2[data-legacy-thread-id]");
    const subject = subjectElement?.textContent?.trim() || "No Subject";

    const senderElement = document.querySelector("span[email]");
    const sender =
      senderElement?.getAttribute("email") ||
      senderElement?.textContent?.trim() ||
      "unknown@sender.com";

    const bodyText = bodyDiv.innerText || "";

    const links = [];
    const linkElements = bodyDiv.querySelectorAll("a[href]");
    linkElements.forEach((a) => {
      const href = a.getAttribute("href");
      if (
        href &&
        !href.startsWith("mailto:") &&
        !href.startsWith("javascript:") &&
        !href.startsWith("tel:") &&
        !href.includes("mail.google.com")
      ) {
        links.push(href);
      }
    });

    const contentHash = `${subject}_${sender}_${bodyText.substring(0, 100)}`;

    return {
      subject,
      sender,
      bodyText,
      links: [...new Set(links)],
      contentHash,
      timestamp: Date.now(),
    };
  } catch (err) {
    console.error("[PhishGuard] Error extracting email content:", err);
    return null;
  }
}

/**
 * Send email for analysis to the backend
 */
async function analyzeEmailContent(emailData) {
  try {
    if (recentlyAnalyzed.has(emailData.contentHash)) {
      console.log("[PhishGuard] Email already analyzed recently, skipping");
      return;
    }

    console.log("[PhishGuard] Analyzing email — linkCount:", emailData.links.length);

    chrome.runtime.sendMessage(
      {
        type: "CHECK_EMAIL",
        subject: emailData.subject,
        sender: emailData.sender,
        bodyText: emailData.bodyText,
        links: emailData.links,
        source: window.location.href,
      },
      (response) => {
        if (chrome.runtime.lastError) {
          console.warn("[PhishGuard] Message error:", chrome.runtime.lastError);
          return;
        }
        if (response && response.riskScore >= 70) {
          showSecurityBanner(response);
        }
      },
    );

    recentlyAnalyzed.add(emailData.contentHash);
    setTimeout(() => {
      recentlyAnalyzed.delete(emailData.contentHash);
    }, ANALYSIS_CACHE_TTL);
  } catch (err) {
    console.error("[PhishGuard] Error analyzing email:", err);
  }
}

/**
 * Injects a high-visibility warning banner into the Gmail UI
 */
function showSecurityBanner(result) {
  const existing = document.getElementById("phishguard-warning-banner");
  if (existing) existing.remove();

  const bodyDiv = document.querySelector("div.a3s.aiL, div.a3s, .adn .gs");
  if (!bodyDiv) return;

  const banner = document.createElement("div");
  banner.id = "phishguard-warning-banner";

  Object.assign(banner.style, {
    background: "linear-gradient(90deg, #991b1b, #ef4444)",
    color: "white",
    padding: "16px 20px",
    borderRadius: "12px",
    marginBottom: "20px",
    boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.3)",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    fontFamily: "system-ui, -apple-system, sans-serif",
    border: "2px solid #fca5a5",
    animation: "phishguard-pulse 2s infinite ease-in-out",
  });

  if (!document.getElementById("phishguard-styles")) {
    const style = document.createElement("style");
    style.id = "phishguard-styles";
    style.textContent = `
      @keyframes phishguard-pulse {
        0% { transform: scale(1); box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.3); }
        50% { transform: scale(1.01); box-shadow: 0 15px 35px -5px rgba(239, 68, 68, 0.4); }
        100% { transform: scale(1); box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.3); }
      }
    `;
    document.head.appendChild(style);
  }

  const title = document.createElement("div");
  title.style.fontWeight = "800";
  title.style.fontSize = "18px";
  title.style.display = "flex";
  title.style.alignItems = "center";
  title.style.gap = "8px";
  title.textContent = `🛡️ PHISHGUARD ALERT: POTENTIAL THREAT DETECTED (${result.riskScore}/100)`;

  const body = document.createElement("div");
  body.style.fontSize = "14px";
  body.style.opacity = "0.95";
  body.textContent =
    "This email contains elements typical of phishing attacks. Use extreme caution before clicking links or downloading attachments.";

  const reasonsList = document.createElement("div");
  reasonsList.style.fontSize = "12px";
  reasonsList.style.marginTop = "4px";
  reasonsList.style.paddingLeft = "8px";
  reasonsList.style.borderLeft = "2px solid rgba(255,255,255,0.4)";

  result.reasons.slice(0, 3).forEach((reason) => {
    const r = document.createElement("div");
    r.textContent = `• ${reason}`;
    reasonsList.appendChild(r);
  });

  banner.appendChild(title);
  banner.appendChild(body);
  banner.appendChild(reasonsList);

  bodyDiv.prepend(banner);
  console.log("[PhishGuard] Security banner injected into Gmail");
}

/**
 * Monitor Gmail for new emails using MutationObserver
 */
function initializeEmailMonitor() {
  const mailContent = document.querySelector('div[role="main"]') || document.body;

  const observer = new MutationObserver((mutations) => {
    clearTimeout(window.gmailAnalysisTimeout);
    window.gmailAnalysisTimeout = setTimeout(() => {
      const emailData = extractEmailContent();
      if (emailData && emailData.bodyText.length > 0) {
        analyzeEmailContent(emailData);
      }
    }, 500);
  });

  observer.observe(mailContent, {
    childList: true,
    subtree: true,
    characterData: false,
    attributes: false,
  });

  console.log("[PhishGuard] Gmail email monitor initialized");
}

/**
 * Initial check when page loads
 */
function checkExistingEmail() {
  const emailData = extractEmailContent();
  if (emailData && emailData.bodyText.length > 0) {
    console.log("[PhishGuard] Found existing open email, analyzing...");
    analyzeEmailContent(emailData);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    checkExistingEmail();
    initializeEmailMonitor();
  });
} else {
  checkExistingEmail();
  initializeEmailMonitor();
}

const originalPushState = history.pushState;
history.pushState = function (...args) {
  originalPushState.apply(history, args);
  setTimeout(checkExistingEmail, 500);
  return;
};

console.log("[PhishGuard] Gmail content script loaded");


// ═══════════════════════════════════════════════════════════════════════════
// FishNet — Gmail Attachment Scanner (appended — zero changes to code above)
// ═══════════════════════════════════════════════════════════════════════════

const _kiruScannedAttachments = new Set();

function _kiruGetFirebaseUID() {
  return new Promise(resolve =>
    chrome.storage.local.get(['firebase_uid'], d => resolve(d.firebase_uid || null))
  );
}

function _kiruInjectBadge(chip, filename) {
  // Avoid double-injecting
  if (chip.querySelector('.kiru-att-badge')) return null;

  const badge = document.createElement('span');
  badge.className = 'kiru-att-badge';
  badge.style.cssText = `
    display:inline-block; margin-left:6px; padding:2px 8px;
    border-radius:10px; font-size:11px; font-weight:600;
    background:#eff6ff; color:#1e40af; border:1px solid #bfdbfe;
    vertical-align:middle; white-space:nowrap;
  `;
  badge.textContent = '⏳ Scanning…';
  chip.appendChild(badge);
  return badge;
}

function _kiruUpdateBadge(badge, result) {
  if (!badge) return;
  const score = result.risk_score ?? 0;
  const icon  = score >= 75 ? '🚨' : score >= 50 ? '⚠️' : score >= 25 ? '⚠️' : '✅';
  const label = score >= 75 ? 'DANGEROUS' : score >= 50 ? 'Suspicious' : score >= 25 ? 'Low Risk' : 'Safe';

  badge.textContent = `${icon} ${label} (${score}/100)`;
  badge.style.background = score >= 75 ? '#fef2f2' : score >= 50 ? '#fffbeb' : '#f0fdf4';
  badge.style.color       = score >= 75 ? '#991b1b' : score >= 50 ? '#92400e' : '#166534';
  badge.style.border      = `1px solid ${score >= 75 ? '#fecaca' : score >= 50 ? '#fde68a' : '#bbf7d0'}`;
  badge.title = (result.signals || []).join(' | ');
}

async function _kiruScanAttachment(filename, downloadUrl, chip) {
  const key = `${filename}::${downloadUrl}`;
  if (_kiruScannedAttachments.has(key)) return;
  _kiruScannedAttachments.add(key);

  console.log(`[FishNet] 📎 Scanning attachment: ${filename}`);
  const badge = _kiruInjectBadge(chip, filename);

  try {
    const resp = await fetch(downloadUrl, { credentials: 'include' });
    if (!resp.ok) throw new Error(`Fetch ${resp.status}`);
    const blob = await resp.blob();

    const formData = new FormData();
    formData.append('file', blob, filename);
    const uid = await _kiruGetFirebaseUID();
    if (uid) formData.append('user_id', uid);

    const scanResp = await fetch('http://localhost:8000/api/scan/attachment', {
      method: 'POST',
      headers: { 'X-API-Key': 'FishNet_secure_key_123' },
      body: formData,
    });

    if (!scanResp.ok) throw new Error(`Backend ${scanResp.status}`);
    const result = await scanResp.json();

    _kiruUpdateBadge(badge, result);
    console.log(`[FishNet] 📎 ${filename} → ${result.verdict} (${result.risk_score}/100)`);

    // If dangerous — also inject a full warning banner above email body
    if ((result.risk_score ?? 0) >= 50) {
      _kiruInjectAttachmentWarning(filename, result);
    }

  } catch (err) {
    console.warn(`[FishNet] Attachment scan failed (${filename}):`, err.message);
    if (badge) badge.textContent = '⚠️ Scan failed';
  }
}

function _kiruInjectAttachmentWarning(filename, result) {
  const id = `kiru-att-warning-${filename.replace(/\W/g, '')}`;
  if (document.getElementById(id)) return;

  const bodyDiv = document.querySelector('div.a3s.aiL, div.a3s, .adn .gs');
  if (!bodyDiv) return;

  const score = result.risk_score ?? 0;
  const warning = document.createElement('div');
  warning.id = id;
  warning.style.cssText = `
    margin: 8px 0 12px 0; padding: 12px 16px; border-radius: 8px;
    font-family: 'Segoe UI', system-ui, sans-serif; font-size: 13px;
    display: flex; align-items: flex-start; gap: 12px;
    ${score >= 75
      ? 'background:#fef2f2; border:1px solid #fecaca; color:#991b1b;'
      : 'background:#fffbeb; border:1px solid #fde68a; color:#92400e;'}
  `;
  warning.innerHTML = `
    <span style="font-size:20px;">${score >= 75 ? '🚨' : '⚠️'}</span>
    <div>
      <div style="font-weight:700; margin-bottom:4px;">
        FishNet: ${score >= 75 ? 'DANGEROUS' : 'Suspicious'} attachment — ${filename}
      </div>
      <div style="opacity:0.9; margin-bottom:6px;">${result.explanation || ''}</div>
      <div style="display:flex; flex-wrap:wrap; gap:5px; margin-top:4px;">
        ${(result.signals || []).slice(0, 4).map(s =>
          `<span style="background:rgba(0,0,0,0.07); padding:2px 8px; border-radius:10px; font-size:11px;">${s}</span>`
        ).join('')}
      </div>
    </div>
  `;
  bodyDiv.prepend(warning);
}

// ── Watch Gmail DOM for attachment chips ──────────────────────────────────────
(function _kiruWatchAttachments() {
  const observer = new MutationObserver(() => {
    // Selector 1 — Classic Gmail attachment rows (.aQH span with download link)
    document.querySelectorAll('span.aZo, div.aQH').forEach(chip => {
      if (chip.dataset.kiruWatched) return;
      chip.dataset.kiruWatched = '1';

      const nameEl = chip.querySelector('span.aV3, .a3I, [download]');
      const dlLink = chip.querySelector('a[href*="mail.google.com"][href*="attid="], a[download]');
      const filename = nameEl?.innerText?.trim() || dlLink?.download || '';

      if (filename && dlLink?.href) {
        _kiruScanAttachment(filename, dlLink.href, chip);
      }
    });

    // Selector 2 — New Gmail attachment cards (2024+ layout)
    document.querySelectorAll('[data-tooltip][aria-label*="."]').forEach(chip => {
      if (chip.dataset.kiruWatched) return;
      chip.dataset.kiruWatched = '1';

      const filename = chip.getAttribute('aria-label') || chip.getAttribute('data-tooltip') || '';
      const dlBtn    = chip.querySelector('a[href]') || chip.closest('a[href]');

      if (filename && dlBtn?.href && filename.includes('.')) {
        _kiruScanAttachment(filename.trim(), dlBtn.href, chip);
      }
    });
  });

  observer.observe(document.body, { childList: true, subtree: true });
  console.log('[FishNet] 📎 Attachment scanner active on Gmail');
})();