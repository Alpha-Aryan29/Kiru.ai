import { useRef, useEffect, useState } from 'react';
import { motion, useScroll, useMotionValue, useInView } from 'framer-motion';

const cards = [
  {
    title: 'Phishing & Email Threats',
    desc: 'NLP-powered email analysis detecting social engineering, credential harvesting, BEC attacks, and malware delivery with explainable evidence timelines.',
    stat: '97% Accuracy',
    accent: '#7C3AED',
    gradient: 'linear-gradient(135deg, #7C3AED 0%, #6D28D9 40%, #0f172a 100%)',
  },
  {
    title: 'URL Intelligence',
    desc: 'Multi-signal URL scoring with domain age, entropy analysis, redirect chain tracing, SSL validation, and blocklist matching for malicious link detection.',
    stat: '6 Signals',
    accent: '#22D3EE',
    gradient: 'linear-gradient(135deg, #22D3EE 0%, #0891b2 40%, #0c4a6e 100%)',
  },
  {
    title: 'Prompt Injection Shield',
    desc: 'Detects adversarial prompt injection, jailbreak attempts, and data exfiltration patterns targeting LLMs using semantic analysis and pattern matching.',
    stat: 'LLM Guard',
    accent: '#f59e0b',
    gradient: 'linear-gradient(135deg, #f59e0b 0%, #d97706 40%, #451a03 100%)',
  },
  {
    title: 'Threat Fusion Engine',
    desc: 'Multi-vector compound threat detection correlating signals across all modules — surfacing sophisticated attack chains invisible to single-vector analysis.',
    stat: 'Multi-Vector',
    accent: '#ef4444',
    gradient: 'linear-gradient(135deg, #ef4444 0%, #dc2626 40%, #450a0a 100%)',
  },
];

function StickyCard({ card, index }) {
  const vertMargin = 10;
  const container = useRef(null);
  const [maxScrollY, setMaxScrollY] = useState(Infinity);

  const scaleVal = useMotionValue(1);
  const rotateVal = useMotionValue(0);

  const { scrollY } = useScroll({ target: container });

  const isInView = useInView(container, {
    margin: `0px 0px -${100 - vertMargin}% 0px`,
    once: true,
  });

  useEffect(() => {
    if (isInView && maxScrollY === Infinity) {
      setMaxScrollY(scrollY.get());
    }
  }, [isInView]);

  useEffect(() => {
    const unsubscribe = scrollY.on('change', (currentY) => {
      let animVal = 1;
      if (currentY > maxScrollY) {
        // Smoother easing with cubic interpolation
        const progress = Math.min(1, (currentY - maxScrollY) / 12000);
        animVal = 1 - (progress * progress * progress);
      }
      scaleVal.set(animVal);
      rotateVal.set((1 - animVal) * 45);
    });
    return unsubscribe;
  }, [maxScrollY, scrollY, scaleVal, rotateVal]);

  return (
    <motion.div
      ref={container}
      style={{
        scale: scaleVal,
        rotate: rotateVal,
        position: 'sticky',
        top: `calc(var(--landing-nav-offset, 64px) + ${vertMargin}vh)`,
        height: `calc(100vh - var(--landing-nav-offset, 64px) - ${2 * vertMargin}vh)`,
        width: '100%',
        maxWidth: '1000px',
        borderRadius: '2rem',
        overflow: 'hidden',
        background: 'var(--card-bg, #ffffff)',
        border: '1px solid rgba(0,0,0,0.08)',
        boxShadow: '0 20px 60px rgba(0,0,0,0.1), 0 4px 16px rgba(0,0,0,0.05)',
        willChange: 'transform',
        transformOrigin: 'center center',
        transition: 'box-shadow 0.4s ease',
      }}
    >
      {/* Gradient background instead of image */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: card.gradient,
        }}
      />

      {/* Decorative grid pattern overlay */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.06) 1px, transparent 0)',
          backgroundSize: '28px 28px',
          pointerEvents: 'none',
        }}
      />

      {/* Large decorative icon */}
      <div
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -60%)',
          fontSize: 'clamp(6rem, 15vw, 12rem)',
          fontWeight: 900,
          color: 'rgba(255,255,255,0.06)',
          letterSpacing: '-0.05em',
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
          userSelect: 'none',
        }}
      >
        0{index + 1}
      </div>

      {/* Content overlay at bottom */}
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          padding: '3rem 3.5rem',
          background:
            'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.6) 45%, rgba(0,0,0,0) 100%)',
        }}
      >
        {/* Stat badge */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.4rem 1.1rem',
            borderRadius: '999px',
            background: 'rgba(255,255,255,0.12)',
            border: `1.5px solid ${card.accent}60`,
            marginBottom: '1rem',
            backdropFilter: 'blur(8px)',
          }}
        >
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: card.accent,
              boxShadow: `0 0 8px ${card.accent}`,
            }}
          />
          <span
            style={{
              fontSize: '0.9rem',
              fontWeight: 700,
              color: '#ffffff',
              letterSpacing: '0.02em',
            }}
          >
            {card.stat}
          </span>
        </div>

        {/* Title */}
        <h3
          className="font-display"
          style={{
            fontSize: 'clamp(1.5rem, 2.5vw, 2.2rem)',
            fontWeight: 800,
            color: '#ffffff',
            marginBottom: '0.75rem',
            lineHeight: 1.2,
          }}
        >
          {card.title}
        </h3>

        {/* Description */}
        <p
          style={{
            fontSize: '1rem',
            lineHeight: 1.7,
            color: 'rgba(255,255,255,0.7)',
            margin: 0,
            maxWidth: '550px',
          }}
        >
          {card.desc}
        </p>
      </div>
    </motion.div>
  );
}

export default function StackingCards() {
  // Lenis smooth scroll is initialized at the LandingPage level

  return (
    <section
      style={{
        background: 'transparent',
        position: 'relative',
        overflow: 'visible',
      }}
    >
      {/* Section title */}
      <div
        style={{
          textAlign: 'center',
          padding: '6rem 4vw 3rem',
        }}
      >
        <span
          style={{
            display: 'inline-block',
            padding: '0.4rem 1.2rem',
            borderRadius: '999px',
            fontSize: '0.85rem',
            fontWeight: 600,
            color: '#7C3AED',
            background: 'rgba(124,58,237,0.08)',
            border: '1px solid rgba(124,58,237,0.12)',
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
            marginBottom: '1.5rem',
          }}
        >
          Capabilities
        </span>
        <h2
          className="font-display"
          style={{
            fontSize: 'clamp(2rem, 4vw, 3.5rem)',
            fontWeight: 800,
            color: 'var(--text-primary)',
          }}
        >
          Multi-Vector{' '}
          <span className="gradient-text">Threat Detection</span>
        </h2>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '10vh',
          padding: '0 4vw',
          paddingTop: '30vh',
          paddingBottom: '50vh',
          overflow: 'visible',
        }}
      >
        {cards.map((card, i) => (
          <StickyCard key={i} card={card} index={i} />
        ))}
      </div>
    </section>
  );
}



