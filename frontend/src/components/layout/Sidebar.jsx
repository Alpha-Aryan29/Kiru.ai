import { useState, useEffect, useRef } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { API_ORIGIN } from '../../lib/env';
import {
  LayoutDashboard,
  ScanSearch,
  ShieldAlert,
  Settings,
  PanelLeftClose,
  PanelLeft,
  LogOut,
  Mail,
  Link as LinkIcon,
  MessageSquare,
  Image,
  Film,
  Mic,
  FileText,
  Bot,
  Zap,
  Phone,
  CheckCircle2,
  Info,
  FlaskConical,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSubscription } from '../../context/SubscriptionContext';
import Tooltip from '../shared/Tooltip';

const NAV_ITEMS = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  {
    to: '/analyze',
    icon: ScanSearch,
    label: 'Analyze',
    subItems: [
      { to: '/analyze?type=email', label: 'Email', icon: Mail },
      { to: '/analyze?type=general', label: 'General Input', icon: ScanSearch },
      { to: '/analyze?type=deepfake', label: 'Deepfake Media', icon: Image },
    ]
  },
  { to: '/sandbox', icon: FlaskConical, label: 'Sandbox' },
  { to: '/incidents', icon: ShieldAlert, label: 'Incidents' },
];

function WhatsAppWidget({ collapsed }) {
  const [phone, setPhone] = useState('');
  const [savedPhone, setSavedPhone] = useState('');
  const [editing, setEditing] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);
  const [step, setStep] = useState('idle'); // idle | join_prompt | verifying | verified
  const [sandboxInfo, setSandboxInfo] = useState({ whatsapp_link: '', sandbox_keyword: '' });

  useEffect(() => {
    const stored = localStorage.getItem('fishnet_whatsapp_number') || '';
    const isVerified = localStorage.getItem('fishnet_whatsapp_verified') === 'true';
    setSavedPhone(stored);
    if (stored && isVerified) setStep('verified');
    else if (stored) setStep('join_prompt');

    // Fetch sandbox info
    fetch(`${API_ORIGIN}/api/whatsapp/sandbox-info`, {
      headers: {
        'ngrok-skip-browser-warning': 'true'
      }
    })
      .then(res => res.json())
      .then(data => setSandboxInfo(data))
      .catch(console.error);
  }, []);

  function handleSave(e) {
    e.preventDefault();
    if (!phone.trim()) return;
    const num = phone.trim();
    localStorage.setItem('fishnet_whatsapp_number', num);
    localStorage.removeItem('fishnet_whatsapp_verified');
    setSavedPhone(num);
    setEditing(false);
    if (typeof chrome !== 'undefined' && chrome.runtime) {
      try { chrome.runtime.sendMessage({ type: 'SET_WHATSAPP', phone: num }); } catch { }
    }
    window.open(sandboxInfo.whatsapp_link, '_blank');
    setStep('join_prompt');
  }

  async function handleVerify() {
    setStep('verifying');
    try {
      const res = await fetch(`${API_ORIGIN}/api/whatsapp/verify`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true'
        },
        body: JSON.stringify({ phone_number: savedPhone })
      });
      const data = await res.json();
      if (data.verified) {
        localStorage.setItem('fishnet_whatsapp_verified', 'true');
        setStep('verified');
      } else {
        setStep('join_prompt');
      }
    } catch {
      setStep('join_prompt');
    }
  }

  // Auto-poll every 5 seconds when in join_prompt step
  const pollRef = useRef(null);
  useEffect(() => {
    if (step === 'join_prompt' && savedPhone) {
      pollRef.current = setInterval(async () => {
        try {
          const res = await fetch(`${API_ORIGIN}/api/whatsapp/verify`, {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'ngrok-skip-browser-warning': 'true'
            },
            body: JSON.stringify({ phone_number: savedPhone })
          });
          const data = await res.json();
          if (data.verified) {
            clearInterval(pollRef.current);
            localStorage.setItem('fishnet_whatsapp_verified', 'true');
            setStep('verified');
          }
        } catch { /* keep polling */ }
      }, 5000);
    } else {
      clearInterval(pollRef.current);
    }
    return () => clearInterval(pollRef.current);
  }, [step, savedPhone]);

  if (collapsed) {
    return (
      <button
        title={step === 'verified' ? `WhatsApp ✅: ${savedPhone}` : savedPhone ? 'WhatsApp: Not verified' : 'Add WhatsApp number'}
        className={`flex items-center justify-center w-full py-2 rounded-lg transition-colors ${step === 'verified' ? 'text-green-500 hover:bg-green-500/10' :
          savedPhone ? 'text-amber-400 hover:bg-amber-400/10' :
            'text-muted hover:text-text hover:bg-panel'
          }`}
        onClick={() => { setPhone(savedPhone); setEditing(true); }}
      >
        <Phone className="w-[18px] h-[18px] shrink-0" />
      </button>
    );
  }

  return (
    <div className="px-3 py-2 rounded-lg bg-panel space-y-1.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Phone className={`w-3.5 h-3.5 ${step === 'verified' ? 'text-green-500' : savedPhone ? 'text-amber-400' : 'text-muted'}`} />
          <span className="text-[10px] font-medium text-muted uppercase tracking-wider">WhatsApp Alerts</span>
        </div>
        <div className="relative">
          <button onMouseEnter={() => setShowTooltip(true)} onMouseLeave={() => setShowTooltip(false)} className="text-muted hover:text-accent transition-colors">
            <Info className="w-3.5 h-3.5" />
          </button>
          {showTooltip && (
            <div className="absolute bottom-full right-0 mb-2 w-60 bg-bg border border-border rounded-xl p-3 shadow-xl z-50 text-[11px] text-muted leading-relaxed">
              <p className="font-semibold text-text mb-1">Why do we need this?</p>
              <p>FishNet sends an instant WhatsApp alert when a <strong className="text-danger">high-risk threat (≥50 score)</strong> is detected. Add your number and join our bot once.</p>
              <p className="mt-1 text-[10px] text-muted/70">Stored locally. Never shared.</p>
            </div>
          )}
        </div>
      </div>

      {/* Input form */}
      {(step === 'idle' || editing) && (
        <form onSubmit={handleSave} className="flex gap-1">
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)}
            placeholder="+91XXXXXXXXXX" autoFocus={editing}
            className="flex-1 min-w-0 px-2 py-1 text-[11px] bg-bg border border-border rounded-md focus:outline-none focus:ring-1 focus:ring-accent/40 focus:border-accent text-text placeholder:text-muted"
          />
          <button type="submit" className="px-2 py-1 text-[10px] font-semibold bg-accent text-white rounded-md hover:bg-accent/90 shrink-0">Save</button>
        </form>
      )}

      {/* Join sandbox prompt */}
      {step === 'join_prompt' && !editing && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-text truncate flex-1">{savedPhone}</span>
            <button onClick={() => { setPhone(savedPhone); setEditing(true); }} className="text-[10px] text-accent shrink-0">Edit</button>
          </div>
          <p className="text-[10px] text-amber-400 leading-snug">⚠️ Send <strong>"{sandboxInfo.sandbox_keyword}"</strong> to WhatsApp bot to activate alerts.
          </p>
          <a href={sandboxInfo.whatsapp_link} target="_blank" rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 w-full py-1.5 rounded-md text-[11px] font-semibold text-white no-underline"
            style={{ background: 'linear-gradient(90deg, #25D366, #128C7E)' }}
          >
            <Phone className="w-3 h-3" /> Open WhatsApp & Join
          </a>
          <button onClick={handleVerify}
            className="w-full py-1.5 rounded-md text-[11px] font-semibold border border-accent text-accent hover:bg-accent/10 transition-colors"
          >
            ✓ I Sent It — Verify Now
          </button>
        </div>
      )}

      {/* Verifying */}
      {step === 'verifying' && (
        <div className="flex items-center gap-2">
          <div className="w-3.5 h-3.5 border-2 border-accent/30 border-t-accent rounded-full animate-spin shrink-0" />
          <span className="text-[11px] text-muted">Checking subscription...</span>
        </div>
      )}

      {/* Verified */}
      {step === 'verified' && !editing && (
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
            <span className="text-xs text-text truncate flex-1">{savedPhone}</span>
            <button onClick={() => { setPhone(savedPhone); setEditing(true); setStep('idle'); }} className="text-[10px] text-accent shrink-0">Edit</button>
          </div>
          <p className="text-[10px] text-green-500">✅ Active,you'll be alerted for high-risk threats!</p>
        </div>
      )}
    </div>
  );
}

function Sidebar({ mobileMenuOpen, closeMobileMenu }) {
  const [collapsed, setCollapsed] = useState(false);
  const [analyzeExpanded, setAnalyzeExpanded] = useState(true);
  const { currentUser, logout } = useAuth();
  const { scanStatus, openRazorpayCheckout } = useSubscription();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const displayName = currentUser?.displayName || currentUser?.email?.split('@')[0] || 'User';
  const email = currentUser?.email ?? '';
  const photoURL = currentUser?.photoURL;
  const initials = displayName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      {/* Mobile Backdrop */}
      <div
        className={`fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden transition-opacity duration-300 ${mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        onClick={closeMobileMenu}
      />

      <aside
        className={`fixed inset-y-0 left-0 z-50 md:relative bg-bg border-r border-border flex flex-col shrink-0 transition-all duration-300 ease-in-out ${collapsed ? 'w-16' : 'w-64 md:w-52'
          } ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}
      >
        {/* Nav links */}
        <nav className="flex-1 py-3 flex flex-col gap-0.5 px-2" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, icon: Icon, label, subItems }) => (
            <div key={label}>
              {subItems ? (
                <div
                  className={`flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium cursor-pointer transition-colors ${window.location.pathname.startsWith(to)
                    ? 'bg-accent/10 text-accent'
                    : 'text-muted hover:text-text hover:bg-panel'
                    }`}
                  onClick={() => {
                    if (collapsed) {
                      setCollapsed(false);
                      setAnalyzeExpanded(true);
                    } else {
                      setAnalyzeExpanded(!analyzeExpanded);
                    }
                    if (!window.location.pathname.startsWith(to)) {
                      navigate(to);
                      closeMobileMenu && closeMobileMenu();
                    }
                  }}
                  aria-label={label}
                >
                  <Tooltip content={collapsed ? label : null} position="right" delay={150}>
                    <div className="flex items-center gap-3">
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      {!collapsed && <span>{label}</span>}
                    </div>
                  </Tooltip>
                  {!collapsed && (
                    <svg className={`w-4 h-4 transition-transform ${analyzeExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  )}
                </div>
              ) : (
                <NavLink
                  to={to}
                  onClick={() => closeMobileMenu && closeMobileMenu()}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium no-underline transition-colors ${isActive
                      ? 'bg-accent/10 text-accent'
                      : 'text-muted hover:text-text hover:bg-panel'
                    }`
                  }
                  aria-label={label}
                >
                  <Tooltip content={collapsed ? label : null} position="right" delay={150}>
                    <div className="flex items-center gap-3 w-full">
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      {!collapsed && <span>{label}</span>}
                    </div>
                  </Tooltip>
                </NavLink>
              )}

              {/* Sub-items drop down */}
              {subItems && analyzeExpanded && !collapsed && (
                <div className="flex flex-col gap-0.5 mt-1 mb-1 pl-9 pr-2">
                  {subItems.map((sub) => {
                    // Determine exactly if this exact type is active
                    const isActive = window.location.pathname + window.location.search === sub.to;
                    const SubIcon = sub.icon;
                    return (
                      <NavLink
                        key={sub.to}
                        to={sub.to}
                        onClick={() => closeMobileMenu && closeMobileMenu()}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium no-underline transition-colors ${isActive
                          ? 'text-accent bg-accent/5'
                          : 'text-muted hover:text-text hover:bg-panel'
                          }`}
                      >
                        <SubIcon className="w-4 h-4 shrink-0" />
                        <span>{sub.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </nav>

        {/* User card + logout */}
        <div className="px-2 pb-2 border-t border-border pt-2 space-y-1">
          {/* Scan usage badge */}
          {scanStatus && !collapsed && (
            <div className="px-3 py-2 rounded-lg bg-panel">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5">
                  <Zap className={`w-3.5 h-3.5 ${scanStatus.scans_remaining <= 5 ? 'text-danger' :
                    scanStatus.scans_remaining <= 20 ? 'text-warning' : 'text-accent'
                    }`} />
                  <span className="text-[10px] font-medium text-muted uppercase tracking-wider">Scans</span>
                </div>
                <span className={`text-xs font-bold ${scanStatus.scans_remaining <= 5 ? 'text-danger' :
                  scanStatus.scans_remaining <= 20 ? 'text-warning' : 'text-accent'
                  }`}>
                  {scanStatus.scans_remaining} left
                </span>
              </div>
              {/* Progress bar */}
              <div className="w-full h-1.5 bg-bg rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(100, (scanStatus.scans_used / scanStatus.scans_limit) * 100)}%`,
                    background: scanStatus.scans_remaining <= 5
                      ? 'linear-gradient(90deg, #EF4444, #F97316)'
                      : scanStatus.scans_remaining <= 20
                        ? 'linear-gradient(90deg, #F59E0B, #EAB308)'
                        : 'linear-gradient(90deg, #7C3AED, #22D3EE)',
                  }}
                />
              </div>
              {scanStatus.scans_remaining <= 10 ? (
                <button
                  onClick={openRazorpayCheckout}
                  className="mt-2 w-full text-[10px] font-semibold text-accent hover:text-accent/80 transition-colors"
                >
                  Upgrade to Pro →
                </button>
              ) : (
                <NavLink
                  to="/payment"
                  className="mt-2 flex items-center justify-center gap-1 w-full text-[10px] font-semibold text-accent hover:text-accent/80 transition-colors no-underline"
                >
                  <Zap className="w-3 h-3" />
                  Upgrade Plan
                </NavLink>
              )}
            </div>
          )}

          {/* user info row */}
          {!collapsed && (
            <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-panel">
              {photoURL ? (
                <img src={photoURL} alt={displayName} className="w-7 h-7 rounded-full object-cover shrink-0" />
              ) : (
                <span className="w-7 h-7 rounded-full bg-accent/10 text-accent text-[11px] font-bold flex items-center justify-center shrink-0">
                  {initials}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-text truncate">{displayName}</p>
                <p className="text-[10px] text-muted truncate">{email}</p>
              </div>
            </div>
          )}

          {/* WhatsApp alert number widget */}
          <WhatsAppWidget collapsed={collapsed} />

          {/* logout button */}
          <button
            onClick={handleLogout}
            className={`flex items-center gap-3 w-full px-3 py-2 rounded-lg text-sm text-danger hover:bg-danger/5 transition-colors`}
            title={collapsed ? 'Sign out' : undefined}
            aria-label="Sign out"
          >
            <LogOut className="w-[18px] h-[18px] shrink-0" />
            {!collapsed && <span>Sign out</span>}
          </button>

          {/* collapse toggle (hidden on mobile) */}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden md:flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-muted hover:text-text hover:bg-panel transition-colors w-full"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeft className="w-[18px] h-[18px] shrink-0" />
            ) : (
              <>
                <PanelLeftClose className="w-[18px] h-[18px] shrink-0" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;