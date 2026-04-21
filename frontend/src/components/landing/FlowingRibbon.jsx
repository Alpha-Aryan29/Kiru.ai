import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import useIsMobile from '../../hooks/useIsMobile';

export default function FlowingRibbon() {
  const isMobile = useIsMobile();
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end end'],
  });

  const pathLength = useTransform(scrollYProgress, [0, 1], [0, 1]);

  if (isMobile) return null;

  const ribbonD = `
    M -200,0
    C 200,0 600,100 800,300
    S 1400,500 1600,700
    S 800,1100 400,1300
    S -200,1500 0,1800
    S 800,2000 1200,2200
    S 1800,2400 1600,2700
    S 800,3000 400,3100
    S -200,3300 100,3600
    S 800,3800 1200,3900
    S 1700,4100 1600,4400
    S 800,4700 300,4800
  `;

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        top: '500vh',
        left: 0,
        width: '100%',
        height: 'calc(100% - 500vh - 200vh)',
        pointerEvents: 'none',
        zIndex: 5,
        overflow: 'visible',
      }}
    >
      <svg
        viewBox="0 0 1500 5000"
        preserveAspectRatio="xMidYMid slice"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
        }}
      >
        {/* Shadow layer */}
        <motion.path
          d={ribbonD}
          fill="none"
          stroke="rgba(124,58,237,0.04)"
          strokeWidth="110"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            pathLength,
            filter: 'blur(20px)',
          }}
        />
        {/* Main ribbon */}
        <motion.path
          d={ribbonD}
          fill="none"
          stroke="#1a1a2e"
          strokeWidth="80"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            pathLength,
          }}
        />
        {/* Inner highlight */}
        <motion.path
          d={ribbonD}
          fill="none"
          stroke="rgba(124,58,237,0.15)"
          strokeWidth="30"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            pathLength,
          }}
        />
      </svg>
    </div>
  );
}



