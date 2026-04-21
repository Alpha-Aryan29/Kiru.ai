import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ScanSearch, Cpu, BarChart3, Shield, Crosshair } from 'lucide-react';
import useIsMobile from '../../hooks/useIsMobile';

const infoItems = [
  {
    num: 1,
    icon: ScanSearch,
    title: 'Threat Scanning',
    desc: 'Paste any suspicious email, URL, text, or upload an image. FishNet auto-classifies the input type and routes it through the optimal detection pipeline for immediate analysis.',
    gradient: 'linear-gradient(135deg, #3b82f6, #1d4ed8)',
  },
  {
    num: 2,
    icon: Cpu,
    title: 'AI-Powered Analysis',
    desc: 'Multiple specialized ML models run in parallel — NLP phishing classifiers, CNN-based deepfake detectors, URL entropy analyzers, and prompt injection pattern matchers — producing multi-signal threat scores.',
    gradient: 'linear-gradient(135deg, #7C3AED, #6d28d9)',
  },
  {
    num: 3,
    icon: BarChart3,
    title: 'Evidence Timeline',
    desc: 'Every detection decision comes with a step-by-step evidence timeline showing exactly which signals triggered, their individual confidence scores, and highlighted suspicious segments in the original input.',
    gradient: 'linear-gradient(135deg, #22D3EE, #0891b2)',
  },
  {
    num: 4,
    icon: Shield,
    title: 'MITRE Mapping',
    desc: 'Detected threats are automatically mapped to MITRE ATT&CK tactics, techniques, and kill chain stages — giving security teams actionable intelligence aligned with industry-standard threat frameworks.',
    gradient: 'linear-gradient(135deg, #ef4444, #dc2626)',
  },
  {
    num: 5,
    icon: Crosshair,
    title: 'Response Playbook',
    desc: 'AI-generated remediation playbooks with prioritized action steps — from quarantining emails and blocking URLs to escalating incidents, filing reports, and notifying affected stakeholders.',
    gradient: 'linear-gradient(135deg, #10b981, #059669)',
  },
];

export default function HorizontalInfoSection() {
  const isMobile = useIsMobile();
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start end', 'end start'],
  });

  const progressWidth = useTransform(scrollYProgress, [0, 1], ['0%', '100%']);

  /* ─── MOBILE: one card at a time ─────────────────────────── */
  if (isMobile) {
    return (
      <section
        ref={containerRef}
        style={{ height: `${infoItems.length * 100}vh`, position: 'relative' }}
      >
        <div
          style={{
            position: 'sticky',
            top: 'var(--landing-nav-offset, 64px)',
            height: 'calc(100vh - var(--landing-nav-offset, 64px))',
            overflow: 'hidden',
            background: 'transparent',
            display: 'flex',
            flexDirection: 'column',
            paddingTop: '4rem',
          }}
        >
          {/* Timeline dots */}
          <div style={{ padding: '0 6vw', marginBottom: '1.5rem' }}>
            <div style={{ width: '100%', height: '3px', background: 'rgba(0,0,0,0.06)', borderRadius: '2px', position: 'relative' }}>
              <motion.div style={{ width: progressWidth, height: '100%', background: 'linear-gradient(90deg, #7C3AED, #6D28D9)', borderRadius: '2px', boxShadow: '0 0 12px rgba(124,58,237,0.4)' }} />
              {infoItems.map((item, i) => {
                const dotPos = i / (infoItems.length - 1);
                return (
                  <motion.div
                    key={i}
                    style={{
                      position: 'absolute', left: `${dotPos * 100}%`, top: '50%', transform: 'translate(-50%, -50%)',
                      width: '1.4rem', height: '1.4rem', borderRadius: '50%',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '0.6rem', fontWeight: 800,
                      color: useTransform(scrollYProgress, [Math.max(0, dotPos - 0.03), dotPos + 0.02], ['rgba(0,0,0,0.25)', '#fff']),
                      background: useTransform(scrollYProgress, [Math.max(0, dotPos - 0.03), dotPos + 0.02], ['#e8e8e8', '#7C3AED']),
                      boxShadow: useTransform(scrollYProgress, [Math.max(0, dotPos - 0.03), dotPos + 0.02], ['none', '0 2px 10px rgba(124,58,237,0.4)']),
                    }}
                  >
                    {item.num}
                  </motion.div>
                );
              })}
            </div>
          </div>

          {/* One card at a time — crossfade */}
          <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
            {infoItems.map((item, i) => {
              const segStart = i / infoItems.length;
              const segPeak = (i + 0.2) / infoItems.length;
              const segEnd = (i + 0.8) / infoItems.length;
              const segFadeOut = (i + 1) / infoItems.length;

              const cardOpacity = useTransform(
                scrollYProgress,
                [segStart, segPeak, segEnd, segFadeOut],
                [0, 1, 1, i === infoItems.length - 1 ? 1 : 0]
              );
              const cardY = useTransform(scrollYProgress, [segStart, segPeak], ['20px', '0px']);
              const IconComp = item.icon;

              return (
                <motion.div
                  key={i}
                  style={{
                    opacity: cardOpacity, y: cardY,
                    position: 'absolute', inset: 0,
                    display: 'flex', flexDirection: 'column', alignItems: 'center',
                    padding: '1rem 6vw', gap: '1rem',
                  }}
                >
                  <div
                    style={{
                      width: '55vw', maxWidth: '220px', aspectRatio: '3 / 4',
                      borderRadius: '1rem', overflow: 'hidden',
                      background: item.gradient,
                      boxShadow: '0 8px 32px rgba(0,0,0,0.10), 0 2px 8px rgba(124,58,237,0.08)',
                      border: '1px solid rgba(124,58,237,0.12)', flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}
                  >
                    <IconComp size={48} color="rgba(255,255,255,0.8)" strokeWidth={1.5} />
                  </div>
                  <div style={{ textAlign: 'center', maxWidth: '320px' }}>
                    <div style={{
                      width: '2.5rem', height: '2.5rem', borderRadius: '0.75rem',
                      background: 'rgba(124,58,237,0.08)', display: 'flex', alignItems: 'center',
                      justifyContent: 'center', margin: '0 auto 0.75rem',
                    }}>
                      <IconComp size={18} color="#7C3AED" />
                    </div>
                    <h3 style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: '1.1rem', fontWeight: 700, fontStyle: 'italic',
                      color: 'var(--text-primary)', marginBottom: '0.5rem', lineHeight: 1.3,
                    }}>
                      {item.title}
                    </h3>
                    <p style={{ fontSize: '0.82rem', lineHeight: 1.55, color: 'var(--text-primary)', margin: 0 }}>
                      {item.desc}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  /* ─── DESKTOP: side-by-side layout ────────────── */
  return (
    <section
      ref={containerRef}
      style={{ height: `${infoItems.length * 120}vh`, position: 'relative' }}
    >
      <div
        style={{
          position: 'sticky', top: 'var(--landing-nav-offset, 64px)', height: 'calc(100vh - var(--landing-nav-offset, 64px))', overflow: 'hidden',
          background: 'transparent', display: 'flex', flexDirection: 'column',
        }}
      >
        {/* Top half: gradient cards */}
        <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', position: 'relative', overflow: 'hidden', minHeight: 0, padding: '1rem 6vw 1.5rem' }}>
          <div style={{ display: 'flex', gap: '3vw', width: '100%' }}>
            {infoItems.map((item, i) => {
              const segStart = i / infoItems.length;
              const segPeak = (i + 0.3) / infoItems.length;
              const segEnd = (i + 1) / infoItems.length;
              const y = useTransform(scrollYProgress, [segStart, segPeak, segEnd], ['-60px', '0px', '0px']);
              const opacity = useTransform(scrollYProgress, [segStart, segPeak], [0, 1]);
              const scale = useTransform(scrollYProgress, [segStart, segPeak, segEnd], [0.9, 1, 1]);
              const IconComp = item.icon;
              return (
                <motion.div key={i} style={{ y, opacity, scale, flex: '0 0 auto', width: `${100 / infoItems.length - 2}%`, display: 'flex', justifyContent: 'center' }}>
                  <div style={{
                    width: '75%', maxWidth: '180px', aspectRatio: '3 / 4', borderRadius: '1rem', overflow: 'hidden',
                    background: item.gradient,
                    boxShadow: '0 8px 32px rgba(0,0,0,0.10), 0 2px 8px rgba(124,58,237,0.08)',
                    border: '1px solid rgba(124,58,237,0.12)', position: 'relative',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <IconComp size={56} color="rgba(255,255,255,0.7)" strokeWidth={1.2} />
                    <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '40%', background: 'linear-gradient(to top, rgba(0,0,0,0.3), transparent)', pointerEvents: 'none' }} />
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Timeline bar */}
        <div style={{ padding: '0 6vw', position: 'relative', zIndex: 10 }}>
          <div style={{ width: '100%', height: '4px', background: 'rgba(0,0,0,0.06)', borderRadius: '2px', position: 'relative' }}>
            <motion.div style={{ width: progressWidth, height: '100%', background: 'linear-gradient(90deg, #7C3AED, #6D28D9)', borderRadius: '2px', boxShadow: '0 0 12px rgba(124,58,237,0.4)' }} />
            {infoItems.map((item, i) => {
              const dotPos = i / (infoItems.length - 1);
              return (
                <motion.div
                  key={i}
                  style={{
                    position: 'absolute', left: `${dotPos * 100}%`, top: '50%', transform: 'translate(-50%, -50%)',
                    width: '2rem', height: '2rem', borderRadius: '50%',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '0.7rem', fontWeight: 800,
                    color: useTransform(scrollYProgress, [Math.max(0, dotPos - 0.03), dotPos + 0.02], ['rgba(0,0,0,0.25)', '#ffffff']),
                    background: useTransform(scrollYProgress, [Math.max(0, dotPos - 0.03), dotPos + 0.02], ['#e8e8e8', '#7C3AED']),
                    boxShadow: useTransform(scrollYProgress, [Math.max(0, dotPos - 0.03), dotPos + 0.02], ['none', '0 2px 10px rgba(124,58,237,0.4)'])
                  }}
                >
                  {item.num}
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Bottom half: text content */}
        <div style={{ flex: 1, display: 'flex', alignItems: 'flex-start', position: 'relative', overflow: 'hidden', padding: '2.5rem 6vw 3rem', minHeight: 0 }}>
          <div style={{ display: 'flex', gap: '3vw', width: '100%' }}>
            {infoItems.map((item, i) => {
              const segStart = i / infoItems.length;
              const segPeak = (i + 0.3) / infoItems.length;
              const segEnd = (i + 1) / infoItems.length;
              const y = useTransform(scrollYProgress, [segStart, segPeak, segEnd], ['40px', '0px', '0px']);
              const opacity = useTransform(scrollYProgress, [segStart, segPeak], [0, 1]);
              const IconComp = item.icon;
              return (
                <motion.div key={i} style={{ y, opacity, flex: '0 0 auto', width: `${100 / infoItems.length - 2}%` }}>
                  <div style={{ width: '2.5rem', height: '2.5rem', borderRadius: '0.75rem', background: 'rgba(124,58,237,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem' }}>
                    <IconComp size={18} color="#7C3AED" />
                  </div>
                  <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1rem, 1.5vw, 1.25rem)', fontWeight: 700, fontStyle: 'italic', color: 'var(--text-primary)', marginBottom: '0.6rem', lineHeight: 1.3 }}>
                    {item.title}
                  </h3>
                  <p style={{ fontSize: 'clamp(0.8rem, 1vw, 0.92rem)', lineHeight: 1.65, color: 'var(--text-primary)', margin: 0 }}>
                    {item.desc}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}



