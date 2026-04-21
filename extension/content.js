/**
 * FishNet — Content Script
 * Injected into Gmail, Outlook, WhatsApp Web, and generic pages.
 * Uses MutationObserver to detect new emails/messages in the DOM
 * and forwards them to the background service worker for threat analysis.
 */

// No direct fetch here — all API calls go through background worker
// to avoid mixed-content blocking on HTTPS pages 

// State to prevent duplicate scanning floods
const scannedHashes = new Set(); // hashes already scanned this session
let scanTimeout = null;          // debounce timer
let scanInProgress = false;      // guard: only one API call at a time

/* ── Utility: simple hash to avoid re-scanning identical content ── */
function quickHash(str) {
  let h = 0;
  for (let i = 0; i < Math.min(str.length, 300); i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return h.toString(36);
}

/* ── Prevent Data Stealing: Redact Sensitive Info ── */
function redactSensitiveData(text) {
  if (!text) return text;
  
  // 1. Redact OTPs / Verification Codes (4-8 digits near "OTP", "code", "verification")
  let redacted = text.replace(
    /(?:otp|code|verification|pin|password).{0,20}?\b(\d{4,8})\b/gi, 
    match => match.replace(/\d{4,8}/, '[REDACTED_OTP]')
  );
  
  // 2. Redact Passwords (e.g., password: mysecret123)
  redacted = redacted.replace(
    /(?:pass(?:word)?|pwd|token|secret)\s*[:=]\s*([^\s]{5,40})/gi,
    match => match.replace(/([^\s]{5,40})$/, '[REDACTED_SECRET]')
  );

  // 3. Redact Credit Cards (basic 13-19 digit detection, ignoring common dates)
  redacted = redacted.replace(
    /\b(?:\d[ -]*?){13,16}\b/g,
    '[REDACTED_CARD]'
  );

  return redacted;
}

/* ── Detect which platform we're on ── */
function detectPlatform() {
  const host = window.location.hostname;
  if (host.includes('mail.google.com'))   return 'gmail';
  if (host.includes('outlook.live.com') || host.includes('outlook.office.com')) return 'outlook';
  if (host.includes('web.whatsapp.com'))  return 'whatsapp';
  if (host.includes('mail.yahoo.com'))    return 'yahoo';
  if (host.includes('teams.microsoft.com')) return 'teams';
  return 'generic';
}

/* ── Extract new email/message content from DOM per platform ── */
function extractNewContent(platform, addedNode) {
  try {
    switch (platform) {
      case 'gmail': {
        // New email thread opened — the full message body
        const body = addedNode.querySelector
          ? (addedNode.querySelector('.ii.gt .a3s') ||
             addedNode.querySelector('[data-message-id] .a3s') ||
             addedNode.querySelector('.a3s.aiL'))
          : null;
        if (body && body.innerText.trim().length > 40) {
          // Try to extract sender + subject from nearby DOM
          const thread = document.querySelector('[data-thread-id]');
          const sender  = thread?.querySelector('.gD')?.getAttribute('email') || '';
          const subject = thread?.querySelector('.hP')?.innerText || '';
          return `From: ${sender}\nSubject: ${subject}\n\n${body.innerText.substring(0, 3000)}`;
        }
        // New unread row appeared in inbox list
        const row = addedNode.matches?.('.zA.zE') ? addedNode : addedNode.querySelector?.('.zA.zE');
        if (row) {
          const snip    = row.querySelector('.y2')?.innerText || '';
          const subject = row.querySelector('.bqe,.bog')?.innerText || '';
          const sender  = row.querySelector('.zF')?.getAttribute('email') || row.querySelector('.yX')?.innerText || '';
          if (snip.length > 10 || subject.length > 5) {
            return `From: ${sender}\nSubject: ${subject}\nPreview: ${snip}`;
          }
        }
        return null;
      }

      case 'outlook': {
        const pane = addedNode.querySelector
          ? (addedNode.querySelector('[aria-label*="Message body"]') ||
             addedNode.querySelector('.customScrollBar') ||
             addedNode.querySelector('.ReadMsgBody'))
          : null;
        if (pane && pane.innerText.length > 40) {
          return pane.innerText.substring(0, 3000);
        }
        // New notification row
        const toastText = addedNode.querySelector?.('[class*="toast"]')?.innerText;
        if (toastText && toastText.length > 10) return toastText;
        return null;
      }

      case 'whatsapp': {
        // New incoming message bubble
        const bubble = addedNode.matches?.('._akbu') ? addedNode : addedNode.querySelector?.('._akbu');
        if (bubble) {
          const text = bubble.querySelector('span[class*="selectable"]')?.innerText || bubble.innerText;
          if (text && text.length > 5) return `WhatsApp message: ${text.substring(0, 1000)}`;
        }
        return null;
      }

      case 'teams': {
        const msg = addedNode.querySelector
          ? addedNode.querySelector('[data-tid*="message"]')
          : null;
        if (msg && msg.innerText.length > 5) return `Teams message: ${msg.innerText.substring(0, 1000)}`;
        return null;
      }

      default: {
        // Generic: look for notification toasts or new content blocks
        const toast = addedNode.querySelector
          ? (addedNode.querySelector('[role="alert"]') ||
             addedNode.querySelector('[class*="notification"]') ||
             addedNode.querySelector('[class*="toast"]') ||
             addedNode.querySelector('[class*="message"]'))
          : null;
        if (toast && toast.innerText.length > 20) return toast.innerText.substring(0, 2000);
        return null;
      }
    }
  } catch { return null; }
}

function getContextId() {
  // Use only the URL/Hash for context. document.title changes too often in Gmail/Outlook.
  return window.location.href;
}

function scanContent(rawContent, platform) {
  const content = redactSensitiveData(rawContent);
  const hash = quickHash(content);
  const startContextId = getContextId();

  // GUARD 1: Already scanned this exact content this session — skip
  if (scannedHashes.has(hash)) return;

  // Debounce: wait for DOM to settle before firing the API call
  if (scanTimeout) clearTimeout(scanTimeout);

  scanTimeout = setTimeout(() => {
    // Register hash here so we don't spam the same content if MutationObserver fires again immediately
    scannedHashes.add(hash);
    scanInProgress = true;

    let loadingDivId = null;
    if (platform === 'gmail' || platform === 'outlook') {
      loadingDivId = injectEmailLoading(platform);
    }

    chrome.runtime.sendMessage({ type: 'SCAN_REQUEST', content, platform }, (response) => {
      scanInProgress = false; 

      if (chrome.runtime.lastError) {
        if (loadingDivId) removeEmailNode(loadingDivId);
        return;
      }

      // ── CONTEXT CHECK: Only inject if we are still on the same page/email ──
      const endContextId = getContextId();
      if (startContextId !== endContextId) {
        console.warn('[FishNet] Context changed during scan. Discarding old report.');
        if (loadingDivId) removeEmailNode(loadingDivId);
        return;
      }

      if (response && response.data) {
        if (platform === 'gmail' || platform === 'outlook') {
          if (loadingDivId) removeEmailNode(loadingDivId);
          injectEmailReport(response.data, platform);
        }
      }
    });
  }, 1000); // Reduced to 1s for snappier feedback
}

function removeEmailNode(id) {
  const node = document.getElementById(id);
  if (node && node.parentNode) node.parentNode.removeChild(node);
}

/* ── Helper: Remove any existing FishNet reports or loaders ── */
function removeExistingReports() {
  // Remove all reports
  document.querySelectorAll('.fish-email-report').forEach(el => el.remove());
  // Remove all loaders (ID starts with fish-loading-)
  document.querySelectorAll('[id^="fish-loading-"]').forEach(el => el.remove());
}

function injectEmailLoading(platform) {
  // Clear any existing reports/loaders first to prevent stacking
  removeExistingReports();

  const id = "fish-loading-spinner";
  const loadingDiv = document.createElement("div");
  loadingDiv.id = id;
  loadingDiv.className = "fish-loading-spinner";
  loadingDiv.style.cssText = `
    margin: 10px 0; padding: 12px 16px; border-radius: 8px; font-family: sans-serif; font-size: 13px;
    display: flex; align-items: center; gap: 12px; font-weight: 500;
    background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a;
    transition: all 0.3s ease;
  `;
  loadingDiv.innerHTML = `
    <div style="font-size:18px; animation: fish-spin 1s linear infinite;">⏳</div>
    <style>@keyframes fish-spin { 100% { transform: rotate(360deg); } }</style>
    <div>
      <div style="font-weight:700; margin-bottom: 2px;">FishNet Security</div>
      <div style="opacity:0.9;">Analyzing for threats...</div>
    </div>
  `;

  if (platform === 'gmail') {
    const header = document.querySelector('.hP') || 
                   document.querySelector('.gD')?.closest('tr') || 
                   document.querySelector('[role="main"] h2') ||
                   document.querySelector('.ii.gt');
    if (header && header.parentNode) header.parentNode.insertBefore(loadingDiv, header.nextSibling);
  } else if (platform === 'outlook') {
    const pane = document.querySelector('[aria-label*="Message body"], .ReadMsgBody, #read-pane-container, [role="main"]');
    if (pane && pane.parentNode) pane.parentNode.insertBefore(loadingDiv, pane);
  }
  return id;
}

/* ── DOM Injection for Emails ── */
function injectEmailReport(data, platform) {
  // FINAL CLEANUP: Ensure no other reports or stale loaders exist before the final injection
  removeExistingReports();

  const score = data.risk_score ?? data.score ?? 0;
  let summary = data.explanation || data.summary || "";
  let parsedData = data;

  // Sometimes the backend LLM leaks raw JSON into the summary string
  if (typeof summary === "string") {
    const jsonMatch = summary.match(/```json\s*(\{[\s\S]*?\})\s*```/) || summary.match(/(\{[\s\S]*\})/);
    if (jsonMatch) {
      try {
        const extractedJson = JSON.parse(jsonMatch[1]);
        parsedData = { ...parsedData, ...extractedJson };
        // Clear summary so we don't dump the raw text, we will use structured UI instead
        summary = "";
      } catch (e) {
        // failed to parse, use as normal string
      }
    }
  }

  if (!summary && !parsedData.signals && !parsedData.threat_type) {
     summary = score >= 70 ? "Critical threat detected." : score >= 40 ? "Suspicious content detected." : "Content appears safe.";
  }

  const reportDiv = document.createElement("div");
  reportDiv.className = "fish-email-report";
  reportDiv.style.cssText = `
    margin: 10px 0; padding: 14px 18px; border-radius: 8px; font-family: 'Segoe UI', system-ui, sans-serif; font-size: 13px;
    display: flex; flex-direction: column; font-weight: 500;
    ${score >= 70 ? 'background: #fef2f2; border: 1px solid #fecaca; color: #991b1b;' : 
      score >= 40 ? 'background: #fffbeb; border: 1px solid #fde68a; color: #92400e;' : 
      'background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534;'}
  `;

  // Build the cards HTML if we have signals
  let detailsHtml = "";
  if (parsedData.signals && Array.isArray(parsedData.signals)) {
     const signalCards = parsedData.signals.map(sig => `
       <div style="background: rgba(0,0,0,0.06); border: 1px solid rgba(0,0,0,0.05); padding: 4px 10px; border-radius: 16px; font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;">
         ${sig}
       </div>
     `).join('');
     
     detailsHtml += `
       <div style="margin-top: 10px;">
         <div style="font-weight: 600; margin-bottom: 6px; opacity: 0.8; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px;">Detected Signals</div>
         <div style="display: flex; flex-wrap: wrap; gap: 6px;">
           ${signalCards}
         </div>
       </div>
     `;
  }
  
  const icon = score >= 70 ? '🚨' : score >= 40 ? '⚠️' : '✅';
  const severityLabel = score >= 70 ? 'MALICIOUS' : score >= 40 ? 'SUSPICIOUS' : 'SAFE';
  const confidenceStr = data.confidence ? `<span style="opacity:0.7; font-weight: 400; font-size: 12px; margin-left: 6px;">(Conf: ${data.confidence}%)</span>` : '';
  const threatTypeHtml = parsedData.threat_type ? `<div style="font-size: 13px; margin-top: 2px;"><strong>Threat:</strong> <span style="opacity:0.9;">${parsedData.threat_type}</span></div>` : '';

  reportDiv.innerHTML = `
    <div style="display: flex; align-items: flex-start; gap: 14px;">
      <div style="font-size: 22px; line-height: 1.2;">${icon}</div>
      <div style="flex: 1; min-width: 0;">
        <div style="font-weight:700; font-size: 15px;">
          FishNet Scan (${severityLabel}: ${Number(score).toFixed(1)}/100)${confidenceStr}
        </div>
        ${threatTypeHtml}
        ${summary ? `<div style="opacity:0.9; margin-top: 4px; line-height: 1.4;">${summary}</div>` : ''}
        ${detailsHtml}
      </div>
    </div>
  `;

  if (platform === 'gmail') {
    // Priority 1: Main subject title
    // Priority 2: Recipient table
    // Priority 3: Message-ID container
    // Priority 4: Message body
    const header = document.querySelector('.hP') || 
                   document.querySelector('.gD')?.closest('tr') || 
                   document.querySelector('[role="main"] h2') ||
                   document.querySelector('.ii.gt');
    if (header && header.parentNode) {
      if (!header.parentNode.querySelector('.fish-email-report')) {
        header.parentNode.insertBefore(reportDiv, header.nextSibling);
      }
    }
  } else if (platform === 'outlook') {
    const pane = document.querySelector('[aria-label*="Message body"], .ReadMsgBody, #read-pane-container, [role="main"]');
    if (pane && pane.parentNode) {
      if (!pane.parentNode.querySelector('.fish-email-report')) {
        pane.parentNode.insertBefore(reportDiv, pane);
      }
    }
  }
}


/* ── Extract full page content for initial scan ── */
function extractPageContent(platform) {
  const bodyText = (document.body?.innerText || '').trim();
  if (bodyText.length < 30) return null;

  switch (platform) {
    case 'gmail': {
      const emailBody = document.querySelector('.ii.gt .a3s, .a3s.aiL, [data-message-id] .a3s');
      const sender  = document.querySelector('.gD')?.getAttribute('email') || '';
      const subject = document.querySelector('.hP')?.innerText || '';
      if (emailBody) return `From: ${sender}\nSubject: ${subject}\n\n${emailBody.innerText.substring(0, 3000)}`;
      return `URL: ${location.href}\n\n${bodyText.substring(0, 4000)}`;
    }
    case 'outlook': {
      const pane = document.querySelector('[aria-label*="Message body"], .ReadMsgBody');
      return pane ? pane.innerText.substring(0, 3000) : bodyText.substring(0, 4000);
    }
    default:
      return `URL: ${location.href}\n\n${bodyText.substring(0, 4000)}`;
  }
}

/* ── Main: Start MutationObserver + initial scan ── */
(function init() {
  const platform = detectPlatform();

  // ① MutationObserver — watches for new emails/messages added to DOM
  if (platform !== 'generic') {
    const observer = new MutationObserver((mutations) => {
      // Re-inject loader if it was removed by Gmail/Outlook re-render while scanning
      // But avoid doing it too often to prevent flickering
      if (scanInProgress && !document.getElementById('fish-loading-spinner')) {
        const platform = detectPlatform();
        if (platform !== 'generic') injectEmailLoading(platform);
      }

      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          const content = extractNewContent(platform, node);
          if (content && content.trim().length > 30) {
            scanContent(content, platform);
            return; // only one scan per mutation batch
          }
        }
      }
    });

    observer.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
    });

    // ② Initial scan — runs swiftly after page load to ensure immediate feedback
    setTimeout(() => {
      const content = extractPageContent(platform);
      if (content) {
        console.log(`[FishNet] 🔧 Running initial mail/message scan on ${platform}…`);
        scanContent(content, platform);
      }
    }, 500);

    console.log(`[FishNet] 👁️ Monitoring ${platform} for threats…`);
  } else {
    console.log(`[FishNet] Ready on generic page. Waiting for link clicks or manual scan.`);
    if (window.location.hostname.includes('localhost') || window.location.hostname.includes('127.0.0.1')) {
      setInterval(() => {
        const phone = window.localStorage.getItem('fishnet_whatsapp_number');
        if (phone) {
          chrome.runtime.sendMessage({ type: 'SET_WHATSAPP', phone }, () => {
             if (chrome.runtime.lastError) {} // ignore context errors
          });
        }
      }, 3000);
    }
  }
})();

/* ── Modal Creation & URL Intercept Logic ── */
let currentFishModal = null;

function showFishAlertModal(score, summary, urlToProceed, confidenceStr, isCachedSafe) {
  if (currentFishModal) {
    document.body.removeChild(currentFishModal);
    currentFishModal = null;
  }

  const modal = document.createElement("div");
  currentFishModal = modal;
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
    background: rgba(0,0,0,0.6); z-index: 2147483647;
    display: flex; align-items: center; justify-content: center;
    font-family: 'Segoe UI', system-ui, sans-serif; backdrop-filter: blur(4px);
  `;

  let icon = '🔄', titleMsg = "Scanning...", color = "#3b82f6";
  if (score !== "loading") {
    if (score >= 70) { icon = '🚨'; titleMsg = "Danger Detected"; color = "#ef4444"; }
    else if (score >= 40) { icon = '⚠️'; titleMsg = "Suspicious Link"; color = "#f59e0b"; }
    else { icon = '✅'; titleMsg = isCachedSafe ? "Trusted Domain" : "Looks Safe"; color = "#22c55e"; }
  }

  const isScanned = score !== "loading";
  const displayConfidence = confidenceStr || 'High';

  let contentHtml = `
    <div style="background: #0f172a; color: #fff; width: 380px; max-width: 90%; border-radius: 16px; border: 1px solid rgba(255,255,255,0.1); box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255,255,255,0.05); overflow: hidden; animation: fishpop 0.3s ease-out; position: relative;">
      <style>@keyframes fishpop { from { transform: scale(0.95); opacity: 0; } to { transform: scale(1); opacity: 1; } }</style>
      <div style="background: ${isScanned ? `rgba(${score >= 70 ? '239, 68, 68' : score >= 40 ? '245, 158, 11' : '34, 197, 94'}, 0.15)` : 'rgba(59, 130, 246, 0.1)'}; padding: 16px 24px; display: flex; align-items: center; gap: 12px; border-bottom: 1px solid rgba(255,255,255,0.05);">
        <span style="font-size: 24px;">${icon}</span>
        <h3 style="margin: 0; font-size: 18px; font-weight: 700; color: ${color};">${titleMsg}</h3>
      </div>
      <div style="padding: 24px;">
        <div style="font-size: 14px; line-height: 1.5; margin-bottom: ${isScanned ? '20px' : '0'};">
          ${isScanned ? `
            <div style="display: flex; gap: 8px; margin-bottom: 16px;">
              <div style="flex: 1; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); border-radius: 12px; padding: 12px; text-align: center;">
                <div style="color: rgba(255,255,255,0.6); font-weight: 600; font-size: 11px; text-transform: uppercase; margin-bottom: 4px;">Risk Score</div>
                <div style="font-weight: 800; color: ${color}; font-size: 22px;">${score}</div>
              </div>
              <div style="flex: 1; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); border-radius: 12px; padding: 12px; text-align: center;">
                <div style="color: rgba(255,255,255,0.6); font-weight: 600; font-size: 11px; text-transform: uppercase; margin-bottom: 4px;">AI Confidence</div>
                <div style="font-weight: 800; color: #fff; font-size: 22px;">${displayConfidence}</div>
              </div>
            </div>
          ` : ''}
          <div style="color: rgba(255,255,255,0.8);">${summary}</div>
        </div>
        ${isScanned ? `
          <div style="display: flex; gap: 12px; margin-top: 24px;">
            <button id="fish-btn-back" style="flex: 1; padding: 12px; background: rgba(255,255,255,0.05); color: #fff; border: 1px solid rgba(255,255,255,0.1); border-radius: 10px; font-weight: 600; font-size: 14px; cursor: pointer; transition: all 0.2s;" onmouseover="this.style.background='rgba(255,255,255,0.1)'" onmouseout="this.style.background='rgba(255,255,255,0.05)'">Go Back</button>
            <button id="fish-btn-proceed" style="flex: 1; padding: 12px; background: linear-gradient(135deg, ${score >= 70 ? '#ef4444, #dc2626' : score >= 40 ? '#f59e0b, #d97706' : '#22c55e, #16a34a'}); color: #ffffff; border: none; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: pointer; transition: opacity 0.2s;" onmouseover="this.style.opacity='0.9'" onmouseout="this.style.opacity='1'">${urlToProceed ? 'Proceed Anyway' : 'Close'}</button>
          </div>
        ` : ''}
      </div>
    </div>
  `;
  modal.innerHTML = contentHtml;
  document.body.appendChild(modal);

  if (isScanned) {
    document.getElementById("fish-btn-back").addEventListener("click", () => {
      document.body.removeChild(modal);
      currentFishModal = null;
    });

    document.getElementById("fish-btn-proceed").addEventListener("click", () => {
      document.body.removeChild(modal);
      currentFishModal = null;
      if (urlToProceed) {
        window.open(urlToProceed, '_blank');
      }
    });
  }
}

/* ── Receive SHOW_ALERT from popup.js ── */
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "SHOW_ALERT") {
    showFishAlertModal(msg.score, msg.summary, null, msg.confidence);
    sendResponse({ ok: true });
  }
  return true;
});


/* ── Utility: Extract root domain (e.g. "example.com" from "sub.example.com") ── */
function getRootDomain(hostname) {
  const parts = hostname.split('.');
  // Handle country-code TLDs like .co.uk, .com.au
  const ccTLDs = ['co', 'com', 'org', 'net', 'gov', 'edu', 'ac', 'ne', 'or'];
  if (parts.length >= 3 && ccTLDs.includes(parts[parts.length - 2])) {
    return parts.slice(-3).join('.');
  }
  return parts.slice(-2).join('.');
}

/* ── Utility: Check if URL should be skipped from scanning ── */
function shouldSkipUrl(url, rawHref) {
  // Skip anchors, javascript, email, phone, data, blob
  const skipPrefixes = ['#', 'javascript:', 'mailto:', 'tel:', 'data:', 'blob:'];
  if (skipPrefixes.some(prefix => rawHref.startsWith(prefix) || url.startsWith(prefix))) {
    return true;
  }
  
  // Skip same root domain as current tab
  try {
    const urlHostname = new URL(url).hostname;
    const currentHostname = window.location.hostname;
    if (urlHostname === currentHostname) return true;
    if (getRootDomain(urlHostname) === getRootDomain(currentHostname)) return true;
  } catch {
    // Invalid URL — skip
    return true;
  }
  
  return false;
}

/* ── Intercept Link Clicks for Real-time URL Scanning ── */
document.addEventListener('click', async (e) => {
  let el = e.target;
  while (el && el.tagName !== 'A') {
    el = el.parentElement;
  }
  if (!el || !el.href) return;
  
  const url = el.href;
  const rawHref = el.getAttribute('href') || '';
  
  // 1. Skip #, javascript:, mailto:, tel:, data:, blob:
  if (rawHref.startsWith('#') || rawHref.startsWith('javascript:') ||
      rawHref.startsWith('mailto:') || rawHref.startsWith('tel:') ||
      rawHref.startsWith('data:') || rawHref.startsWith('blob:')) {
    return;
  }

  // 2. Scan only HTTP/HTTPS
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    return;
  }

  let linkHost, currHost;
  try {
    linkHost = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    currHost = window.location.hostname.replace(/^www\./, '').toLowerCase();
  } catch (err) {
    return;
  }

  // Shorteners to always scan
  const shorteners = ['bit.ly', 't.co', 'tinyurl.com', 'ow.ly'];
  const isShortener = shorteners.includes(linkHost);

  // Check if same root domain
  const isSameDomain = linkHost === currHost || linkHost.endsWith('.' + currHost) || currHost.endsWith('.' + linkHost);
  
  if (isSameDomain && !isShortener) {
    return; // Don't scan internal links
  }
  
  // Intercept the navigation!
  e.preventDefault();
  
  // Show loading modal
  showFishAlertModal("loading", "Please wait while FishNet analyzes the link...", url);

  // Send request
  try {
    chrome.runtime.sendMessage({ type: 'CHECK_URL', url: url }, (res) => {
      if (chrome.runtime.lastError) {
        showFishAlertModal(0, "Error connecting to FishNet backend.", url);
        return;
      }
      if (res && res.data) {
         const score = res.data.risk_score || res.data.score || 0;
         const confidenceNum = res.data.confidence;
         let confidenceStr = confidenceNum ? `${confidenceNum}%` : "High";

         let summary = res.data.explanation || res.data.summary || (score >= 40 ? "Suspicious link detected." : "Link appears safe.");
         let isCachedSafe = false;

         if (res.cached) {
            summary = "This domain has been flagged safe from your side based on previous FishNet URL scanning! You do not need to rescan it.";
            isCachedSafe = true;
         }

         showFishAlertModal(score, summary, url, confidenceStr, isCachedSafe);
      } else {
         showFishAlertModal(0, "Failed to analyze link.", url);
      }
    });
  } catch (err) {
    showFishAlertModal(0, "Extension error occurred.", url);
  }
}, true);

