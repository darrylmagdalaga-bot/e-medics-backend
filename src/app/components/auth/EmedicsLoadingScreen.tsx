'use client';

import React, { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform, useReducedMotion } from 'motion/react';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { GlassWordmark } from './GlassWordmark';
import { MedicalGlowSymbol } from './MedicalGlowSymbol';

interface EmedicsLoadingScreenProps {
  active: boolean;
  message?: string;
}

const TELEMETRY_STEPS = [
  'Initializing 3D Healthcare Core...',
  'Verifying Institutional Credentials...',
  'Synchronizing Real-Time FEFO Ledgers...',
  'Preparing Role-Based Workspace...',
];

export function EmedicsLoadingScreen({
  active,
  message = 'Securing your workspace...',
}: EmedicsLoadingScreenProps) {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [progress, setProgress] = useState(12);

  // React Bits Interactive 3D Scene Parallax on Desktop
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const springX = useSpring(mouseX, { damping: 28, stiffness: 180 });
  const springY = useSpring(mouseY, { damping: 28, stiffness: 180 });

  const sceneRotateX = useTransform(springY, [-0.5, 0.5], ['5deg', '-5deg']);
  const sceneRotateY = useTransform(springX, [-0.5, 0.5], ['-6deg', '6deg']);

  useEffect(() => {
    if (!active) {
      setStepIndex(0);
      setProgress(12);
      return;
    }

    const stepTimer = setInterval(() => {
      setStepIndex((prev) => (prev + 1) % TELEMETRY_STEPS.length);
    }, 420);

    const progTimer = setInterval(() => {
      setProgress((prev) => (prev < 96 ? prev + Math.floor(Math.random() * 14) + 5 : 99));
    }, 140);

    return () => {
      clearInterval(stepTimer);
      clearInterval(progTimer);
    };
  }, [active]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current || prefersReducedMotion) return;
    const rect = containerRef.current.getBoundingClientRect();
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
    containerRef.current.style.setProperty('--cursor-x', `${e.clientX}px`);
    containerRef.current.style.setProperty('--cursor-y', `${e.clientY}px`);
  };

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          ref={containerRef}
          onMouseMove={handleMouseMove}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03, filter: 'blur(8px)' }}
          transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#040912] text-[#F4F7FC] px-6 select-none overflow-hidden"
          style={{ perspective: '1400px' }}
          role="status"
          aria-live="polite"
        >
          {/* 1. React Bits Dynamic Cursor-Following Spotlight Aura */}
          <div
            className="pointer-events-none absolute inset-0 transition-opacity duration-300"
            style={{
              background:
                'radial-gradient(600px circle at var(--cursor-x, 50%) var(--cursor-y, 45%), rgba(22, 184, 255, 0.14), rgba(8, 120, 255, 0.06) 45%, transparent 75%)',
            }}
          />

          {/* 2. 3D Perspective Cyber-Grid Floor & Ceiling Matrix */}
          <div
            className="pointer-events-none absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                'radial-gradient(rgba(22, 184, 255, 0.28) 1px, transparent 1px), linear-gradient(to right, rgba(8, 120, 255, 0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(8, 120, 255, 0.05) 1px, transparent 1px)',
              backgroundSize: '28px 28px, 56px 56px, 56px 56px',
              maskImage: 'radial-gradient(ellipse at center, black 35%, transparent 80%)',
              WebkitMaskImage: 'radial-gradient(ellipse at center, black 35%, transparent 80%)',
            }}
          />

          {/* 3. Volumetric Ambient Horizon Blooms */}
          <div className="absolute w-[340px] h-[340px] sm:w-[460px] sm:h-[460px] rounded-full bg-[#0878FF]/18 blur-[110px] pointer-events-none animate-pulse" />
          <div className="absolute w-[220px] h-[220px] sm:w-[300px] sm:h-[300px] rounded-full bg-[#16B8FF]/15 blur-[80px] pointer-events-none" />

          {/* 4. Interactive 3D Stage Container */}
          <motion.div
            style={{
              rotateX: prefersReducedMotion ? 0 : sceneRotateX,
              rotateY: prefersReducedMotion ? 0 : sceneRotateY,
              transformStyle: 'preserve-3d',
            }}
            className="relative z-10 flex flex-col items-center text-center max-w-md w-full"
          >
            {/* 3D Expanding Pulse Waves Behind Logo */}
            <div className="relative flex items-center justify-center mb-7">
              {!prefersReducedMotion && (
                <>
                  <motion.div
                    animate={{ scale: [0.85, 1.55], opacity: [0.45, 0] }}
                    transition={{ repeat: Infinity, duration: 2.4, ease: 'easeOut' }}
                    className="absolute w-36 h-36 sm:w-44 sm:h-44 rounded-full border border-[#16B8FF]/35 pointer-events-none"
                  />
                  <motion.div
                    animate={{ scale: [0.85, 1.75], opacity: [0.3, 0] }}
                    transition={{ repeat: Infinity, duration: 2.4, delay: 0.8, ease: 'easeOut' }}
                    className="absolute w-36 h-36 sm:w-44 sm:h-44 rounded-full border border-[#0878FF]/25 pointer-events-none"
                  />
                </>
              )}

              {/* 3D Holographic Latest eMEDICS Logo with Gyroscopic Rings */}
              <MedicalGlowSymbol size="xl" interactive={true} />
            </div>

            {/* Glass Typography eMEDICS Wordmark with Moving Reflection */}
            <div style={{ transform: 'translateZ(24px)' }} className="mb-5">
              <GlassWordmark size="md" showSubtitle={true} className="items-center text-center" />
            </div>

            {/* Telemetry Status Card (Frosted Glass Pill) */}
            <div
              style={{ transform: 'translateZ(18px)' }}
              className="w-full max-w-[310px] sm:max-w-[340px] rounded-2xl bg-[#0A1628]/80 border border-[#16B8FF]/25 backdrop-blur-xl p-4 shadow-[0_16px_40px_rgba(0,0,0,0.6),0_0_24px_rgba(8,120,255,0.15)]"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Sparkles className="w-3.5 h-3.5 text-[#16B8FF] shrink-0 animate-spin" style={{ animationDuration: '4s' }} />
                  <span className="text-xs sm:text-[13px] font-bold text-white truncate">
                    {message}
                  </span>
                </div>
                <span className="text-xs font-black font-mono text-[#16B8FF] tabular-nums shrink-0">
                  {Math.min(progress, 99)}%
                </span>
              </div>

              {/* 3D Laser Progress Bar Track */}
              <div className="relative w-full h-2 bg-[#050C18] rounded-full overflow-hidden border border-[#16B8FF]/25 p-[1px]">
                {/* Animated Laser Fill */}
                <motion.div
                  initial={{ width: '10%' }}
                  animate={{ width: `${Math.min(progress, 99)}%` }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                  className="relative h-full rounded-full bg-gradient-to-r from-[#0878FF] via-[#16B8FF] to-[#7CE7FF] shadow-[0_0_14px_#16B8FF]"
                >
                  {/* Travelling Specular Glint on Progress Bar */}
                  <motion.div
                    animate={{ x: ['-100%', '200%'] }}
                    transition={{ repeat: Infinity, duration: 1.1, ease: 'linear' }}
                    className="absolute inset-y-0 w-12 bg-gradient-to-r from-transparent via-white/80 to-transparent"
                  />
                </motion.div>
              </div>

              {/* Dynamic Sub-Telemetry Step */}
              <div className="mt-2.5 h-4 flex items-center justify-center overflow-hidden">
                <AnimatePresence mode="wait">
                  <motion.p
                    key={stepIndex}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    transition={{ duration: 0.18 }}
                    className="text-[10.5px] font-semibold text-[#8DBDEB]/85 tracking-wide truncate"
                  >
                    {TELEMETRY_STEPS[stepIndex]}
                  </motion.p>
                </AnimatePresence>
              </div>
            </div>

            {/* Security Assurance Footer */}
            <div
              style={{ transform: 'translateZ(10px)' }}
              className="mt-5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#8DBDEB]/60"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#16B8FF]" />
              <span>Catbalogan City Health Office • 3D Secure Core</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default EmedicsLoadingScreen;