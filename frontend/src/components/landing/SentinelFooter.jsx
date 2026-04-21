import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ShieldCheck,
  Github,
  Twitter,
  Linkedin,
  Mail,
  ArrowUpRight,
  ChevronRight,
  Zap,
  ExternalLink,
} from 'lucide-react';
import useIsMobile from '../../hooks/useIsMobile';

/* ─── Data ────────────────────────────────────────────────── */
const footerLinks = {
  product: {
    title: 'Product',
    links: [
      { label: 'Dashboard', to: '/dashboard' },
      { label: 'Analyze', to: '/analyze' },
      { label: 'Incidents', to: '/incidents' },
      { label: 'Settings', to: '/settings' },
    ],
  },
  capabilities: {
    title: 'Capabilities',
    links: [
      { label: 'Phishing Detection', href: '#' },
      { label: 'URL Intelligence', href: '#' },
      { label: 'MITRE ATT&CK Mapping', href: '#' },
    ],
  },
  resources: {
    title: 'Resources',
    links: [
      { label: 'Documentation', href: '#' },
      { label: 'API Reference', href: '#' },
      { label: 'Blog', href: '#' },
      { label: 'Changelog', href: '#' },
    ],
  },
  company: {
    title: 'Company',
    links: [
      { label: 'About', href: '#' },
      { label: 'Careers', href: '#' },
      { label: 'Contact', href: '#' },
      { label: 'Press Kit', href: '#' },
    ],
  },
};

const socialLinks = [
  { icon: Github, href: '#', label: 'GitHub' },
  { icon: Twitter, href: '#', label: 'Twitter' },
  { icon: Linkedin, href: '#', label: 'LinkedIn' },
  { icon: Mail, href: 'mailto:hello@fishnet.dev', label: 'Email' },
];

/* ─── Components ──────────────────────────────────────────── */
function FooterLink({ label, to, href }) {
  const [hovered, setHovered] = useState(false);

  const linkStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: '0.35rem',
    color: hovered ? '#7C3AED' : 'var(--text-secondary)',
    fontSize: '0.85rem',
    textDecoration: 'none',
    transition: 'color 0.2s ease',
    cursor: 'pointer',
  };

  const arrowStyle = {
    opacity: hovered ? 1 : 0,
    transform: hovered ? 'translateX(0)' : 'translateX(-4px)',
    transition: 'all 0.2s ease',
    width: '12px',
    height: '12px',
  };

  if (to) {
    return (
      <Link
        to={to}
        style={linkStyle}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <ChevronRight size={12} style={arrowStyle} />
        {label}
      </Link>
    );
  }

  return (
    <a
      href={href}
      style={linkStyle}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      target="_blank"
      rel="noopener noreferrer"
    >
      <ChevronRight size={12} style={arrowStyle} />
      {label}
    </a>
  );
}

function SocialButton({ icon: Icon, href, label }) {
  const [hovered, setHovered] = useState(false);

  return (
    <motion.a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      whileHover={{ scale: 1.1 }}
      whileTap={{ scale: 0.95 }}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '2.25rem',
        height: '2.25rem',
        borderRadius: '0.6rem',
        background: hovered ? 'rgba(124,58,237,0.12)' : 'rgba(255,255,255,0.04)',
        border: `1px solid ${hovered ? 'rgba(124,58,237,0.3)' : 'rgba(255,255,255,0.06)'}`,
        color: hovered ? '#7C3AED' : 'var(--text-muted)',
        transition: 'all 0.25s ease',
        cursor: 'pointer',
      }}
    >
      <Icon size={16} />
    </motion.a>
  );
}

function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [focused, setFocused] = useState(false);
  const isMobile = useIsMobile();

  return (
    <div style={{ maxWidth: '360px' }}>
      <p
        style={{
          fontSize: '0.85rem',
          color: 'var(--text-secondary)',
          marginBottom: '0.75rem',
          lineHeight: 1.5,
        }}
      >
        Stay updated on threat intelligence and platform updates.
      </p>
      <div
        style={{
          display: 'flex',
          gap: '0.5rem',
          flexDirection: isMobile ? 'column' : 'row',
        }}
      >
        <input
          type="email"
          placeholder="Enter your email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{
            flex: 1,
            padding: '0.65rem 1rem',
            borderRadius: '0.6rem',
            border: `1px solid ${focused ? 'rgba(124,58,237,0.4)' : 'rgba(255,255,255,0.08)'}`,
            background: 'rgba(255,255,255,0.03)',
            color: 'var(--text-primary)',
            fontSize: '0.85rem',
            outline: 'none',
            transition: 'border-color 0.2s ease',
            fontFamily: 'inherit',
          }}
        />
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          style={{
            padding: '0.65rem 1.25rem',
            borderRadius: '0.6rem',
            background: 'linear-gradient(135deg, #7C3AED, #6D28D9)',
            border: 'none',
            color: '#fff',
            fontSize: '0.85rem',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            whiteSpace: 'nowrap',
            fontFamily: 'inherit',
          }}
        >
          Subscribe
          <ArrowUpRight size={14} />
        </motion.button>
      </div>
    </div>
  );
}

/* ─── Main Component ──────────────────────────────────────── */
export default function SentinelFooter() {
  const isMobile = useIsMobile();
  const currentYear = new Date().getFullYear();

  return (
    <footer
      style={{
        background: 'transparent',
        borderTop: '1px solid var(--border-color)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Subtle gradient glow at top */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: '50%',
          transform: 'translateX(-50%)',
          width: '600px',
          height: '200px',
          background: 'radial-gradient(ellipse, rgba(124,58,237,0.04) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      {/* Main footer content */}
      <div
        style={{
          maxWidth: '1200px',
          margin: '0 auto',
          padding: isMobile ? '3rem 1.25rem 1.5rem' : '4rem 2rem 2rem',
        }}
      >
        {/* Top section: Logo + Links + Newsletter */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : '1.2fr repeat(4, 1fr)',
            gap: isMobile ? '2.5rem' : '2rem',
            marginBottom: isMobile ? '2.5rem' : '3rem',
          }}
        >
          {/* Brand column */}
          <div>
            <Link
              to="/"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                textDecoration: 'none',
                marginBottom: '1rem',
              }}
            >
              <div
                style={{
                  width: '2rem',
                  height: '2rem',
                  borderRadius: '0.5rem',
                  background: 'linear-gradient(135deg, #7C3AED, #6366f1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 12px rgba(124,58,237,0.25)',
                }}
              >
                <ShieldCheck size={16} color="#fff" />
              </div>
              <span
                style={{
                  fontSize: '1.1rem',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  letterSpacing: '-0.02em',
                }}
              >
                FishNet
              </span>
            </Link>
            <p
              style={{
                fontSize: '0.85rem',
                color: 'var(--text-muted)',
                lineHeight: 1.6,
                marginBottom: '1.25rem',
                maxWidth: '280px',
              }}
            >
              AI-powered threat analysis platform detecting phishing, deepfakes,
              malicious URLs, and prompt injections with explainable evidence.
            </p>

            {/* Social links */}
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {socialLinks.map((social, i) => (
                <SocialButton key={i} {...social} />
              ))}
            </div>
          </div>

          {/* Link columns */}
          {Object.values(footerLinks).map((section) => (
            <div key={section.title}>
              <h4
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.1em',
                  marginBottom: '1rem',
                }}
              >
                {section.title}
              </h4>
              <ul
                style={{
                  listStyle: 'none',
                  padding: 0,
                  margin: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.6rem',
                }}
              >
                {section.links.map((link, i) => (
                  <li key={i}>
                    <FooterLink {...link} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Divider */}
        <div
          style={{
            height: '1px',
            background: 'linear-gradient(90deg, transparent, var(--border-color), transparent)',
            marginBottom: '1.5rem',
          }}
        />

        {/* Middle section: Status + Newsletter */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: isMobile ? 'flex-start' : 'center',
            flexDirection: isMobile ? 'column' : 'row',
            gap: isMobile ? '1.5rem' : '2rem',
            marginBottom: '1.5rem',
          }}
        >
          {/* System status */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: '#10b981',
                  boxShadow: '0 0 8px rgba(16,185,129,0.5)',
                  animation: 'pulse 2s ease-in-out infinite',
                }}
              />
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                All Systems Operational
              </span>
            </div>
            <a
              href="#"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem',
                fontSize: '0.8rem',
                color: '#7C3AED',
                textDecoration: 'none',
                fontWeight: 500,
              }}
            >
              Status Page
              <ExternalLink size={12} />
            </a>
          </div>

          {/* Newsletter */}
          {!isMobile && <NewsletterForm />}
        </div>

        {/* Mobile newsletter */}
        {isMobile && (
          <div style={{ marginBottom: '1.5rem' }}>
            <NewsletterForm />
          </div>
        )}

        {/* Bottom bar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: isMobile ? 'flex-start' : 'center',
            flexDirection: isMobile ? 'column' : 'row',
            gap: '0.75rem',
            paddingTop: '1rem',
            borderTop: '1px solid rgba(255,255,255,0.04)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.78rem',
              color: 'var(--text-muted)',
            }}
          >
            <Zap size={12} style={{ color: '#7C3AED' }} />
            <span>&copy; {currentYear} FishNet. Built by DebugDawgs</span>
          </div>

          <div style={{ display: 'flex', gap: '1.5rem' }}>
            {['Privacy Policy', 'Terms of Service', 'Cookie Policy'].map((text) => (
              <a
                key={text}
                href="#"
                style={{
                  fontSize: '0.78rem',
                  color: 'var(--text-muted)',
                  textDecoration: 'none',
                  transition: 'color 0.2s',
                }}
                onMouseEnter={(e) => (e.target.style.color = '#7C3AED')}
                onMouseLeave={(e) => (e.target.style.color = 'var(--text-muted)')}
              >
                {text}
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* Pulse animation keyframes */}
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </footer>
  );
}



