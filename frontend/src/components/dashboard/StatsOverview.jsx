import { ShieldAlert, ShieldCheck, AlertTriangle, Ban, Clock } from 'lucide-react';
import Tooltip from '../shared/Tooltip';

const STAT_CARDS = [
  { key: 'threatsToday', label: 'Threats Today', icon: ShieldAlert, color: 'text-danger', bg: 'bg-danger-light', tip: 'Total number of scans containing any risk today' },
  { key: 'highRisk', label: 'High Risk', icon: AlertTriangle, color: 'text-danger', bg: 'bg-danger-light', tip: 'Threats that triggered a massive risk score (≥70)' },
  { key: 'mediumRisk', label: 'Medium Risk', icon: ShieldCheck, color: 'text-warning', bg: 'bg-warning-light', tip: 'Elevated risks that require review (40–69)' },
  { key: 'blockedToday', label: 'Blocked', icon: Ban, color: 'text-success', bg: 'bg-success-light', tip: 'Automated remediation blocks implemented today' },
  { key: 'pendingReview', label: 'Pending Review', icon: Clock, color: 'text-accent', bg: 'bg-accent-light', tip: 'Incidents requiring manual analyst triage' },
];

function StatsOverview({ stats, isLoading = false }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3" role="region" aria-label="Threat statistics">
      {STAT_CARDS.map(({ key, label, icon: Icon, color, bg, tip }) => (
        <Tooltip key={key} content={tip} position="bottom" width="w-48" className="w-full">
          <div
            className="bg-bg rounded-xl border border-border p-4 flex flex-col items-start gap-2 w-full transition-transform hover:scale-105"
          >
            <div className={`w-8 h-8 rounded-lg ${bg} flex items-center justify-center`}>
              <Icon className={`w-4 h-4 ${color}`} />
            </div>
            <div>
              {isLoading ? (
                <div className="w-8 h-6 bg-panel rounded animate-pulse" />
              ) : (
                <p className="text-2xl font-bold text-text leading-none">{stats[key] ?? 0}</p>
              )}
              <p className="text-xs text-muted mt-1">{label}</p>
            </div>
          </div>
        </Tooltip>
      ))}
    </div>
  );
}

export default StatsOverview;


