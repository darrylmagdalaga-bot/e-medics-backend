'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform, useReducedMotion } from 'motion/react';
import { cn } from '../../lib/utils';

/**
 * React Bits Inspired UI Components (https://reactbits.dev/)
 * Adapted for eMEDICS Desktop & Mobile Healthcare Operations:
 * - 3D Interactive Perspective Tilt with Spring Physics
 * - Dynamic Cursor Following Spotlight & Specular Border Caustics
 * - Respects prefers-reduced-motion
 * - High-contrast, GPU-accelerated 60FPS smooth transitions
 */

interface CountUpNumberProps {
  value: number;
  duration?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  formatter?: (val: number) => string;
}

/**
 * Animated numeric counter inspired by React Bits <CountUp />
 */
export function CountUpNumber({
  value,
  duration = 650,
  prefix = '',
  suffix = '',
  className,
  formatter,
}: CountUpNumberProps) {
  const prefersReducedMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState<number>(value);
  const prevValueRef = useRef<number>(value);

  useEffect(() => {
    if (prefersReducedMotion || duration <= 0) {
      setDisplayValue(value);
      prevValueRef.current = value;
      return;
    }

    const startValue = prevValueRef.current;
    const endValue = Number.isFinite(value) ? value : 0;
    if (startValue === endValue) {
      setDisplayValue(endValue);
      return;
    }

    let animationFrame: number;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(startValue + (endValue - startValue) * eased);
      setDisplayValue(current);

      if (progress < 1) {
        animationFrame = requestAnimationFrame(step);
      } else {
        setDisplayValue(endValue);
        prevValueRef.current = endValue;
      }
    };

    animationFrame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animationFrame);
  }, [value, duration, prefersReducedMotion]);

  const formatted = formatter
    ? formatter(displayValue)
    : displayValue.toLocaleString();

  return (
    <span className={cn('tabular-nums tracking-tight', className)}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  spotlightColor?: string;
  interactive?: boolean;
  borderGlow?: boolean;
}

/**
 * Interactive card with dynamic cursor-tracking radial spotlight inspired by React Bits <SpotlightCard />
 */
export function SpotlightCard({
  children,
  className,
  spotlightColor = 'rgba(22, 184, 255, 0.16)',
  interactive = true,
  borderGlow = true,
  onClick,
  ...props
}: SpotlightCardProps) {
  const divRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [opacity, setOpacity] = useState(0);
  const prefersReducedMotion = useReducedMotion();

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!divRef.current || prefersReducedMotion) return;
    const rect = divRef.current.getBoundingClientRect();
    setPosition({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  return (
    <motion.div
      ref={divRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setOpacity(1)}
      onMouseLeave={() => setOpacity(0)}
      onClick={onClick}
      whileHover={interactive && !prefersReducedMotion ? { y: -3, transition: { duration: 0.18 } } : undefined}
      whileTap={interactive && !prefersReducedMotion ? { scale: 0.99 } : undefined}
      className={cn(
        'group relative overflow-hidden rounded-2xl border border-border/70 bg-card text-card-foreground shadow-xs transition-all duration-200',
        interactive && onClick && 'cursor-pointer hover:shadow-lg hover:border-border/90',
        className
      )}
      {...(props as any)}
    >
      {/* Dynamic Cursor Spotlight Radial Glow */}
      <div
        className="pointer-events-none absolute -inset-px transition-opacity duration-300 z-0"
        style={{
          opacity,
          background: `radial-gradient(320px circle at ${position.x}px ${position.y}px, ${spotlightColor}, transparent 70%)`,
        }}
      />
      {/* Dynamic Border Spotlight Highlight */}
      {borderGlow && (
        <div
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300 z-0"
          style={{
            opacity: opacity * 0.75,
            padding: '1px',
            background: `radial-gradient(220px circle at ${position.x}px ${position.y}px, ${spotlightColor.replace(/[\d\.]+\)$/, '0.6)')}, transparent 65%)`,
            WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
          }}
        />
      )}
      <div className="relative z-10 h-full">{children}</div>
    </motion.div>
  );
}

interface TiltedHeroCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  spotlightColor?: string;
}

/**
 * 3D Interactive Parallax Tilt Card inspired by React Bits <TiltedCard />
 * Responds smoothly to cursor position on desktop with spring physics and depth caustics
 */
export function TiltedHeroCard({
  children,
  className,
  maxTilt = 3,
  spotlightColor = 'rgba(22, 184, 255, 0.22)',
  ...props
}: TiltedHeroCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [isHovered, setIsHovered] = useState(false);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const springConfig = { damping: 25, stiffness: 200, mass: 0.6 };
  const mouseXSpring = useSpring(mouseX, springConfig);
  const mouseYSpring = useSpring(mouseY, springConfig);

  const rotateX = useTransform(mouseYSpring, [-0.5, 0.5], [`${maxTilt}deg`, `-${maxTilt}deg`]);
  const rotateY = useTransform(mouseXSpring, [-0.5, 0.5], [`-${maxTilt}deg`, `${maxTilt}deg`]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current || prefersReducedMotion) return;
    const rect = cardRef.current.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / rect.width - 0.5;
    const yPct = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(xPct);
    mouseY.set(yPct);

    cardRef.current.style.setProperty('--spotlight-x', `${e.clientX - rect.left}px`);
    cardRef.current.style.setProperty('--spotlight-y', `${e.clientY - rect.top}px`);
  };

  const handleMouseEnter = () => setIsHovered(true);
  const handleMouseLeave = () => {
    setIsHovered(false);
    mouseX.set(0);
    mouseY.set(0);
  };

  return (
    <div style={{ perspective: '1200px' }} className="relative w-full">
      <motion.div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX: prefersReducedMotion ? 0 : rotateX,
          rotateY: prefersReducedMotion ? 0 : rotateY,
          transformStyle: 'preserve-3d',
        }}
        transition={{ type: 'spring', stiffness: 300, damping: 25 }}
        className={cn(
          'relative overflow-hidden rounded-2xl border transition-shadow duration-300',
          isHovered && 'shadow-2xl shadow-[#0878FF]/20',
          className
        )}
        {...(props as any)}
      >
        {/* Dynamic Spotlight Follower */}
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-300 z-10"
          style={{
            opacity: isHovered ? 1 : 0.65,
            background: isHovered
              ? `radial-gradient(460px circle at var(--spotlight-x, 70%) var(--spotlight-y, 50%), ${spotlightColor}, transparent 75%)`
              : 'radial-gradient(550px circle at 80% 50%, rgba(22,184,255,0.14), transparent 70%)',
          }}
        />
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Ambient interactive grid pattern inspired by React Bits <Squares /> / <GridPattern />
 */
export function InteractiveGridDots({
  className = '',
  dotColor = 'rgba(255, 255, 255, 0.12)',
}: {
  className?: string;
  dotColor?: string;
}) {
  return (
    <div
      className={cn('pointer-events-none absolute inset-0 opacity-30 select-none overflow-hidden', className)}
      style={{
        backgroundImage: `radial-gradient(${dotColor} 1px, transparent 1px)`,
        backgroundSize: '24px 24px',
      }}
    />
  );
}

interface AnimatedEntryProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}

/**
 * Smooth entrance container inspired by React Bits <AnimatedContent /> / <FadeContent />
 */
export function AnimatedEntry({ children, delay = 0, className }: AnimatedEntryProps) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface PulseStatusBadgeProps {
  label: string;
  tone?: 'emerald' | 'amber' | 'rose' | 'blue' | 'teal' | 'indigo' | 'slate' | 'purple' | 'violet';
  pulse?: boolean;
  className?: string;
}

/**
 * High-clarity operational status pill with optional live pulse dot
 */
export function PulseStatusBadge({
  label,
  tone = 'slate',
  pulse = false,
  className,
}: PulseStatusBadgeProps) {
  const toneClasses: Record<string, string> = {
    emerald: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    amber: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
    rose: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
    blue: 'bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-500/25',
    teal: 'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25',
    indigo: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/25',
    slate: 'bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/25',
    purple: 'bg-purple-500/12 text-purple-700 dark:text-purple-300 border-purple-500/25',
    violet: 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25',
  };

  const dotClasses: Record<string, string> = {
    emerald: 'bg-emerald-500',
    amber: 'bg-amber-500',
    rose: 'bg-rose-500',
    blue: 'bg-blue-500',
    teal: 'bg-teal-500',
    indigo: 'bg-indigo-500',
    slate: 'bg-slate-500',
    purple: 'bg-purple-500',
    violet: 'bg-violet-500',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border tracking-tight',
        toneClasses[tone] || toneClasses.slate,
        className
      )}
    >
      {pulse && (
        <span className="relative flex h-1.5 w-1.5">
          <span
            className={cn(
              'animate-ping absolute inline-flex h-full w-full rounded-full opacity-75',
              dotClasses[tone]
            )}
          />
          <span
            className={cn('relative inline-flex rounded-full h-1.5 w-1.5', dotClasses[tone])}
          />
        </span>
      )}
      {label}
    </span>
  );
}