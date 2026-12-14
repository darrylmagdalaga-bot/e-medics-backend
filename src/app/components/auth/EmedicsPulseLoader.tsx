'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldCheck } from 'lucide-react';
import { MedicalGlowSymbol } from './MedicalGlowSymbol';
import { GlassWordmark } from './GlassWordmark';

export interface EmedicsPulseLoaderProps {
  active: boolean;
  message?: string;
  stage?: 'connecting' | 'verifying' | 'preparing' | 'complete';
  fullscreen?: boolean;
}

export function EmedicsPulseLoader({
  active,
  message,
  fullscreen = true,
}: EmedicsPulseLoaderProps) {
  const [currentStageIndex, setCurrentStageIndex] = useState(0);

  const defaultMessages = [
    { title: 'Connecting Healthcare Services', subtitle: 'Catbalogan City Health Network' },
    { title: 'Verifying Authorization', subtitle: 'Validating institutional credentials' },
    { title: 'Preparing Your Workspace', subtitle: 'Loading role-based clinical modules' },
    { title: 'Session Ready', subtitle: 'Redirecting to your dashboard' },
  ];

  useEffect(() => {
    if (!active) {
      setCurrentStageIndex(0);
      return;
    }

    const interval = setInterval(() => {
      setCurrentStageIndex((prev) => (prev < defaultMessages.length - 2 ? prev + 1 : prev));
    }, 850);

    return () => clearInterval(interval);
  }, [active]);

  const activeMsg = message
    ? { title: message, subtitle: 'City Health Office System' }
    : defaultMessages[currentStageIndex];

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          className={
            fullscreen
              ? 'fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#040912]/90 backdrop-blur-xl text-white select-none px-4'
              : 'relative py-12 flex flex-col items-center justify-center text-white select-none'
          }
          role="status"
          aria-live="polite"
        >
          {/* Ambient Glow */}
          <div className="absolute w-72 h-72 sm:w-96 sm:h-96 rounded-full bg-gradient-to-tr from-[#0878FF]/20 via-[#16B8FF]/20 to-indigo-600/15 blur-3xl pointer-events-none -z-10 animate-pulse" />

          <div className="relative flex flex-col items-center max-w-sm w-full mx-auto text-center">
            {/* 3D Holographic Latest eMEDICS Logo */}
            <div className="mb-5">
              <MedicalGlowSymbol size="lg" interactive={true} />
            </div>

            {/* Glass Wordmark */}
            <GlassWordmark size="sm" showSubtitle={true} className="items-center text-center mb-5" />

            {/* Dynamic Stage Message */}
            <div className="min-h-[52px] flex flex-col items-center justify-center">
              <motion.div
                key={activeMsg.title}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
              >
                <h3 className="text-sm sm:text-base font-bold text-slate-100 tracking-tight">
                  {activeMsg.title}
                </h3>
                <p className="text-xs text-slate-400 font-medium mt-0.5">
                  {activeMsg.subtitle}
                </p>
              </motion.div>
            </div>

            {/* Precision 3D Laser Flow Progress Bar */}
            <div className="w-48 sm:w-56 h-1.5 bg-slate-900/90 rounded-full mt-5 overflow-hidden border border-[#16B8FF]/30">
              <motion.div
                animate={{
                  x: ['-100%', '100%'],
                }}
                transition={{
                  repeat: Infinity,
                  duration: 1.25,
                  ease: 'easeInOut',
                }}
                className="h-full w-24 bg-gradient-to-r from-[#0878FF] via-[#16B8FF] to-white rounded-full shadow-[0_0_12px_rgba(22,184,255,0.75)]"
              />
            </div>

            {/* Security Assurance Tag */}
            <div className="mt-6 flex items-center gap-1.5 text-[10px] font-semibold text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-[#16B8FF]" />
              <span>Encrypted Institutional Healthcare Channel</span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default EmedicsPulseLoader;