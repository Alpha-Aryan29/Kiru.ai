import { useState, useEffect, lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { LuScanSearch as ScanSearch } from 'react-icons/lu';
import StatsOverview from '../components/dashboard/StatsOverview';
import RecentIncidents from '../components/dashboard/RecentIncidents';
import { transformIncident } from '../lib/api';
import { getIncidents } from '../lib/firestore';
import { useAuth } from '../context/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import { LuPhone as Phone, LuSend as Send, LuDownload as Download } from 'react-icons/lu';
import { generateSummaryPDF } from '../lib/pdfGenerator';

const DashboardCharts = lazy(() => import('../components/dashboard/DashboardCharts'));

const EMPTY_STATS = {
  threatsToday: 0,
  highRisk: 0,
  mediumRisk: 0,
  lowRisk: 0,
  blockedToday: 0,
  pendingReview: 0,
};

function WhatsAppPromptModal({ isOpen, onClose }) {
  const [phone, setPhone] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (phone.trim()) {
      localStorage.setItem('fishnet_whatsapp_number', phone.trim());
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-bg rounded-2xl w-full max-w-md p-6 shadow-xl border border-border"
      >
        <div className="flex justify-center mb-4">
          <div className="w-12 h-12 rounded-full bg-accent/10 flex items-center justify-center text-accent">
            <Phone className="w-6 h-6" />
          </div>
        </div>
        <h2 className="text-xl font-bold text-center text-text mb-2">WhatsApp Alerts Setup</h2>
        <p className="text-sm text-muted text-center mb-6">
          FishNet automatically sends a WhatsApp alert whenever a severe 100% risk threat is detected. Please enter your mobile number to continue.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-text mb-1.5 uppercase tracking-wider">Mobile Number</label>
            <div className="relative">
              <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1234567890"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-border bg-bg/50 text-sm text-text placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent transition-all"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl text-sm font-semibold text-white bg-accent hover:bg-accent/90 transition-all flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" />
            Enable WhatsApp Alerts
          </button>
        </form>
      </motion.div>
    </div>
  );
}

function DashboardPage() {
  const { currentUser } = useAuth();
  const [showWhatsAppPrompt, setShowWhatsAppPrompt] = useState(false);
  const [incidents, setIncidents] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!localStorage.getItem('fishnet_whatsapp_number')) {
      setShowWhatsAppPrompt(true);
    }

    async function fetchData() {
      if (!currentUser) {
        setIncidents([]);
        setStats(EMPTY_STATS);
        setIsLoading(false);
        return;
      }

      try {
        setError(null);
        const data = await getIncidents(currentUser.uid, 50);
        const transformed = data.map(transformIncident);
        setIncidents(transformed);

        const today = new Date().toDateString();
        const todayIncidents = transformed.filter(
          (inc) => new Date(inc.timestamp).toDateString() === today
        );

        setStats({
          threatsToday: todayIncidents.length,
          highRisk: todayIncidents.filter((inc) => inc.risk >= 70).length,
          mediumRisk: todayIncidents.filter((inc) => inc.risk >= 40 && inc.risk < 70).length,
          lowRisk: todayIncidents.filter((inc) => inc.risk < 40).length,
          blockedToday: todayIncidents.filter((inc) => inc.status === 'blocked' || inc.status === 'quarantined').length,
          pendingReview: todayIncidents.filter((inc) => inc.status === 'flagged').length,
        });
      } catch (err) {
        setError(err.message || 'Failed to fetch dashboard data');
        console.error('Failed to fetch dashboard data:', err);
      } finally {
        setIsLoading(false);
      }
    }

    fetchData();
  }, [currentUser]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-text">Dashboard</h1>
          <p className="text-sm text-muted mt-0.5">Threat detection overview</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => generateSummaryPDF(stats, incidents)}
            className="flex items-center gap-2 px-4 py-2.5 bg-panel border border-border text-text text-sm font-semibold rounded-lg hover:bg-bg transition-colors"
          >
            <Download className="w-4 h-4" />
            Summary PDF
          </button>
          <Link
            to="/analyze"
            className="flex items-center gap-2 px-4 py-2.5 bg-accent text-white text-sm font-semibold rounded-lg hover:bg-accent/90 transition-colors no-underline"
          >
            <ScanSearch className="w-4 h-4" />
            Analyze Input
          </Link>
        </div>
      </div>

      {/* Stats */}
      <StatsOverview stats={stats} isLoading={isLoading} />

      {/* Visual Charts */}
      <Suspense fallback={<div className="bg-bg rounded-xl border border-border p-6" />}>
        <DashboardCharts stats={stats} incidents={incidents} />
      </Suspense>

      {/* Error state */}
      {error && (
        <div className="bg-danger-light rounded-xl border border-danger/20 p-5">
          <p className="text-sm text-danger font-medium">Could not load dashboard data</p>
          <p className="text-sm text-danger/80 mt-1">{error}</p>
        </div>
      )}

      {/* Recent incidents */}
      {isLoading ? (
        <div className="bg-bg rounded-xl border border-border p-10 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-3 border-accent/20 border-t-accent rounded-full animate-spin" />
          <p className="text-sm text-muted">Loading incidents...</p>
        </div>
      ) : (
        <RecentIncidents incidents={incidents.slice(0, 5)} />
      )}

      {/* WhatsApp Compulsory Prompt */}
      <AnimatePresence>
        {showWhatsAppPrompt && (
          <WhatsAppPromptModal 
            isOpen={showWhatsAppPrompt} 
            onClose={() => setShowWhatsAppPrompt(false)} 
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export default DashboardPage;


