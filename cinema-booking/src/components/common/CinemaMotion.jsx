import { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useReducedMotion, AnimatePresence } from 'framer-motion';

export const CINEMA_EASE = [0.22, 1, 0.36, 1];

/**
 * Signature Effect 1: Non-blocking 35mm Film-Gate Opening Sequence.
 * Plays once per browser session (650ms), never blocks clicks or scroll.
 */
export function ApertureOpening() {
  const reduced = useReducedMotion();
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return !sessionStorage.getItem('ute_aperture_played');
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!visible || reduced) return undefined;
    try {
      sessionStorage.setItem('ute_aperture_played', '1');
    } catch {
      // Storage is optional for this decorative effect.
    }
    const timer = setTimeout(() => setVisible(false), 750);
    return () => clearTimeout(timer);
  }, [visible, reduced]);

  if (reduced) return null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, delay: 0.3, ease: CINEMA_EASE }}
          className="fixed inset-0 z-[70] pointer-events-none flex flex-col justify-between bg-[#09090B]"
        >
          <motion.div
            initial={{ scaleY: 1 }}
            animate={{ scaleY: 0 }}
            transition={{ duration: 0.55, ease: CINEMA_EASE }}
            style={{ transformOrigin: 'top' }}
            className="h-1/2 w-full bg-[#050507] border-b border-white/10"
          />
          <motion.div
            initial={{ opacity: 0.9, scale: 0.96 }}
            animate={{ opacity: 0, scale: 1.04 }}
            transition={{ duration: 0.45, ease: CINEMA_EASE }}
            className="absolute inset-0 flex items-center justify-center"
          >
            <div className="flex items-center gap-3">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D71932]" />
              <span className="text-sm font-semibold tracking-[0.28em] text-[#F5F3EF] uppercase">
                UTE CINEMA
              </span>
            </div>
          </motion.div>
          <motion.div
            initial={{ scaleY: 1 }}
            animate={{ scaleY: 0 }}
            transition={{ duration: 0.55, ease: CINEMA_EASE }}
            style={{ transformOrigin: 'bottom' }}
            className="h-1/2 w-full bg-[#050507] border-t border-white/10"
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function CinemaReveal({
  children,
  className = '',
  delay = 0,
  y = 18,
  once = true,
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once, amount: 0.12 }}
      transition={{ duration: 0.55, delay, ease: CINEMA_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function TextMaskReveal({ children, className = '', delay = 0 }) {
  return (
    <div className={`overflow-hidden ${className}`}>
      <motion.div
        initial={{ y: '105%', opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.65, delay, ease: CINEMA_EASE }}
      >
        {children}
      </motion.div>
    </div>
  );
}

export function StaggerGroup({ children, className = '', delay = 0 }) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.08 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.055,
            delayChildren: delay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className = '' }) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 16 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.45, ease: CINEMA_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function ProjectorPageEntrance({ children, className = '', kind = 'discovery', direction = 0 }) {
  const reduced = false;
  const isTransaction = kind === 'transaction';
  const initialX = direction !== 0 ? direction * 24 : isTransaction ? 12 : 0;
  const initialY = 0;
  return (
    <motion.div
      initial={reduced ? { opacity: 0.92 } : { opacity: 0.92, x: initialX, y: initialY }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={{ duration: reduced ? 0.1 : isTransaction ? 0.22 : 0.34, ease: CINEMA_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Signature Effect 2: Interactive 3D Poster Depth & Projector Sheen.
 * Uses MotionValues directly on GPU transforms with zero React re-renders.
 */
export function PosterTiltStage({ children, className = '' }) {
  const ref = useRef(null);
  const reduced = false;
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const rotateX = useSpring(rx, { stiffness: 220, damping: 24 });
  const rotateY = useSpring(ry, { stiffness: 220, damping: 24 });

  const handleMove = (e) => {
    if (reduced || !ref.current) return;
    if (window.matchMedia && !window.matchMedia('(hover: hover)').matches) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    ry.set((px - 0.5) * 7);
    rx.set((0.5 - py) * 7);
    ref.current.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    ref.current.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
  };

  const handleLeave = () => {
    rx.set(0);
    ry.set(0);
  };

  return (
    <div style={{ perspective: 900 }} className={className}>
      <motion.div
        ref={ref}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        style={reduced ? undefined : { rotateX, rotateY }}
        className="relative will-change-transform group/tilt"
      >
        {children}
        {!reduced && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-xl opacity-0 group-hover/tilt:opacity-100 transition-opacity duration-300"
            style={{
              background:
                'radial-gradient(circle 180px at var(--mx, 50%) var(--my, 35%), rgba(245, 243, 239, 0.14), transparent 70%)',
            }}
          />
        )}
      </motion.div>
    </div>
  );
}

/**
 * Signature Effect 3: Digital Ticket Printing Reveal for confirmed bookings.
 */
export function DigitalTicketPrint({ children, className = '' }) {
  const reduced = false;
  if (reduced) return <div className={className}>{children}</div>;

  return (
    <div className={`overflow-hidden ${className}`}>
      <motion.div
        initial={{ y: -28, opacity: 0, clipPath: 'inset(0 0 100% 0)' }}
        animate={{ y: 0, opacity: 1, clipPath: 'inset(0 0 0% 0)' }}
        transition={{ duration: 0.72, ease: CINEMA_EASE }}
      >
        {children}
      </motion.div>
    </div>
  );
}
