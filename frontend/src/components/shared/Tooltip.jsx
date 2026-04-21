import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export default function Tooltip({
  content,
  children,
  position = 'top',
  delay = 300,
  className = '',
  width = 'w-64'
}) {
  const [isVisible, setIsVisible] = useState(false);
  const timeoutRef = useRef(null);

  const handleMouseEnter = () => {
    timeoutRef.current = setTimeout(() => {
      setIsVisible(true);
    }, delay);
  };

  const handleMouseLeave = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    setIsVisible(false);
  };

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  // Determine positioning classes
  const positionClasses = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2',
  };

  const arrowClasses = {
    top: 'top-full left-1/2 -translate-x-1/2 border-t-panel border-l-transparent border-r-transparent border-b-transparent',
    bottom: 'bottom-full left-1/2 -translate-x-1/2 border-b-panel border-l-transparent border-r-transparent border-t-transparent',
    left: 'left-full top-1/2 -translate-y-1/2 border-l-panel border-t-transparent border-b-transparent border-r-transparent',
    right: 'right-full top-1/2 -translate-y-1/2 border-r-panel border-t-transparent border-b-transparent border-l-transparent',
  };

  // Animation variants
  const getVariants = () => {
    switch (position) {
      case 'top': return { hidden: { opacity: 0, y: 10, scale: 0.95 }, visible: { opacity: 1, y: 0, scale: 1 } };
      case 'bottom': return { hidden: { opacity: 0, y: -10, scale: 0.95 }, visible: { opacity: 1, y: 0, scale: 1 } };
      case 'left': return { hidden: { opacity: 0, x: 10, scale: 0.95 }, visible: { opacity: 1, x: 0, scale: 1 } };
      case 'right': return { hidden: { opacity: 0, x: -10, scale: 0.95 }, visible: { opacity: 1, x: 0, scale: 1 } };
      default: return { hidden: { opacity: 0, y: 10, scale: 0.95 }, visible: { opacity: 1, y: 0, scale: 1 } };
    }
  };

  return (
    <div
      className={`relative inline-flex ${className}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleMouseEnter}
      onBlur={handleMouseLeave}
    >
      {children}

      <AnimatePresence>
        {isVisible && content && (
          <motion.div
            initial="hidden"
            animate="visible"
            exit="hidden"
            variants={getVariants()}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className={`absolute z-50 ${positionClasses[position]} ${width} p-3 rounded-xl bg-panel border border-border shadow-xl text-xs text-text leading-relaxed pointer-events-none`}
            style={{
              boxShadow: '0 10px 40px -10px rgba(0,0,0,0.3)',
            }}
          >
            {content}
            <div
              className={`absolute w-0 h-0 border-[6px] ${arrowClasses[position]}`}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
