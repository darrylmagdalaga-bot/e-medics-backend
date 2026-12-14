'use client';

import React, { useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform, useReducedMotion } from 'motion/react';
import emedicsLogo from '../../../assets/emedics_logo.png';

interface MedicalGlowSymbolProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  interactive?: boolean;
  className?: string;
}

const ORBIT_PARTICLES = [
  { id: 1, top: '8%', left: '18%', size: 3, delay: 0, dur: 3.4, z: 45 },
  { id: 2, top: '14%', left: '82%', size: 2.5, delay: 0.6, dur: 4.1, z: 30 },
  { id: 3, top: '78%', left: '12%', size: 2.5, delay: 1.1, dur: 3.8, z: 50 },
  { id: 4, top: '84%', left: '78%', size: 3.5, delay: 0.3, dur: 3.6, z: 40 },
  { id: 5, top: '46%', left: '4%', size: 2, delay: 1.5, dur: 4.4, z: 25 },
  { id: 6, top: '42%', left: '94%', size: 2.5, delay: 0.9, dur: 3.9, z: 55 },
];

/**
 * MedicalGlowSymbol — 3D Holographic eMEDICS Emblem with React Bits 3D Gyroscopic Orbitals & Parallax
 */
export function MedicalGlowSymbol({
  size = 'lg',
  interactive = true,
  className = '',
}: MedicalGlowSymbolProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [isHovered, setIsHovered] = useState(false);

  // React Bits 3D Interactive Spring Physics
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const springConfig = { damping: 22, stiffness: 220, mass: 0.7 };
  const mouseXSpring = useSpring(mouseX, springConfig);
  const mouseYSpring = useSpring(mouseY, springConfig);

  const pointerRotateX = useTransform(mouseYSpring, [-0.5, 0.5], ['16deg', '-16deg']);
  const pointerRotateY = useTransform(mouseXSpring, [-0.5, 0.5], ['-18deg', '18deg']);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive || !containerRef.current || prefersReducedMotion) return;
    const rect = containerRef.current.getBoundingClientRect();
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    mouseX.set(0);
    mouseY.set(0);
  };

  const stageSizes = {
    sm: 'w-20 h-20',
    md: 'w-28 h-28 sm:w-32 sm:h-32',
    lg: 'w-36 h-36 sm:w-44 sm:h-44',
    xl: 'w-44 h-44 sm:w-52 sm:h-52',
  };

  const pedestalSizes = {
    sm: 'w-14 h-14 rounded-2xl',
    md: 'w-20 h-20 sm:w-22 sm:h-22 rounded-[22px]',
    lg: 'w-24 h-24 sm:w-28 sm:h-28 rounded-[28px]',
    xl: 'w-28 h-28 sm:w-32 sm:h-32 rounded-[32px]',
  };

  const logoSizes = {
    sm: 'w-11 h-11',
    md: 'w-16 h-16 sm:w-18 sm:h-18',
    lg: 'w-20 h-20 sm:w-24 sm:h-24',
    xl: 'w-24 h-24 sm:w-28 sm:h-28',
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={handleMouseLeave}
      style={{ perspective: '1100px' }}
      className={`relative flex items-center justify-center select-none ${stageSizes[size]} ${className}`}
    >
      {/* 1. Deep Volumetric Bioluminescent Core Aura (Back Z-Layer) */}
      <motion.div
        animate={
          prefersReducedMotion
            ? {}
            : {
                scale: [1, 1.22, 1],
                opacity: [0.45, 0.8, 0.45],
              }
        }
        transition={{ repeat: Infinity, duration: 3.2, ease: 'easeInOut' }}
        className="absolute inset-2 rounded-full pointer-events-none blur-2xl"
        style={{
          background:
            'radial-gradient(circle, rgba(22, 184, 255, 0.55) 0%, rgba(8, 120, 255, 0.32) 45%, transparent 72%)',
        }}
      />

      {/* 2. Autonomous + Interactive 3D Gyroscopic Stage */}
      <motion.div
        style={{
          rotateX: isHovered ? pointerRotateX : undefined,
          rotateY: isHovered ? pointerRotateY : undefined,
          transformStyle: 'preserve-3d',
        }}
        animate={
          prefersReducedMotion || isHovered
            ? {}
            : {
                rotateX: [7, -7, 7],
                rotateY: [-14, 14, -14],
                rotateZ: [-1.5, 1.5, -1.5],
                y: [-5, 5, -5],
              }
        }
        transition={{
          repeat: Infinity,
          duration: 4.2,
          ease: 'easeInOut',
        }}
        className="relative w-full h-full flex items-center justify-center"
      >
        {/* 3D Gyroscopic Outer Equatorial Ring */}
        {!prefersReducedMotion && (
          <motion.div
            animate={{ rotateZ: 360 }}
            transition={{ repeat: Infinity, duration: 7, ease: 'linear' }}
            className="absolute inset-0 rounded-full pointer-events-none"
            style={{
              transform: 'rotateX(68deg) translateZ(-8px)',
              border: '1.5px solid rgba(22, 184, 255, 0.28)',
              boxShadow:
                '0 0 18px rgba(22, 184, 255, 0.25), inset 0 0 14px rgba(8, 120, 255, 0.2)',
              background:
                'conic-gradient(from 0deg, transparent 0deg, rgba(22, 184, 255, 0.45) 60deg, #FFFFFF 75deg, transparent 95deg)',
              WebkitMask:
                'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #fff calc(100% - 2px))',
              mask: 'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #fff calc(100% - 2px))',
            }}
          />
        )}

        {/* 3D Gyroscopic Inner Meridian Ring */}
        {!prefersReducedMotion && (
          <motion.div
            animate={{ rotateZ: -360 }}
            transition={{ repeat: Infinity, duration: 9.5, ease: 'linear' }}
            className="absolute inset-2 rounded-full pointer-events-none"
            style={{
              transform: 'rotateY(62deg) rotateX(24deg) translateZ(-4px)',
              border: '1px dashed rgba(143, 199, 245, 0.35)',
              boxShadow: '0 0 12px rgba(8, 120, 255, 0.25)',
            }}
          />
        )}

        {/* 3D Depth Shadow Plate Behind Pedestal */}
        <div
          className={`${pedestalSizes[size]} absolute pointer-events-none`}
          style={{
            transform: 'translateZ(-24px) scale(0.92)',
            background: 'rgba(2, 8, 20, 0.75)',
            filter: 'blur(14px)',
          }}
        />

        {/* 3D Frosted Liquid-Glass Prism Pedestal (Middle Z-Layer) */}
        <div
          className={`${pedestalSizes[size]} relative flex items-center justify-center backdrop-blur-xl overflow-hidden`}
          style={{
            transform: 'translateZ(0px)',
            background:
              'linear-gradient(135deg, rgba(16, 42, 76, 0.42) 0%, rgba(6, 20, 38, 0.58) 55%, rgba(12, 38, 72, 0.45) 100%)',
            border: '1.25px solid rgba(53, 191, 255, 0.55)',
            boxShadow: `
              inset 0 1.5px 2px rgba(255, 255, 255, 0.65),
              inset 0 -2px 8px rgba(0, 0, 0, 0.6),
              inset 0 0 22px rgba(22, 184, 255, 0.25),
              0 0 28px rgba(22, 184, 255, 0.4),
              0 16px 36px rgba(0, 0, 0, 0.65)
            `,
          }}
        >
          {/* Animated Specular Shimmer Sweep Across Glass */}
          {!prefersReducedMotion && (
            <motion.div
              animate={{ x: ['-140%', '240%'] }}
              transition={{ repeat: Infinity, duration: 2.8, ease: 'easeInOut', repeatDelay: 0.6 }}
              className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/25 to-transparent skew-x-12 pointer-events-none"
            />
          )}

          {/* Top Crystalline Bevel Highlight */}
          <div
            className="absolute top-0 left-[15%] right-[15%] h-[1.5px] rounded-full pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.9) 50%, transparent 100%)',
            }}
          />

          {/* Bottom Neon Rim Accent */}
          <div
            className="absolute -bottom-[1px] left-[20%] right-[20%] h-[2.5px] rounded-full pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, #16B8FF 25%, #FFFFFF 50%, #16B8FF 75%, transparent 100%)',
              boxShadow: '0 0 12px #16B8FF, 0 0 20px #0878FF',
            }}
          />
        </div>

        {/* 3. Foreground 3D Suspended eMEDICS Ribbon Logo (Popped Forward in Z-Space!) */}
        <motion.div
          style={{
            transform: 'translateZ(36px)',
            transformStyle: 'preserve-3d',
          }}
          animate={
            prefersReducedMotion
              ? {}
              : {
                  scale: [1, 1.06, 1],
                  rotateZ: [0, 1.5, -1.5, 0],
                }
          }
          transition={{
            repeat: Infinity,
            duration: 3.2,
            ease: 'easeInOut',
          }}
          className="absolute flex items-center justify-center pointer-events-none"
        >
          <img
            src={emedicsLogo}
            alt="eMEDICS Official 3D Logo"
            className={`${logoSizes[size]} object-contain select-none`}
            style={{
              filter:
                'drop-shadow(0 14px 20px rgba(0, 8, 22, 0.85)) drop-shadow(0 0 18px rgba(22, 184, 255, 0.75))',
            }}
            draggable={false}
          />
        </motion.div>

        {/* 4. Floating 3D Quantum Light Particles (Front Z-Layer) */}
        {!prefersReducedMotion &&
          ORBIT_PARTICLES.map((p) => (
            <motion.span
              key={p.id}
              animate={{
                y: [-4, 4, -4],
                opacity: [0.35, 0.95, 0.35],
                scale: [0.85, 1.2, 0.85],
              }}
              transition={{
                repeat: Infinity,
                duration: p.dur,
                delay: p.delay,
                ease: 'easeInOut',
              }}
              className="absolute rounded-full pointer-events-none"
              style={{
                top: p.top,
                left: p.left,
                width: `${p.size}px`,
                height: `${p.size}px`,
                backgroundColor: '#E0F7FF',
                boxShadow: '0 0 8px #16B8FF, 0 0 14px #0878FF',
                transform: `translateZ(${p.z}px)`,
              }}
            />
          ))}
      </motion.div>
    </div>
  );
}

export default MedicalGlowSymbol;