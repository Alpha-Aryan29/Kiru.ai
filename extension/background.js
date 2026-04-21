/**
 * FishNet — Background Service Worker (Manifest V3)
 * Handles API calls from content.js and fires native browser notifications.
 */

// Local development (localhost backend on port 8000)
// For production, update to: https://your-ngrok-url.ngrok-free.dev
const APP_URL = 'http://localhost:5173';
const API_URL = 'http://localhost:8000/api/scan';

// The minimum risk score required to automatically send a WhatsApp alert
const WHATSAPP_RISK_THRESHOLD = 50;

// Must be absolute URL in MV3 service worker context
const ICON_URL = chrome.runtime.getURL('logo.png');

/* ── URL Shortener domains — always scan regardless of cache ── */
const URL_SHORTENERS = new Set([
  'bit.ly', 't.co', 'tinyurl.com', 'ow.ly',
  'goo.gl', 'is.gd', 'buff.ly', 'short.link',
  'rebrand.ly', 'cutt.ly', 'shorturl.at', 'rb.gy',
]);

/* ── In-memory cache: rootDomain → { result, timestamp } with 10-min TTL ── */
const urlScanCache = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

function getCachedResult(rootDomain) {
  const entry = urlScanCache.get(rootDomain);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    urlScanCache.delete(rootDomain);
    return null;
  }
  return entry.result;
}

function setCachedResult(rootDomain, result) {
  urlScanCache.set(rootDomain, { result, timestamp: Date.now() });
}

function getRootDomain(hostname) {
  const parts = hostname.split('.');
  const ccTLDs = ['co', 'com', 'org', 'net', 'gov', 'edu', 'ac', 'ne', 'or'];
  if (parts.length >= 3 && ccTLDs.includes(parts[parts.length - 2])) {
    return parts.slice(-3).join('.');
  }
  return parts.slice(-2).join('.');
}

function isUrlShortener(hostname) {
  return URL_SHORTENERS.has(hostname.toLowerCase()) ||
         URL_SHORTENERS.has(getRootDomain(hostname).toLowerCase());
}

// Track notifId → platform for click navigation
const pendingNotifs = new Map();

/* ── Notification click handlers (top-level, registered once) ── */
chrome.notifications.onClicked.addListener((id) => {
  if (!pendingNotifs.has(id)) return;
  const { platform } = pendingNotifs.get(id);
  const route = (platform === 'whatsapp' || platform === 'teams')
    ? '/analyze?type=general'
    : '/analyze?type=email';
  chrome.tabs.create({ url: APP_URL + route });
  chrome.notifications.clear(id);
  pendingNotifs.delete(id);
});

chrome.notifications.onButtonClicked.addListener((id, btnIdx) => {
  if (!pendingNotifs.has(id)) return;
  if (btnIdx === 0) {
    const { platform } = pendingNotifs.get(id);
    const route = (platform === 'whatsapp' || platform === 'teams')
      ? '/analyze?type=general'
      : '/analyze?type=email';
    chrome.tabs.create({ url: APP_URL + route });
  }
  chrome.notifications.clear(id);
  pendingNotifs.delete(id);
});

chrome.notifications.onClosed.addListener((id) => pendingNotifs.delete(id));

/* ── Core notification function ── */
function fireNotification({ riskScore, verdict, explanation, threatType, platform }) {
  const platformLabel = {
    gmail: 'Gmail', outlook: 'Outlook', whatsapp: 'WhatsApp',
    teams: 'Teams', yahoo: 'Yahoo Mail', generic: 'Web Page',
  }[platform] || 'Web Page';

  let title, urgency;
  if (riskScore < 40) {
    title = `✅ Safe — No threats detected`;
    urgency = 'safe';
  } else if (riskScore < 70) {
    title = `⚠️ Suspicious — ${threatType || 'Potential threat'}`;
    urgency = 'medium';
  } else {
    title = `🚨 Malicious — ${threatType || 'High threat'}`;
    urgency = 'high';
  }

  const bodyText = explanation
    ? explanation.substring(0, 120) + (explanation.length > 120 ? '…' : '')
    : urgency === 'safe'
      ? 'No phishing, malware, or AI threats found.'
      : `Risk Score: ${riskScore}/100 — verify before acting.`;

  const notifId = `Fish-${Date.now()}`;
  pendingNotifs.set(notifId, { platform, riskScore });
  setTimeout(() => pendingNotifs.delete(notifId), 60000);

  // IMPORTANT: iconUrl must be absolute chrome-extension:// URL in MV3
  chrome.notifications.create(notifId, {
    type: 'basic',
    iconUrl: ICON_URL,
    title,
    message: bodyText,
    contextMessage: `${platformLabel} • Risk ${riskScore}/100`,
    priority: urgency === 'high' ? 2 : 0,
    requireInteraction: urgency === 'high',
  }, (notifCreatedId) => {
    if (chrome.runtime.lastError) {
      console.error('[FishNet] Notification error:', chrome.runtime.lastError.message);
    } else {
      console.log(`[FishNet] Notification fired: ${title} (id=${notifCreatedId})`);
    }
  });
}

/* ── Local regex fallback scanner (used when API is unavailable) ── */
function localScan(content) {
  const text = (content || '').toLowerCase();

  const HIGH_RISK = [
    /password\s*[:=]\s*\S+/, /your\s+account\s+(has been|will be)\s+(suspend|terminat|clos)/i,
    /click\s+here\s+to\s+(verify|confirm|restore|unlock)/i,
    /urgent[:\-]?\s*(action|response|verify)/i,
    /select\s+\*\s+from|drop\s+table|union\s+select/i,         // SQL injection
    /ignore\s+previous\s+instructions|jailbreak|dan\s+mode/i,  // Prompt injection
    /(malware|ransomware|trojan|exploit|payload)\s+detected/i,
  ];

  const MED_RISK = [
    /verify\s+your\s+(account|email|identity)/i,
    /\b(login|sign.?in)\s+(attempt|failed|from\s+new\s+device)/i,
    /\b(bitcoin|crypto|wallet\s+address|send\s+\d+\s*(btc|eth|usdt))/i,
    /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/,    // raw IP address
    /http:\/\/\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/, // IP-based URL
    /(chatgpt|gpt-4|claude|llm|ai.generated)\s+(wrote|created|sent|help)/i,
  ];

  let score = 0;
  let signals = [];

  HIGH_RISK.forEach(r => {
    if (r.test(content)) { score += 30; signals.push(r.toString().substring(1, 30)); }
  });
  MED_RISK.forEach(r => {
    if (r.test(content)) { score += 15; signals.push(r.toString().substring(1, 30)); }
  });

  score = Math.min(score, 95);

  if (score >= 70) {
    return { risk_score: score, verdict: 'MALICIOUS', threat_type: 'High-Risk Content', explanation: `Local detection: ${signals.slice(0, 2).join(', ')}. AI analysis unavailable (rate limit).`, confidence: 60 };
  } else if (score >= 40) {
    return { risk_score: score, verdict: 'SUSPICIOUS', threat_type: 'Suspicious Patterns', explanation: `Local detection: ${signals.slice(0, 2).join(', ')}. AI analysis unavailable (rate limit).`, confidence: 50 };
  } else {
    return { risk_score: score, verdict: 'SAFE', threat_type: 'No threats detected', explanation: 'No obvious threat patterns found (AI analysis unavailable — rate limit reached).', confidence: 40 };
  }
}

/* ── Message listener ── */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'SCAN_REQUEST') {
    const { content, platform = 'generic' } = message;
    let responded = false;

    console.log(`[FishNet BG] Scan request from ${platform}, length: ${content?.length}`);

    // ── Enforce a strict 15-second cutoff for the extension ──
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      if (responded) return;
      console.warn(`[FishNet BG] Deep Analysis exceeded 15s cutoff. Triggering local fallback.`);
      controller.abort();
      
      const localResult = localScan(content);
      responded = true;
      sendResponse({ ok: true, data: localResult, is_fallback: true });

      if (platform !== 'generic') {
        fireNotification({
          riskScore: localResult.risk_score,
          verdict: localResult.verdict,
          explanation: `[LOCAL FALLBACK] Deep analysis timed out (15s). ${localResult.explanation}`,
          threatType: localResult.threat_type,
          platform,
        });
      }
    }, 15000);

    fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
      body: JSON.stringify({ input: content }),
      signal: controller.signal
    })
      .then(r => {
        if (!r.ok) throw new Error(`API returned ${r.status}`);
        return r.json();
      })
      .then(data => {
        clearTimeout(timeoutId);
        if (responded) return; // Cutoff already triggered
        responded = true;

        console.log('[FishNet BG] API Success:', data.verdict, 'score:', data.risk_score);
        sendResponse({ ok: true, data });

        if (platform !== 'generic') {
          fireNotification({
            riskScore: data.risk_score ?? 0,
            verdict: data.verdict ?? 'SAFE',
            explanation: data.explanation ?? '',
            threatType: data.threat_type ?? '',
            platform,
          });

          if ((data.risk_score ?? data.score ?? 0) >= WHATSAPP_RISK_THRESHOLD) {
            chrome.storage.local.get(['whatsappPhone'], (storage) => {
              const phone = storage.whatsappPhone;
              if (phone) {
                fetch('http://localhost:8000/api/whatsapp/notify', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    phone_number: phone,
                    report_message: `🚨 FISHNET CRITICAL ALERT 🚨\n\nA ${Math.round(data.risk_score ?? data.score ?? 0)}/100 risk threat was detected on ${platform}!\n\nThreat Type: ${data.threat_type || 'Unknown'}\nDetails: ${data.explanation || 'No summary provided.'}`
                  })
                }).catch(e => console.error("WhatsApp trigger failed", e));
              }
            });
          }
        }
      })
      .catch(err => {
        clearTimeout(timeoutId);
        if (responded) return;
        responded = true;

        console.error('[FishNet BG] API error:', err.message);
        const localResult = localScan(content);
        sendResponse({ ok: true, data: localResult, is_fallback: true });

        if (platform !== 'generic') {
          fireNotification({
            riskScore: localResult.risk_score,
            verdict: localResult.verdict,
            explanation: `[LOCAL FALLBACK] ${localResult.explanation}`,
            threatType: localResult.threat_type,
            platform,
          });
        }
      });

    return true; 
  }

  /* ── URL Cache (In-Memory Map) ── */
  // Cache scan results by root domain with a 10-minute TTL
  const domainCache = new Map();
  const CACHE_TTL_MS = 10 * 60 * 1000;

  if (message.type === 'CHECK_URL') {
    const urlStr = message.url;
    let hostname;
    try { hostname = new URL(urlStr).hostname; } catch (e) { hostname = urlStr; }

    chrome.storage.local.get("safeDomains", (storage) => {
      const safeDomains = storage.safeDomains || {};

      // If cached safe domain
      if (safeDomains[hostname]) {
        console.log(`[FishNet BG] Returning cached safe result for domain: ${hostname}`);
        sendResponse({ ok: true, cached: true, data: safeDomains[hostname] });
        return;
      }

      console.log(`[FishNet BG] Scanning new URL: ${urlStr}`);
      fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-Key': 'FishNet_secure_key_123', 'ngrok-skip-browser-warning': 'true' },
        body: JSON.stringify({ input: "URL: " + urlStr }),
      })
        .then(r => r.json())
        .then(data => {
          const score = data.risk_score || data.score || 0;
          // Cache if score indicates it's safe (< 40)
          if (score < 40) {
            safeDomains[hostname] = data;
            // Keep cache size reasonable
            const keys = Object.keys(safeDomains);
            if (keys.length > 500) { delete safeDomains[keys[0]]; }
            chrome.storage.local.set({ safeDomains: safeDomains });
          }

          // Trigger WhatsApp if score meets the threshold
          if (score >= WHATSAPP_RISK_THRESHOLD) {
            chrome.storage.local.get(['whatsappPhone'], (storage) => {
              const phone = storage.whatsappPhone;
              if (phone) {
                fetch('http://localhost:8000/api/whatsapp/notify', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    phone_number: phone,
                    report_message: `🚨 FISHNET CRITICAL ALERT 🚨\n\nA ${score}/100 risk malicious URL was detected!\n\nURL: ${urlStr}\n\nThreat Type: ${data.threat_type || 'Malicious Link'}\nDetails: ${data.explanation || 'No summary provided.'}\n\nPlease take immediate action.`
                  })
                }).catch(e => console.error("WhatsApp trigger failed", e));
              }
            });
          }

          sendResponse({ ok: true, cached: false, data });
        })
        .catch((e) => {
          console.error('[FishNet BG] Error scanning URL:', e);
          sendResponse({ ok: false });
        });
    });
    return true;
  }

  // Handle saving the user's phone number sent from the frontend
  if (message.type === 'SET_WHATSAPP') {
    if (message.phone) {
      chrome.storage.local.set({ whatsappPhone: message.phone }, () => {
        console.log("[FishNet BG] Saved WhatsApp number details from frontend.");
      });
    }
    sendResponse({ ok: true });
    return true;
  }

  if (message.type === 'ALLOW_URL') {
    chrome.storage.local.get("allowedUrls", (data) => {
      let urls = data.allowedUrls || [];
      const now = Date.now();
      urls = urls.filter(entry => (now - (entry.addedAt || 0)) < 24 * 60 * 60 * 1000);
      urls.push({ url: message.url, addedAt: now });
      if (urls.length > 50) urls.shift();
      chrome.storage.local.set({ allowedUrls: urls }, () => sendResponse({ ok: true }));
    });
    return true;
  }
});

/* ── Installed ── */
chrome.runtime.onInstalled.addListener(() => {
  console.log('[FishNet] Service worker installed. Monitoring ready.');
});
