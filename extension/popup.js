/**
 * FishNet — Popup Script
 * Controls the extension popup UI. Merge of Dashboard logic & Manual Scan logic.
 * v2: Added Campaign Intelligence card — shown when a scan matches an active campaign.
 */

const API_BASE = "http://localhost:8000";
const API_URL = API_BASE + "/api/scan";
const APP_URL = "http://localhost:5173";

document.addEventListener("DOMContentLoaded", async () => {
  const toggleBtn   = document.getElementById("toggleBtn");
  const statusText  = document.getElementById("statusText");
  const apiStatus   = document.getElementById("apiStatus");
  const scanBtn     = document.getElementById("scanBtn");
  const loaderMsg   = document.getElementById("loaderMsg");
  const resultCard  = document.getElementById("resultCard");
  const errorMsg    = document.getElementById("errorMsg");

  const verdictBadge   = document.getElementById("verdictBadge");
  const riskScore      = document.getElementById("riskScore");
  const explanationText = document.getElementById("explanationText");

  // Campaign card elements
  const campaignCard      = document.getElementById("campaignCard");
  const campaignCount     = document.getElementById("campaignCount");
  const campaignId        = document.getElementById("campaignId");
  const campaignStage     = document.getElementById("campaignStage");
  const campaignChain     = document.getElementById("campaignChain");
  const campaignFirstSeen = document.getElementById("campaignFirstSeen");
  const campaignScans     = document.getElementById("campaignScans");
  const campaignRisk      = document.getElementById("campaignRisk");
  const campaignLastSeen  = document.getElementById("campaignLastSeen");
  const campaignSignals   = document.getElementById("campaignSignals");
  const campaignViewLink  = document.getElementById("campaignViewLink");

  // ── Load protection state ──
  const storage = await chrome.storage.local.get("protectionEnabled");
  let enabled = storage.protectionEnabled !== false;
  updateToggleUI(enabled);

  // ── Toggle protection ──
  toggleBtn.addEventListener("click", async () => {
    enabled = !enabled;
    await chrome.storage.local.set({ protectionEnabled: enabled });
    updateToggleUI(enabled);
  });

  function updateToggleUI(isEnabled) {
    if (isEnabled) {
      toggleBtn.textContent = "🛡️ Protection Active";
      toggleBtn.className = "toggle-btn active";
      statusText.textContent = "Active";
      statusText.className = "status-value status-active";
    } else {
      toggleBtn.textContent = "⚠️ Protection Disabled";
      toggleBtn.className = "toggle-btn inactive";
      statusText.textContent = "Disabled";
      statusText.className = "status-value status-inactive";
    }
  }

  // ── Check API health ──
  try {
    const response = await fetch(`${API_BASE}/api/health`, {
      signal: AbortSignal.timeout(3000),
    });
    if (response.ok) {
      apiStatus.textContent = "Connected";
      apiStatus.className = "status-value status-active";
    } else {
      apiStatus.textContent = "Error";
      apiStatus.className = "status-value status-inactive";
    }
  } catch {
    apiStatus.textContent = "Offline";
    apiStatus.className = "status-value status-inactive";
  }

  // ── Load stats ──
  try {
    const response = await fetch(`${API_BASE}/api/incidents?limit=100`, {
      signal: AbortSignal.timeout(3000),
    });
    if (response.ok) {
      const incidents = await response.json();
      const todayDate = new Date().toDateString();
      let todayCount = 0, highCount = 0, mediumCount = 0;

      for (const i of incidents) {
        if (new Date(i.timestamp).toDateString() === todayDate) todayCount++;
        if (i.verdict === 'high_risk' || i.verdict === 'malicious' || i.risk_score >= 70) {
          highCount++;
        } else if (i.verdict === 'medium_risk' || i.verdict === 'suspicious' || (i.risk_score >= 40 && i.risk_score < 70)) {
          mediumCount++;
        }
      }

      document.getElementById("totalThreats").textContent = incidents.length;
      document.getElementById("todayThreats").textContent = todayCount;
      document.getElementById("highRisk").textContent = highCount;
      document.getElementById("mediumRisk").textContent = mediumCount;
    }
  } catch (err) {
    // Stats unavailable — silently fail
  }

  // ── Load campaigns on popup open (background check) ──
  loadCampaigns();

  // ── Content Detection Logic ──
  let detectedType = null;
  let detectedContent = null;

  async function runDetection() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) return;
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: detectPageContent
      });
      const res = results[0]?.result;
      if (res) {
        detectedType = res.type;
        detectedContent = res.content;
      }
    } catch (e) {
      console.warn("Detection failed:", e);
    }
  }

  runDetection();

  // ── Scan Functionality ──
  scanBtn.addEventListener("click", async () => {
    scanBtn.disabled = true;
    loaderMsg.classList.remove("hidden");
    resultCard.classList.add("hidden");
    campaignCard.classList.add("hidden");
    errorMsg.classList.add("hidden");

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) throw new Error("Could not access active tab");

      if (!detectedType) {
        const results = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: detectPageContent
        });
        const res = results[0]?.result;
        if (res) {
          detectedType = res.type;
          detectedContent = res.content;
        }
      }

      let response;
      if (detectedType === "email") {
        response = await fetch(`${API_URL}/typed`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input_type: "email", content: detectedContent }),
        });
      } else {
        response = await fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input: detectedContent }),
        });
      }

      if (!response.ok) throw new Error(`Server returned ${response.status}`);

      const data = await response.json();

      const s = Math.round(data.risk_score ?? data.score ?? 0);
      const summary = data.explanation || data.summary || "Manual scan completed.";

      // Show result card
      verdictBadge.textContent = s >= 70 ? "⚠ High Risk" : s >= 40 ? "⚡ Suspicious" : "✓ Safe";
      verdictBadge.className = "verdict-badge " + (s >= 70 ? "verdict-high" : s >= 40 ? "verdict-medium" : "verdict-safe");
      riskScore.textContent = s;
      explanationText.textContent = summary;
      resultCard.classList.remove("hidden");

      // ── Campaign Intelligence ── check after scan result is shown
      await loadCampaigns(data.threat_type || null, s);

      // Send alert to page as well
      const confNum = data.confidence;
      let confidenceStr = confNum > 0.85 || s > 80 ? "99%" : confNum > 0.6 || s > 50 ? "80%" : "High";

      chrome.tabs.sendMessage(tab.id, {
        type: "SHOW_ALERT",
        score: s,
        summary: summary,
        confidence: confidenceStr
      }, (resp) => {
        if (chrome.runtime.lastError || !resp) {
          // Popup stays open, no fallback alert needed since we show the card
        }
      });

    } catch (err) {
      console.error(err);
      errorMsg.textContent = "⚠️ " + err.message + " — Ensure FishNet backend is running.";
      errorMsg.classList.remove("hidden");
    } finally {
      loaderMsg.classList.add("hidden");
      scanBtn.disabled = false;
    }
  });

  // ── Campaign Intelligence Loader ──────────────────────────────────────────

  /**
   * Fetch active campaigns from the local endpoint.
   * If threatType is provided, try to match the top campaign to the current scan's threat.
   * Always shows the highest-risk active campaign when risk >= 40.
   */
  async function loadCampaigns(threatType = null, currentRisk = 0) {
    try {
      const res = await fetch(`${API_BASE}/api/campaigns/local?limit=5&min_risk=30`, {
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return;

      const data = await res.json();
      const campaigns = data.campaigns || [];

      if (campaigns.length === 0) return;

      // Pick best campaign to show:
      // 1. If threatType matches, prefer that campaign
      // 2. Otherwise, show the highest-risk one (if any are active and risky)
      let best = null;

      if (threatType) {
        const normType = threatType.toLowerCase().replace(/[_\s]+/g, " ");
        best = campaigns.find(c =>
          c.threat_type && c.threat_type.toLowerCase().replace(/[_\s]+/g, " ").includes(normType.split(" ")[0])
        );
      }

      if (!best) {
        // Only auto-show if current page scan had risk >= 40, or if any campaign is escalating
        const hasEscalating = campaigns.some(c => c.stage === "Escalating" || c.stage === "Active — Recent");
        if (currentRisk >= 40 || hasEscalating) {
          best = campaigns[0]; // highest risk campaign
        }
      }

      if (!best) return;

      renderCampaignCard(best, campaigns.length);

    } catch (err) {
      // Campaign data unavailable — silently ignore
    }
  }

  function renderCampaignCard(campaign, totalCount) {
    // Count badge
    campaignCount.textContent = totalCount > 1 ? `+${totalCount - 1} more` : "";
    campaignCount.style.display = totalCount > 1 ? "inline-block" : "none";

    // Campaign ID (shorten for display)
    campaignId.textContent = "#" + campaign.campaign_id.replace("camp_", "").toUpperCase().slice(0, 8);

    // Stage pill
    const stageColors = {
      "Escalating":     "campaign-stage--escalating",
      "Active — Recent":"campaign-stage--active",
      "Active":         "campaign-stage--active",
      "Large Campaign": "campaign-stage--large",
      "Observed":       "campaign-stage--observed",
    };
    campaignStage.textContent = campaign.stage;
    campaignStage.className = "campaign-stage-pill " + (stageColors[campaign.stage] || "campaign-stage--observed");

    // Attack chain
    campaignChain.textContent = campaign.attack_chain || campaign.threat_type || "Unknown";

    // Meta grid
    campaignFirstSeen.textContent = campaign.first_seen_rel || "—";
    campaignScans.textContent = campaign.scan_count;
    campaignRisk.textContent = Math.round(campaign.avg_risk_score) + "/100";
    campaignLastSeen.textContent = campaign.last_seen_rel || "—";

    // Signal chips
    campaignSignals.innerHTML = "";
    if (campaign.top_signals && campaign.top_signals.length > 0) {
      campaign.top_signals.slice(0, 4).forEach(sig => {
        const chip = document.createElement("span");
        chip.className = "campaign-signal-chip";
        chip.textContent = sig.length > 30 ? sig.slice(0, 28) + "…" : sig;
        campaignSignals.appendChild(chip);
      });
    }

    // View link
    campaignViewLink.href = `${APP_URL}/incidents`;

    // Animate in
    campaignCard.classList.remove("hidden");
    requestAnimationFrame(() => {
      campaignCard.style.opacity = "0";
      campaignCard.style.transform = "translateY(8px)";
      requestAnimationFrame(() => {
        campaignCard.style.transition = "opacity 0.35s ease, transform 0.35s ease";
        campaignCard.style.opacity = "1";
        campaignCard.style.transform = "translateY(0)";
      });
    });
  }

  /* ── DOM Injection Function ── */
  function detectPageContent() {
    const result = { type: 'general', content: '', imageCount: 0, imageUrl: '', emailSignals: 0 };
    const bodyText = document.body.innerText || '';

    // Email detection
    const emailPatterns = [
      /\bFrom:\s*[\w.+-]+@[\w.-]+\.\w+/i,
      /\bTo:\s*[\w.+-]+@[\w.-]+\.\w+/i,
      /\bSubject:\s*.{3,}/i,
      /\bReply-To:\s*[\w.+-]+@[\w.-]+\.\w+/i,
      /\bDate:\s+\w+,\s+\d{1,2}\s+\w+\s+\d{4}/i,
    ];
    const emailSignals = emailPatterns.filter(p => p.test(bodyText)).length;
    const isEmailPage = emailSignals >= 2 || document.querySelector('[data-message-id]');

    if (isEmailPage) {
      result.type = 'email';
      const emailBody = document.querySelector('.ii.gt') || document.querySelector('.ReadMsgBody') || document.body;
      result.content = `URL: ${window.location.href}\n\nEMAIL CONTENT:\n${emailBody.innerText.substring(0, 4000)}`;
      return result;
    }

    // Image detection
    const images = Array.from(document.querySelectorAll('img'))
      .filter(img => img.naturalWidth >= 100 && img.naturalHeight >= 100 && img.src && !img.src.startsWith('data:image/svg'))
      .sort((a, b) => (b.naturalWidth * b.naturalHeight) - (a.naturalWidth * a.naturalHeight));

    if (images.length > 0) {
      result.type = 'image';
      result.content = `IMAGE URL: ${images[0].src}\nPAGE URL: ${window.location.href}\n\nPage context:\n${bodyText.substring(0, 1000)}`;
      return result;
    }

    result.content = `URL: ${window.location.href}\n\nPAGE CONTENT:\n${bodyText.substring(0, 5000)}`;
    return result;
  }
});
