import { useEffect, lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { LuArrowRight as ArrowRight, LuSparkles as Sparkles, LuMenu as Menu, LuX as X } from 'react-icons/lu';
import { motion, AnimatePresence, useScroll, useSpring } from 'framer-motion';
import Lenis from 'lenis';
import { heroWord, heroWordContainer } from '../animations/variants';
import { useTheme } from '../hooks/useTheme';
import AnimatedThemeSwitch from '../components/shared/AnimatedThemeSwitch';

// Lazy-load heavy 3D background
const CyberParticleBackground = lazy(() => import('../components/shared/CyberParticleBackground'));

// Landing scroll sections
import ScrollTextSection from '../components/landing/ScrollTextSection';
import ScrollRevealText from '../components/landing/ScrollRevealText';
import ExpandCards from '../components/landing/ExpandCards';
import ExpandingCTA from '../components/landing/ExpandingCTA';
import HorizontalInfoSection from '../components/landing/HorizontalInfoSection';
import StackingCards from '../components/landing/StackingCards';
import FlowingRibbon from '../components/landing/FlowingRibbon';
import SentinelFooter from '../components/landing/SentinelFooter';


/* ─── data ─── */
const HERO_WORDS = ['Detect.', 'Explain.', 'Respond.'];
const LANDING_NAV_HEIGHT = 64;

/* ─── dark glassmorphism sticky navbar ─── */
function LandingNav() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Scroll Progress hook
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 100,
    damping: 30,
    restDelta: 0.001
  });

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <motion.header
      className="fixed top-0 left-0 right-0 z-50 transition-all duration-300"
      animate={
        scrolled
          ? {
              backgroundColor: isDark ? 'rgba(10, 10, 10, 0.8)' : 'rgba(255, 255, 255, 0.85)',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
              boxShadow: isDark ? '0 4px 30px rgba(0,0,0,0.3)' : '0 4px 30px rgba(0,0,0,0.08)',
              borderBottom: `1px solid ${isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)'}`,
            }
          : {
              backgroundColor: 'rgba(0,0,0,0)',
              backdropFilter: 'blur(0px)',
              WebkitBackdropFilter: 'blur(0px)',
              boxShadow: 'none',
              borderBottom: '1px solid rgba(0,0,0,0)',
            }
      }
      transition={{ duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] }}
    >
      {/* Scroll Progress Bar */}
      <motion.div
        className="absolute bottom-0 left-0 right-0 h-[2px] z-50 origin-left"
        style={{ scaleX, background: 'linear-gradient(135deg, #7C3AED, #22D3EE)' }}
      />

      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between relative z-40">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2.5 no-underline group pointer-events-auto">
          <motion.img
            src="/kiru logo 2.png"
            alt="FishNet Logo"
            className="h-10 w-auto rounded-lg shadow-md logo-dynamic object-contain"
            whileHover={{ scale: 1.1, rotate: 5 }}
            transition={{ type: 'spring', stiffness: 400, damping: 15 }}
          />
          <span className="text-lg font-bold tracking-tight text-gray-900 group-hover:text-blue-600 transition-colors">
            FishNet
          </span>
        </Link>

        {/* Nav links */}
        <nav className="hidden md:flex items-center gap-1">
          {[
            { label: 'Dashboard', to: '/dashboard' },
            { label: 'Analyze', to: '/analyze' },
            { label: 'Incidents', to: '/incidents' },
          ].map(({ label, to }) => (
            <Link
              key={to}
              to={to}
              className={`relative px-3 py-1.5 text-sm font-medium no-underline rounded-lg transition-colors group pointer-events-auto ${
                isDark
                  ? 'text-gray-400 hover:text-white hover:bg-white/5'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
              }`}
            >
              {label}
              <span className="absolute bottom-0.5 left-3 right-3 h-px bg-gradient-to-r from-violet-600 to-purple-500 scale-x-0 group-hover:scale-x-100 transition-transform duration-200 origin-left rounded-full" />
            </Link>
          ))}
        </nav>

        {/* Right side: Theme switch + CTA */}
        <div className="flex items-center gap-3">
          <AnimatedThemeSwitch />

          <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}>
            <Link
              to="/dashboard"
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white no-underline shadow-md shadow-violet-600/25 hover:shadow-lg hover:shadow-violet-600/35 transition-shadow pointer-events-auto"
              style={{ background: 'linear-gradient(135deg, #7C3AED, #22D3EE)' }}
            >
              Go to Dashboard
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </motion.div>

          <button
            onClick={() => setMobileMenuOpen(true)}
            className="md:hidden p-1.5 text-text hover:bg-white/10 rounded-lg pointer-events-auto transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Mobile Drawer Navigation */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md md:hidden pointer-events-auto"
            onClick={() => setMobileMenuOpen(false)}
          >
            <motion.div 
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="absolute top-0 right-0 bottom-0 w-64 bg-panel shadow-2xl border-l border-border flex flex-col pointer-events-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between p-4 border-b border-border">
                <span className="font-bold text-text">Navigation</span>
                <button 
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1 text-muted hover:text-text rounded-md hover:bg-bg/50 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto py-4 px-3 flex flex-col gap-2">
                {[
                  { label: 'Dashboard', to: '/dashboard' },
                  { label: 'Analyze', to: '/analyze' },
                  { label: 'Incidents', to: '/incidents' },
                ].map(({ label, to }) => (
                  <Link
                    key={to}
                    to={to}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center px-4 py-3 rounded-xl text-sm font-medium text-text bg-bg/50 border border-border/50 hover:border-accent/40 active:scale-[0.98] transition-all no-underline"
                  >
                    {label}
                  </Link>
                ))}
                <Link
                  to="/dashboard"
                  className="mt-4 flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl text-sm font-semibold text-white no-underline shadow-md"
                  style={{ background: 'linear-gradient(135deg, #7C3AED, #22D3EE)' }}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Go to Dashboard
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </nav>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </motion.header>
  );
}

/* ═══════════════════════════════════════════════════
   LandingPage — Scroll-driven cinematic design
   ═══════════════════════════════════════════════════ */
function LandingPage() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [supportsTextGradient, setSupportsTextGradient] = useState(false);
  const launchPlatformGradient = 'linear-gradient(135deg, #7C3AED 0%, #22D3EE 50%, #A855F7 100%)';

  const heroWordStyle = isDark
    ? supportsTextGradient
      ? {
          backgroundImage: 'linear-gradient(135deg, #ffffff 0%, #7C3AED 50%, #22D3EE 100%)',
          backgroundSize: '100% 100%',
          backgroundRepeat: 'no-repeat',
          backgroundClip: 'text',
          WebkitBackgroundClip: 'text',
          color: 'transparent',
          WebkitTextFillColor: 'transparent',
          textShadow: '0 4px 14px rgba(124, 58, 237, 0.2)',
        }
      : {
          color: '#E9D5FF',
        }
    : {
        color: '#000000',
      };

  useEffect(() => {
    if (typeof window === 'undefined' || !window.CSS?.supports) return;

    const canClipText =
      window.CSS.supports('-webkit-background-clip: text') &&
      window.CSS.supports('-webkit-text-fill-color: transparent');

    setSupportsTextGradient(canClipText);
  }, []);

  /* ── Lenis smooth scroll ── */
  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: true,
    });

    function raf(time) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }
    requestAnimationFrame(raf);

    return () => lenis.destroy();
  }, []);

  return (
    <div
      style={{
        background: 'var(--bg-primary, #0a0a0a)',
        '--landing-nav-offset': `${LANDING_NAV_HEIGHT}px`,
      }}
    >
      {/* Persistent full-page particle background */}
      <Suspense fallback={null}>
        <CyberParticleBackground />
      </Suspense>

      {/* Main scrollable content */}
      <main style={{ position: 'relative', zIndex: 10 }}>
        <LandingNav />

        {/* ════════════ HERO SECTION ════════════ */}
        <section
          className="relative min-h-screen overflow-hidden"
          style={{
            background: 'transparent',
            paddingTop: 'var(--landing-nav-offset, 64px)',
          }}
        >
          {/* Subtle radial glow */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 50% 40%, rgba(124, 58, 237, 0.06) 0%, transparent 60%), radial-gradient(circle at 30% 70%, rgba(34, 211, 238, 0.03) 0%, transparent 50%)',
            }}
          />

          <div className="relative z-10 max-w-6xl mx-auto px-6 py-8 h-screen flex flex-col justify-center pointer-events-none">
            <div className="max-w-3xl">
              <motion.h1
                className="mt-6 text-6xl md:text-8xl font-bold leading-[1.1] tracking-tight"
                variants={heroWordContainer}
                initial="hidden"
                animate="visible"
              >
                {HERO_WORDS.map((word) => (
                  <motion.span
                    key={word}
                    variants={heroWord}
                    className="inline-block mr-4"
                    style={heroWordStyle}
                  >
                    {word}
                  </motion.span>
                ))}
              </motion.h1>

              <motion.p
                className={`mt-6 text-xl max-w-2xl leading-relaxed ${isDark ? 'text-gray-400' : 'text-gray-600'}`}
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.3, duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] }}
              >
                A premium AI threat-analysis workspace that helps teams detect malicious input,
                surface evidence, and execute response playbooks without context switching.
              </motion.p>

              <motion.div
                className="mt-10 flex items-center gap-4"
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.45, duration: 0.4 }}
              >
                <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.97 }}>
                  <Link
                    to="/dashboard"
                    className="inline-flex items-center gap-2 px-7 py-4 rounded-xl text-sm font-semibold no-underline text-white shadow-lg shadow-violet-600/20 transition-all hover:shadow-xl hover:shadow-violet-600/30 pointer-events-auto"
                    style={{ background: 'linear-gradient(135deg, #7C3AED, #22D3EE, #A855F7)' }}
                  >
                    Launch Platform
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </motion.div>
                <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.97 }}>
                  <Link
                    to="/analyze"
                    className={`inline-flex items-center gap-2 px-7 py-4 rounded-xl text-sm font-semibold no-underline transition-colors shadow-sm pointer-events-auto ${
                      isDark
                        ? 'border border-white/10 bg-white/5 backdrop-blur-md text-gray-300 hover:bg-white/10 hover:text-white'
                        : 'border border-gray-300 bg-gray-100 text-gray-700 hover:bg-gray-200 hover:text-gray-900'
                    }`}
                  >
                    <Sparkles className={`w-4 h-4 ${isDark ? 'text-violet-500' : 'text-violet-700'}`} />
                    Try Analysis
                  </Link>
                </motion.div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* ════════════ SCROLL-DRIVEN SECTIONS ════════════ */}
        <ScrollTextSection />
        <ScrollRevealText />
        <ExpandCards />
        <HorizontalInfoSection />
        {/* <ExpandingCTA /> */}
        <StackingCards />

        {/* Flowing ribbon overlay — desktop only, absolute positioned */}
        {/* <FlowingRibbon /> */}

        {/* Footer */}
        <SentinelFooter />
      </main>
    </div>
  );
}

export default LandingPage;


