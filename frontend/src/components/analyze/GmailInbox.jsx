import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Mail, RefreshCw, ChevronDown, ChevronUp, Zap,
  AlertCircle, Clock, Inbox, LogOut, CheckCircle, Loader2
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { fetchInbox } from '../../lib/gmail';
import UnsubscribeModal from './UnsubscribeModal';

/* ── helpers ── */
function formatDate(rawDate) {
  if (!rawDate) return '';
  try {
    const d = new Date(rawDate);
    const today = new Date();
    const isToday = d.toDateString() === today.toDateString();
    if (isToday) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  } catch { return rawDate; }
}

function senderName(from) {
  if (!from) return '?';
  const match = from.match(/^"?([^"<]+)"?\s*</);
  return match ? match[1].trim() : from.split('@')[0];
}

function avatarLetter(from) {
  const name = senderName(from);
  return name.charAt(0).toUpperCase();
}

const AVATAR_COLORS = [
  'bg-violet-600/20 text-blue-300',
  'bg-emerald-500/20 text-emerald-300',
  'bg-violet-500/20 text-violet-300',
  'bg-amber-500/20 text-amber-300',
  'bg-rose-500/20 text-rose-300',
  'bg-cyan-500/20 text-cyan-300',
];
function avatarColor(from) {
  let sum = 0;
  for (const c of (from ?? '')) sum += c.charCodeAt(0);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

/* ── Mail row ── */
function MailRow({ mail, onSelect, onAnalyze, selected }) {
  const letter = avatarLetter(mail.from);
  const color = avatarColor(mail.from);
  const [showUnsubscribeModal, setShowUnsubscribeModal] = useState(false);

  return (
    <>
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className={`border rounded-xl overflow-hidden transition-all ${
        selected ? 'border-accent/40 bg-accent/10' : 'border-border bg-panel hover:border-accent/30 hover:bg-panel/80'
      }`}
    >
      {/* ── collapsed header ── */}
      <button
        onClick={() => onSelect(selected ? null : mail.id)}
        className="w-full text-left px-4 py-3 flex items-center gap-3"
      >
        <span className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${color}`}>
          {letter}
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-text truncate">
              {senderName(mail.from)}
            </span>
            <span className="text-xs text-muted shrink-0 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {formatDate(mail.date)}
            </span>
          </div>
          <p className="text-sm text-text/90 font-medium truncate">{mail.subject}</p>
          <p className="text-xs text-muted truncate mt-0.5">{mail.snippet}</p>
        </div>
        <span className="text-muted shrink-0">
          {selected ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      {/* ── expanded body ── */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 border-t border-border">
              <div className="mt-3 text-xs text-muted space-y-1">
                <div><span className="font-semibold text-text/90">From:</span> {mail.from}</div>
                <div><span className="font-semibold text-text/90">Date:</span> {mail.date}</div>
              </div>
              <div className="mt-3 max-h-52 overflow-y-auto rounded-lg bg-bg border border-border p-3 text-xs text-text/85 font-mono whitespace-pre-wrap leading-relaxed">
                {mail.body || mail.snippet || '(no content)'}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => onAnalyze(mail)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white shadow-sm shadow-blue-200"
                  style={{ background: 'linear-gradient(135deg, #3b82f6, #6366f1)' }}
                >
                  <Zap className="w-3.5 h-3.5" />
                  Analyze This Email
                </motion.button>
                {mail.promotional && mail.unsubscribeLink && (
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setShowUnsubscribeModal(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white shadow-sm shadow-emerald-200"
                    style={{ background: 'linear-gradient(135deg, #10b981, #059669)' }}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Unsubscribe
                  </motion.button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
    <UnsubscribeModal
      open={showUnsubscribeModal}
      onClose={() => setShowUnsubscribeModal(false)}
      unsubscribeUrl={mail.unsubscribeLink}
    />
    </>
  );
}

/* ══════════════════════════════════════════════
   GmailInbox — main exported component
   ══════════════════════════════════════════════ */
export default function GmailInbox({ onAnalyzeEmail }) {
  const { gmailAccessToken, currentUser } = useAuth();

  const [mails, setMails] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const debounceRef = useRef(null);

  const isGoogle = currentUser?.providerData?.[0]?.providerId === 'google.com';

  /* ── load / search mails ── */
  const load = useCallback(async (q = '') => {
    if (!gmailAccessToken) return;
    setLoading(true);
    setError('');
    try {
      const data = await fetchInbox(gmailAccessToken, q, 20);
      setMails(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [gmailAccessToken]);

  /* ── initial load ── */
  useEffect(() => {
    if (gmailAccessToken) load('');
  }, [gmailAccessToken, load]);

  /* ── debounced search ── */
  function handleSearchChange(e) {
    const val = e.target.value;
    setQuery(val);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => load(val), 500);
  }

  /* ── not a Google user ── */
  if (!isGoogle || !gmailAccessToken) {
    return (
      <div className="mb-6 rounded-2xl border border-border bg-bg p-6 flex flex-col items-center justify-center text-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-accent/15 flex items-center justify-center">
          <Mail className="w-6 h-6 text-accent" />
        </div>
        <div>
          <p className="text-sm font-semibold text-text">Email Inbox Not Connected</p>
          <p className="text-xs text-muted mt-1 max-w-xs">
            Sign in with Google to fetch your recent emails and analyze them directly from here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-6 rounded-2xl border border-border bg-bg overflow-hidden">
      {/* ── header ── */}
      <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Inbox className="w-5 h-5 text-accent" />
          <span className="text-sm font-semibold text-text">
            {currentUser?.email}'s Inbox
          </span>
        </div>
        <button
          onClick={() => load(query)}
          disabled={loading}
          title="Refresh"
          className="p-1.5 rounded-lg text-muted hover:text-accent hover:bg-accent/10 transition-all disabled:opacity-40"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* ── search bar ── */}
      <div className="px-4 py-3 border-b border-border">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
          <input
            type="text"
            value={query}
            onChange={handleSearchChange}
            placeholder="Search emails (e.g. invoice, password reset…)"
            className="w-full pl-9 pr-4 py-2.5 text-sm rounded-xl border border-border bg-panel text-text placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent/50 transition-all"
          />
        </div>
      </div>

      {/* ── content ── */}
      <div className="p-4 max-h-[520px] overflow-y-auto space-y-2">
        {/* loading skeleton */}
        {loading && mails.length === 0 && (
          <div className="space-y-2">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-16 rounded-xl bg-panel animate-pulse" />
            ))}
          </div>
        )}

        {/* error */}
        {error && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-danger-light border border-danger/30 text-sm text-danger">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Couldn't load emails</p>
              <p className="text-xs mt-0.5 opacity-80">{error}</p>
              <p className="text-xs mt-1 opacity-60">
                Make sure Gmail API is enabled at <span className="underline">console.cloud.google.com/apis</span>
              </p>
            </div>
          </div>
        )}

        {/* mail list */}
        {!loading && !error && mails.length === 0 && (
          <div className="py-8 text-center text-sm text-muted">
            No emails found{query ? ` for "${query}"` : ''}.
          </div>
        )}

        <AnimatePresence>
          {mails.map((mail) => (
            <MailRow
              key={mail.id}
              mail={mail}
              selected={selectedId === mail.id}
              onSelect={setSelectedId}
              onAnalyze={(m) => {
                const content = `From: ${m.from}\nSubject: ${m.subject}\nDate: ${m.date}\n\n${m.body || m.snippet}`;
                onAnalyzeEmail(content);
              }}
            />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}


