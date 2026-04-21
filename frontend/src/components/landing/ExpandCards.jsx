import { useState } from 'react';
import { motion } from 'framer-motion';
import useIsMobile from '../../hooks/useIsMobile';

const cards = [
  {
    title: 'Phishing Detection',
    subtitle: 'NLP Email Analysis Engine',
    desc: 'Analyzes email headers, body content, and embedded URLs using natural language processing to detect social engineering, credential harvesting, BEC attacks, and malware delivery — with explainable confidence scores and highlighted suspicious segments.',
    gradient: 'linear-gradient(135deg, #7C3AED 0%, #6D28D9 50%, #0f172a 100%)',
  },
  {
    title: 'URL Intelligence',
    subtitle: 'Multi-Signal Link Scoring',
    desc: 'Evaluates URLs through domain age, WHOIS data, entropy analysis, redirect chain tracing, SSL certificate validation, and real-time blocklist matching. Produces a composite risk score with full signal breakdown.',
    gradient: 'linear-gradient(135deg, #22D3EE 0%, #0891b2 50%, #0c4a6e 100%)',
  },
  {
    title: 'Prompt Injection',
    subtitle: 'LLM Security Shield',
    desc: 'Detects adversarial prompt injection attacks targeting large language models. Identifies jailbreak attempts, instruction override patterns, and data exfiltration prompts using pattern matching and semantic analysis.',
    gradient: 'linear-gradient(135deg, #f59e0b 0%, #d97706 50%, #451a03 100%)',
  },
  {
    title: 'Anomaly Detection',
    subtitle: 'Login Pattern Analysis',
    desc: 'Analyzes authentication logs for impossible travel, credential stuffing, brute force patterns, and unusual access behaviors. Flags suspicious login sequences with geographic and temporal anomaly scoring.',
    gradient: 'linear-gradient(135deg, #10b981 0%, #059669 50%, #022c22 100%)',
  },
  {
    title: 'AI Content Detection',
    subtitle: 'Synthetic Text Analysis',
    desc: 'Identifies machine-generated text using perplexity scoring, burstiness analysis, and stylometric fingerprinting. Distinguishes between human-written and AI-produced content across multiple LLM families.',
    gradient: 'linear-gradient(135deg, #ec4899 0%, #be185d 50%, #500724 100%)',
  },
  {
    title: 'MITRE ATT&CK',
    subtitle: 'Threat Framework Mapping',
    desc: 'Automatically maps detected threats to MITRE ATT&CK tactics, techniques, and kill chain stages. Provides contextual intelligence for incident response with tactic-level confidence predictions across all 14 stages.',
    gradient: 'linear-gradient(135deg, #ef4444 0%, #dc2626 50%, #450a0a 100%)',
  },
  {
    title: 'Fusion Engine',
    subtitle: 'Multi-Vector Compound Threats',
    desc: 'Correlates signals across all detection modules to identify sophisticated compound threats. A phishing email with a deepfake attachment and a malicious URL triggers compound escalation — surfacing attack chains invisible to single-vector analysis.',
    gradient: 'linear-gradient(135deg, #7C3AED 0%, #6D28D9 50%, #1e1b4b 100%)',
  },
];

export default function ExpandCards() {
  const [activeIdx, setActiveIdx] = useState(null);
  const isMobile = useIsMobile();

  return (
    <section
      style={{
        background: 'transparent',
        padding: 'clamp(3rem, 6vw, 5rem) 5vw',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Section title */}
      <div style={{ textAlign: 'center', marginBottom: 'clamp(2rem, 4vw, 3rem)' }}>
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 700,
            letterSpacing: '0.15em',
            textTransform: 'uppercase',
            color: '#7C3AED',
            padding: '0.3rem 0.8rem',
            borderRadius: '999px',
            background: 'rgba(124,58,237,0.08)',
            border: '1px solid rgba(124,58,237,0.12)',
            display: 'inline-block',
            marginBottom: '1.2rem',
          }}
        >
          Explore Our Capabilities
        </span>
        <h2
          className="font-display"
          style={{
            fontSize: 'clamp(1.8rem, 3.5vw, 3rem)',
            fontWeight: 800,
            color: 'var(--text-primary)',
            lineHeight: 1.15,
            margin: 0,
          }}
        >
          Powering the Future of{' '}
          <span className="gradient-text">Cyber Defense</span>
        </h2>
      </div>

      {/* Cards container */}
      <div
        onMouseLeave={() => !isMobile && setActiveIdx(null)}
        style={{
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          alignItems: 'stretch',
          gap: isMobile ? '8px' : 'clamp(6px, 0.8vw, 12px)',
          height: isMobile ? 'auto' : 'clamp(380px, 50vw, 540px)',
          maxWidth: '1300px',
          margin: '0 auto',
        }}
      >
        {cards.map((card, i) => {
          const isActive = i === activeIdx;
          const hasActive = activeIdx !== null;

          return (
            <motion.div
              key={i}
              onMouseEnter={() => !isMobile && setActiveIdx(i)}
              onClick={() => isMobile && setActiveIdx(activeIdx === i ? null : i)}
              animate={{
                flex: isMobile ? 'none' : isActive ? 5 : hasActive ? 0.6 : 1,
              }}
              transition={{
                duration: 0.5,
                ease: [0.4, 0, 0.2, 1],
              }}
              style={{
                position: 'relative',
                borderRadius: 'clamp(14px, 1.8vw, 22px)',
                overflow: 'hidden',
                cursor: 'pointer',
                minWidth: 0,
                border: '1px solid var(--border-color)',
                ...(isMobile ? { height: isActive ? '320px' : '80px', transition: 'height 0.4s ease' } : {}),
              }}
            >
              {/* Gradient background */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: card.gradient,
                  transition: 'transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)',
                  transform: isActive ? 'scale(1.05)' : 'scale(1.2)',
                }}
              />

              {/* Dark overlay */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: isActive
                    ? 'linear-gradient(0deg, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0.2) 40%, rgba(0,0,0,0.05) 100%)'
                    : 'linear-gradient(0deg, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.35) 50%, rgba(0,0,0,0.15) 100%)',
                  transition: 'background 0.5s ease',
                }}
              />

              {/* Content */}
              <div
                style={{
                  position: 'absolute',
                  bottom: 0,
                  left: 0,
                  right: 0,
                  padding: isActive ? 'clamp(20px, 2.2vw, 32px)' : 'clamp(12px, 1.2vw, 18px)',
                  transition: 'padding 0.5s cubic-bezier(0.4,0,0.2,1)',
                }}
              >
                <span
                  style={{
                    fontSize: '0.6rem',
                    fontWeight: 700,
                    letterSpacing: '0.12em',
                    color: '#22D3EE',
                    textTransform: 'uppercase',
                    display: 'block',
                    marginBottom: '0.3rem',
                    opacity: isActive ? 1 : 0.5,
                    transition: 'opacity 0.4s ease',
                  }}
                >
                  0{i + 1}
                </span>

                <h3
                  style={{
                    fontWeight: 700,
                    color: '#ffffff',
                    margin: 0,
                    lineHeight: 1.2,
                    fontSize: isActive ? 'clamp(1.2rem, 2vw, 1.7rem)' : 'clamp(0.65rem, 0.85vw, 0.8rem)',
                    transition: 'font-size 0.5s cubic-bezier(0.4,0,0.2,1)',
                  }}
                >
                  {card.title}
                </h3>

                <div
                  style={{
                    maxHeight: isActive ? '300px' : '0px',
                    opacity: isActive ? 1 : 0,
                    overflow: 'hidden',
                    transition: 'max-height 0.5s cubic-bezier(0.4,0,0.2,1), opacity 0.4s ease',
                  }}
                >
                  <p
                    style={{
                      fontSize: 'clamp(0.72rem, 0.85vw, 0.82rem)',
                      color: '#22D3EE',
                      fontWeight: 600,
                      lineHeight: 1.3,
                      margin: 0,
                      marginTop: '0.4rem',
                      letterSpacing: '0.01em',
                    }}
                  >
                    {card.subtitle}
                  </p>

                  <p
                    style={{
                      fontSize: 'clamp(0.72rem, 0.85vw, 0.82rem)',
                      color: 'rgba(255,255,255,0.75)',
                      lineHeight: 1.6,
                      margin: 0,
                      marginTop: '0.5rem',
                      maxWidth: '520px',
                    }}
                  >
                    {card.desc}
                  </p>
                </div>

                <div
                  style={{
                    height: '3px',
                    borderRadius: '2px',
                    background: '#7C3AED',
                    marginTop: isActive ? '0.8rem' : '0.35rem',
                    width: isActive ? '48px' : '16px',
                    opacity: isActive ? 1 : 0.3,
                    transition: 'all 0.4s cubic-bezier(0.4,0,0.2,1)',
                  }}
                />
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}



