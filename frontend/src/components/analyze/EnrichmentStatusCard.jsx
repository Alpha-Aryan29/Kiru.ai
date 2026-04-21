import { Clock3, CheckCircle2, AlertTriangle, Ban, Link2, Route, Flag } from 'lucide-react';

function getStatusMeta(status) {
  const map = {
    pending: {
      label: 'Analyzing Redirect Chain',
      icon: Clock3,
      badge: 'bg-warning-light text-warning border-warning/30',
      description: 'Checking short links, following redirects, and inspecting landing-page risk signals.',
    },
    complete: {
      label: 'Link Analysis Complete',
      icon: CheckCircle2,
      badge: 'bg-success-light text-success border-success/30',
      description: 'Redirect path and page-level threat verdict are available below.',
    },
    failed: {
      label: 'Link Analysis Failed',
      icon: AlertTriangle,
      badge: 'bg-danger-light text-danger border-danger/30',
      description: 'The link scanner could not finish. You can still rely on the base threat scan result.',
    },
    skipped: {
      label: 'No Link Analysis Needed',
      icon: Ban,
      badge: 'bg-panel text-muted border-border',
      description: 'No eligible URL was found in this input, so redirect-chain analysis was skipped.',
    },
    none: {
      label: 'Queued for Link Analysis',
      icon: Clock3,
      badge: 'bg-panel text-muted border-border',
      description: 'The scan result is ready. Background URL enrichment is starting now.',
    },
  };

  return map[status] || map.none;
}

function formatRisk(score) {
  if (typeof score !== 'number') return 'N/A';
  return `${Math.round(score)}/100`;
}

function EnrichmentStatusCard({ statusData, isPolling, error }) {
  if (!statusData && !error && !isPolling) return null;

  const status = statusData?.enrichment_status || (isPolling ? 'pending' : 'none');
  const meta = getStatusMeta(status);
  const StatusIcon = meta.icon;
  const pageVerdict = statusData?.page_content_verdict || 'N/A';
  const redirectChain = statusData?.redirect_chain || [];
  const signals = statusData?.page_content_signals || [];

  return (
    <section className="mb-6 rounded-xl border border-border bg-panel/40 p-4" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-text">Link Enrichment and Short URL Analysis</h3>
          <p className="mt-1 text-xs text-muted">{meta.description}</p>
        </div>
        <div className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${meta.badge}`}>
          <StatusIcon className="h-3.5 w-3.5" />
          <span>{meta.label}</span>
        </div>
      </div>

      {error && (
        <div className="mt-3 rounded-lg border border-danger/30 bg-danger-light px-3 py-2 text-xs text-danger">
          {error}
        </div>
      )}

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-border bg-bg px-3 py-2">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
            <Link2 className="h-3.5 w-3.5" />
            Source URL
          </p>
          <p className="mt-1 break-all text-sm text-text">{statusData?.enrichment_url || 'Not available'}</p>
        </div>

        <div className="rounded-lg border border-border bg-bg px-3 py-2">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
            <Flag className="h-3.5 w-3.5" />
            Landing Page Verdict
          </p>
          <p className="mt-1 text-sm text-text">{pageVerdict}</p>
          <p className="text-xs text-muted">Risk: {formatRisk(statusData?.page_risk_score)}</p>
        </div>
      </div>

      {(statusData?.final_url || redirectChain.length > 0) && (
        <div className="mt-4 space-y-3">
          <div className="rounded-lg border border-border bg-bg px-3 py-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Final URL</p>
            <p className="mt-1 break-all text-sm text-text">{statusData?.final_url || 'Not available'}</p>
          </div>

          {redirectChain.length > 0 && (
            <div className="rounded-lg border border-border bg-bg px-3 py-2">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                <Route className="h-3.5 w-3.5" />
                Redirect Chain ({redirectChain.length} hop{redirectChain.length > 1 ? 's' : ''})
              </p>
              <div className="mt-2 space-y-1.5">
                {redirectChain.map((url, index) => (
                  <p key={`${url}-${index}`} className="break-all text-xs text-text/90">
                    <span className="mr-1 text-muted">{index + 1}.</span>
                    {url}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {signals.length > 0 && (
        <div className="mt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Page Signals</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {signals.slice(0, 6).map((signal, index) => (
              <span
                key={`${signal}-${index}`}
                className="rounded-full border border-border bg-bg px-2.5 py-1 text-xs text-text"
              >
                {signal}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export default EnrichmentStatusCard;
