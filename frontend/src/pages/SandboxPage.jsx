import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload, FlaskConical, AlertTriangle, CheckCircle, XCircle, Shield,
  Trash2, Loader2, Terminal, Globe, HardDrive, Cpu, Database, Activity,
  ChevronRight, ChevronDown, Info, Zap
} from 'lucide-react';
import { scanSandbox } from '../lib/api';

/* ─── Constants ─────────────────────────────────────────────────────────── */

const MAX_SIZE_MB = 15;

const CATEGORY_META = {
  process:    { label: 'Process',    Icon: Cpu,      color: 'text-orange-400',  bg: 'bg-orange-400/10' },
  network:    { label: 'Network',    Icon: Globe,     color: 'text-cyan-400',    bg: 'bg-cyan-400/10'   },
  filesystem: { label: 'Filesystem', Icon: HardDrive, color: 'text-violet-400',  bg: 'bg-violet-400/10' },
  registry:   { label: 'Registry',   Icon: Database,  color: 'text-yellow-400',  bg: 'bg-yellow-400/10' },
  memory:     { label: 'Memory',     Icon: Activity,  color: 'text-pink-400',    bg: 'bg-pink-400/10'   },
  system:     { label: 'System',     Icon: Terminal,  color: 'text-slate-400',   bg: 'bg-slate-400/10'  },
};

const SEVERITY_CLASSES = {
  critical: { badge: 'bg-red-500/20 text-red-400 border border-red-500/30',    dot: 'bg-red-500' },
  high:     { badge: 'bg-orange-500/20 text-orange-400 border border-orange-500/30', dot: 'bg-orange-500' },
  medium:   { badge: 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30', dot: 'bg-yellow-400' },
  low:      { badge: 'bg-slate-500/20 text-slate-400 border border-slate-500/30',    dot: 'bg-slate-400' },
};

const VERDICT_META = {
  HIGH:   { color: 'text-red-400',    bg: 'bg-red-500/10 border-red-500/30',    Icon: XCircle,      label: 'Malicious' },
  MEDIUM: { color: 'text-orange-400', bg: 'bg-orange-500/10 border-orange-500/30', Icon: AlertTriangle, label: 'Suspicious' },
  LOW:    { color: 'text-yellow-400', bg: 'bg-yellow-500/10 border-yellow-500/30', Icon: Shield,        label: 'Low Risk' },
  SAFE:   { color: 'text-green-400',  bg: 'bg-green-500/10 border-green-500/30',  Icon: CheckCircle,   label: 'Safe' },
};

/* ─── Sandbox Loading Animation ─────────────────────────────────────────── */

const SANDBOX_STEPS = [
  { icon: '📂', label: 'Opening file in isolated VM...' },
  { icon: '🔍', label: 'Running static analysis...' },
  { icon: '⚡', label: 'Injecting file into sandbox...' },
  { icon: '👁️', label: 'Observing process behavior...' },
  { icon: '🌐', label: 'Monitoring network calls...' },
  { icon: '💾', label: 'Inspecting filesystem writes...' },
  { icon: '🧩', label: 'Mapping MITRE ATT&CK tactics...' },
  { icon: '📊', label: 'Generating behavioral report...' },
];

function SandboxLoader() {
  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState([]);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentStep(prev => {
        if (prev < SANDBOX_STEPS.length - 1) {
          setCompletedSteps(c => [...c, prev]);
          return prev + 1;
        }
        return prev;
      });
    }, 800);
    return () => clearInterval(interval);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex flex-col items-center gap-6 py-8"
    >
      {/* Pulsing flask icon */}
      <div className="relative">
        <motion.div
          animate={{ scale: [1, 1.12, 1] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500/20 to-cyan-500/20 border border-violet-500/30 flex items-center justify-center"
        >
          <FlaskConical className="w-8 h-8 text-violet-400" />
        </motion.div>
        {/* Orbiting dot */}
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
          className="absolute inset-0"
        >
          <div className="absolute -top-1 left-1/2 w-2 h-2 rounded-full bg-cyan-400 -translate-x-1/2" />
        </motion.div>
      </div>

      <div className="text-center">
        <p className="text-lg font-semibold text-text">Sandboxing in Progress…</p>
        <p className="text-xs text-muted mt-1">Isolated Windows 10 VM · Safe to run</p>
      </div>

      {/* Step list */}
      <div className="w-full max-w-sm space-y-2">
        {SANDBOX_STEPS.map((step, i) => {
          const isDone    = completedSteps.includes(i);
          const isActive  = i === currentStep;
          const isPending = i > currentStep;
          return (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: isPending ? 0.3 : 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all ${
                isActive  ? 'bg-accent/10 border border-accent/30 text-accent' :
                isDone    ? 'text-green-400' :
                'text-muted'
              }`}
            >
              <span className="text-base leading-none">{step.icon}</span>
              <span className="flex-1">{step.label}</span>
              {isDone   && <CheckCircle className="w-4 h-4 text-green-400 shrink-0" />}
              {isActive && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}

/* ─── Behavior Event Row ─────────────────────────────────────────────────── */

function BehaviorEvent({ event, index }) {
  const [expanded, setExpanded] = useState(false);
  const meta     = CATEGORY_META[event.category] || CATEGORY_META.system;
  const sevClass = SEVERITY_CLASSES[event.severity] || SEVERITY_CLASSES.low;
  const CatIcon  = meta.Icon;

  const formatOffset = (ms) => {
    if (ms < 1000) return `+${ms}ms`;
    return `+${(ms / 1000).toFixed(1)}s`;
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.3 }}
      className={`rounded-xl border transition-all cursor-pointer ${
        event.risk_weight > 0
          ? 'border-border/50 bg-panel hover:border-accent/30'
          : 'border-border/30 bg-panel/50 hover:border-border/60'
      }`}
      onClick={() => setExpanded(e => !e)}
    >
      <div className="flex items-center gap-3 px-4 py-3">
        {/* Severity dot */}
        <div className={`w-2 h-2 rounded-full shrink-0 ${sevClass.dot}`} />

        {/* Category icon */}
        <div className={`w-7 h-7 rounded-lg ${meta.bg} flex items-center justify-center shrink-0`}>
          <CatIcon className={`w-3.5 h-3.5 ${meta.color}`} />
        </div>

        {/* Time */}
        <span className="text-[10px] font-mono text-muted shrink-0 w-12 text-right">
          {formatOffset(event.offset_ms)}
        </span>

        {/* Action */}
        <span className="text-sm font-medium text-text flex-1 min-w-0 truncate">
          {event.action}
        </span>

        {/* Risk badge */}
        {event.risk_weight > 0 && (
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md shrink-0 ${sevClass.badge}`}>
            {event.severity.toUpperCase()}
          </span>
        )}

        {/* Expand chevron */}
        {(event.detail || event.mitre_tactic || event.mitre_technique_id) && (
          expanded
            ? <ChevronDown className="w-3.5 h-3.5 text-muted shrink-0" />
            : <ChevronRight className="w-3.5 h-3.5 text-muted shrink-0" />
        )}
      </div>

      {/* Expanded detail */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-3 space-y-2 border-t border-border/30 pt-3">
              {event.detail && (
                <p className="text-xs font-mono text-muted leading-relaxed break-all">{event.detail}</p>
              )}
              {(event.mitre_tactic || event.mitre_technique_id) && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {event.mitre_tactic && (
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-violet-500/15 text-violet-400 border border-violet-500/20 font-mono">
                      {event.mitre_tactic.id} · {event.mitre_tactic.name}
                    </span>
                  )}
                  {event.mitre_technique_id && (
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-400 border border-cyan-500/20 font-mono">
                      {event.mitre_technique_id} · {event.mitre_technique_name}
                    </span>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/* ─── Results View ───────────────────────────────────────────────────────── */

function SandboxResults({ result, onReset }) {
  const vm = VERDICT_META[result.verdict] || VERDICT_META.SAFE;
  const VIcon = vm.Icon;
  const riskColor = result.risk_score >= 75 ? '#EF4444' : result.risk_score >= 50 ? '#F97316' : result.risk_score >= 25 ? '#EAB308' : '#22C55E';

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-5"
    >
      {/* ── Verdict Banner ── */}
      <div className={`rounded-2xl border p-5 ${vm.bg}`}>
        <div className="flex items-center gap-4">
          <VIcon className={`w-10 h-10 ${vm.color} shrink-0`} />
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline gap-2">
              <span className={`text-4xl font-black ${vm.color}`}>{result.risk_score}</span>
              <span className="text-sm text-muted">/ 100</span>
              <span className={`ml-2 text-sm font-bold ${vm.color}`}>{result.sandbox_verdict_label}</span>
            </div>
            <p className="text-xs text-muted mt-0.5 truncate">{result.filename} · {result.file_metadata?.file_type}</p>
          </div>
          <button
            onClick={onReset}
            className="px-3 py-2 border border-border rounded-lg text-xs text-muted hover:text-text hover:bg-panel transition-colors shrink-0"
          >
            New Simulation
          </button>
        </div>

        {/* Risk bar */}
        <div className="mt-4 space-y-1">
          <div className="flex justify-between text-[10px] text-muted">
            <span>Behavioral Risk Score</span>
            <span>Static Risk: {result.static_risk_score}/100</span>
          </div>
          <div className="h-2 rounded-full bg-bg overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${result.risk_score}%` }}
              transition={{ duration: 1, ease: 'easeOut', delay: 0.2 }}
              className="h-full rounded-full"
              style={{ background: `linear-gradient(90deg, ${riskColor}88, ${riskColor})` }}
            />
          </div>
        </div>
      </div>

      {/* ── Stats Row ── */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Total Events', value: result.behaviors_count, icon: Activity, color: 'text-accent' },
          { label: 'Suspicious', value: result.suspicious_behaviors_count, icon: AlertTriangle, color: 'text-orange-400' },
          { label: 'MITRE Tactics', value: result.top_tactics?.length || 0, icon: Zap, color: 'text-violet-400' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-panel rounded-xl border border-border/50 p-3 text-center">
            <Icon className={`w-5 h-5 ${color} mx-auto mb-1`} />
            <p className={`text-2xl font-black ${color}`}>{value}</p>
            <p className="text-[10px] text-muted mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* ── Sandbox Info ── */}
      <div className="bg-panel rounded-xl border border-border/50 px-4 py-3 flex items-center gap-3">
        <FlaskConical className="w-4 h-4 text-violet-400 shrink-0" />
        <div className="text-xs text-muted flex-1">
          <span className="font-medium text-text">{result.sandbox_os}</span> · {(result.sandbox_duration_ms / 1000).toFixed(0)}s observation window · {result.size_kb} KB file
        </div>
      </div>

      {/* ── Explanation ── */}
      {result.explanation && (
        <div className="bg-panel rounded-xl border border-border/50 p-4">
          <div className="flex items-center gap-2 mb-2">
            <Info className="w-4 h-4 text-accent shrink-0" />
            <h3 className="text-sm font-semibold text-text">Behavioral Analysis Summary</h3>
          </div>
          <p className="text-sm text-muted leading-relaxed">{result.explanation}</p>
        </div>
      )}

      {/* ── MITRE Tactics ── */}
      {result.top_tactics?.length > 0 && (
        <div className="bg-panel rounded-xl border border-border/50 p-4">
          <h3 className="text-sm font-semibold text-text mb-3">MITRE ATT&CK Tactics Observed</h3>
          <div className="flex flex-wrap gap-2">
            {result.top_tactics.map((t, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.06 }}
                className="text-xs px-3 py-1.5 rounded-lg bg-violet-500/10 border border-violet-500/25 text-violet-300"
              >
                <span className="font-mono text-[10px] text-violet-400">{t.id} · </span>
                <span className="font-medium">{t.name}</span>
                {t.technique_id && (
                  <span className="ml-1.5 text-[10px] font-mono text-violet-500">{t.technique_id}</span>
                )}
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* ── Behavior Timeline ── */}
      <div className="bg-panel rounded-xl border border-border/50 p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-text">Behavior Timeline</h3>
          <span className="text-[10px] text-muted font-mono">click any event to expand</span>
        </div>
        <div className="space-y-2">
          {result.timeline?.map((event, i) => (
            <BehaviorEvent key={i} event={event} index={i} />
          ))}
        </div>
      </div>

      {/* ── Static Signals ── */}
      {result.static_signals?.length > 0 && result.static_signals[0] !== 'No threats detected' && (
        <div className="bg-panel rounded-xl border border-border/50 p-4">
          <h3 className="text-sm font-semibold text-text mb-3">Static Analysis Signals</h3>
          <div className="space-y-1.5">
            {result.static_signals.map((s, i) => (
              <div key={i} className="flex items-start gap-2 text-xs">
                <AlertTriangle className="w-3.5 h-3.5 text-orange-400 shrink-0 mt-0.5" />
                <span className="text-muted">{s}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Recommendations ── */}
      {result.recommendations?.length > 0 && (
        <div className="bg-panel rounded-xl border border-border/50 p-4">
          <h3 className="text-sm font-semibold text-text mb-3">Recommendations</h3>
          <ul className="space-y-2">
            {result.recommendations.map((rec, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0 mt-1.5" />
                <span className="text-muted">{rec}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </motion.div>
  );
}

/* ─── Main Page ──────────────────────────────────────────────────────────── */

function SandboxPage() {
  const [file, setFile]         = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult]     = useState(null);
  const [error, setError]       = useState(null);
  const fileInputRef = useRef(null);

  function handleFileSelect(selectedFile) {
    if (!selectedFile) return;
    const sizeMB = selectedFile.size / (1024 * 1024);
    if (sizeMB > MAX_SIZE_MB) {
      setError(`File too large (${sizeMB.toFixed(1)} MB). Maximum is ${MAX_SIZE_MB} MB.`);
      return;
    }
    setFile(selectedFile);
    setError(null);
    setResult(null);
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.[0]) handleFileSelect(e.dataTransfer.files[0]);
  }

  async function handleSimulate() {
    if (!file) return;
    setIsLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await scanSandbox(file);
      setResult(response);
    } catch (err) {
      setError(err.message || 'Sandbox simulation failed.');
    } finally {
      setIsLoading(false);
    }
  }

  function handleReset() {
    setFile(null);
    setResult(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500/20 to-cyan-500/20 border border-violet-500/30 flex items-center justify-center">
            <FlaskConical className="w-4 h-4 text-violet-400" />
          </div>
          <h1 className="text-2xl font-bold text-text">Sandbox Simulation</h1>
        </div>
        <p className="text-sm text-muted mt-1.5 ml-10.5">
          Drop a file to simulate its runtime behavior in an isolated VM — see every process spawn, network call, registry write, and MITRE ATT&CK tactic it would trigger.
        </p>
      </div>

      {/* Upload zone — hidden when loading or showing results */}
      <AnimatePresence>
        {!isLoading && !result && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`relative border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all ${
              dragOver
                ? 'border-violet-500 bg-violet-500/5'
                : file
                  ? 'border-green-400/50 bg-green-400/5'
                  : 'border-border/50 hover:border-violet-500/40 hover:bg-panel/50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(e) => handleFileSelect(e.target.files[0])}
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.7z,.jpg,.jpeg,.png,.gif,.webp,.exe,.bat,.ps1,.vbs,.hta,.dll,.docm,.xlsm,.pptm"
            />

            {/* Animated flask decoration */}
            <motion.div
              animate={dragOver ? { scale: 1.1, rotate: -5 } : { scale: 1, rotate: 0 }}
              className="inline-flex mb-4"
            >
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-colors ${
                file
                  ? 'bg-green-400/10 text-green-400'
                  : 'bg-violet-500/10 text-violet-400'
              }`}>
                {file ? <CheckCircle className="w-8 h-8" /> : <FlaskConical className="w-8 h-8" />}
              </div>
            </motion.div>

            {file ? (
              <>
                <p className="text-lg font-semibold text-text">{file.name}</p>
                <p className="text-sm text-muted mt-1">{(file.size / 1024).toFixed(1)} KB · Ready to simulate</p>
              </>
            ) : (
              <>
                <p className="text-lg font-semibold text-text">Drop any file here to sandbox it</p>
                <p className="text-sm text-muted mt-1">PDF · DOCX · XLSX · ZIP · EXE · PS1 · Images · Max {MAX_SIZE_MB} MB</p>
              </>
            )}

            {/* Danger label for executables */}
            {file && /\.(exe|bat|ps1|vbs|dll|hta|cmd|scr)$/i.test(file.name) && (
              <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20">
                <span className="text-xs text-red-400 font-medium">⚠️ Executable file — simulation only, no code executed</span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Error */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-start gap-3"
          >
            <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <p className="text-sm text-red-400">{error}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Action buttons */}
      <AnimatePresence>
        {!isLoading && !result && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex gap-3"
          >
            <button
              onClick={handleSimulate}
              disabled={!file || isLoading}
              className="flex-1 py-3 rounded-xl font-semibold text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              style={{ background: file ? 'linear-gradient(135deg, #7C3AED, #06B6D4)' : undefined, backgroundColor: file ? undefined : '#374151' }}
            >
              <FlaskConical className="w-5 h-5" />
              Run Sandbox Simulation
            </button>
            {file && (
              <button
                onClick={handleReset}
                className="px-4 py-3 border border-border rounded-xl text-muted hover:text-text hover:bg-panel transition-colors"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Loading state */}
      <AnimatePresence>
        {isLoading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="bg-panel rounded-2xl border border-border/50 p-6"
          >
            <SandboxLoader />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Results */}
      <AnimatePresence>
        {result && !isLoading && (
          <SandboxResults result={result} onReset={handleReset} />
        )}
      </AnimatePresence>
    </div>
  );
}

export default SandboxPage;
