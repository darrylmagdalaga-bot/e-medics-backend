import React from 'react';

interface BarangayBannerIllustrationProps {
  className?: string;
}

/**
 * 3D-Shaded Barangay Health Station Illustration (Matches Neon-Purple BHW Reference)
 * Features a 3D purple healthcare station with roof medical cross emblem,
 * illuminated 4-pane windows, clinic door, and flanking potted plants.
 */
export function BarangayBannerIllustration({ className = '' }: BarangayBannerIllustrationProps) {
  return (
    <svg
      viewBox="0 0 360 250"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`select-none pointer-events-none drop-shadow-[0_10px_28px_rgba(161,0,255,0.38)] ${className}`}
      aria-hidden="true"
    >
      <defs>
        {/* Ambient Ground Shadow & Glow */}
        <radialGradient id="bhwGroundGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#A100FF" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#581C87" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#08030F" stopOpacity="0" />
        </radialGradient>

        {/* Main Front Wall 3D Gradient */}
        <linearGradient id="bhwWallFront" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#A855F7" />
          <stop offset="45%" stopColor="#7E22CE" />
          <stop offset="100%" stopColor="#4C1D95" />
        </linearGradient>

        {/* Right Side Wall 3D Shaded Gradient */}
        <linearGradient id="bhwWallSide" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#581C87" />
          <stop offset="100%" stopColor="#2E1065" />
        </linearGradient>

        {/* Roof Main Slope Gradient */}
        <linearGradient id="bhwRoofTop" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#C084FC" />
          <stop offset="40%" stopColor="#9333EA" />
          <stop offset="100%" stopColor="#581C87" />
        </linearGradient>

        {/* Roof Trim / Fascia Gradient */}
        <linearGradient id="bhwRoofTrim" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#E9D5FF" />
          <stop offset="50%" stopColor="#C084FC" />
          <stop offset="100%" stopColor="#7E22CE" />
        </linearGradient>

        {/* Medical Cross Sign Face */}
        <linearGradient id="bhwCrossBoard" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#D8B4FE" />
          <stop offset="50%" stopColor="#A855F7" />
          <stop offset="100%" stopColor="#6B21A8" />
        </linearGradient>

        {/* Illuminated Window Glow */}
        <linearGradient id="bhwWindowGlow" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="60%" stopColor="#F3E8FF" />
          <stop offset="100%" stopColor="#D8B4FE" />
        </linearGradient>

        {/* Door 3D Recessed Gradient */}
        <linearGradient id="bhwDoorGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#6B21A8" />
          <stop offset="100%" stopColor="#3B0764" />
        </linearGradient>

        {/* Plant Leaf Gradients */}
        <linearGradient id="bhwLeafLight" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#A3E635" />
          <stop offset="100%" stopColor="#4D7C0F" />
        </linearGradient>
        <linearGradient id="bhwLeafDark" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#65A30D" />
          <stop offset="100%" stopColor="#365314" />
        </linearGradient>

        {/* Plant Pot Gradient */}
        <linearGradient id="bhwPotGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#C084FC" />
          <stop offset="55%" stopColor="#9333EA" />
          <stop offset="100%" stopColor="#581C87" />
        </linearGradient>
      </defs>

      {/* 1. Ground Aura & Base Platform */}
      <ellipse cx="180" cy="228" rx="158" ry="18" fill="url(#bhwGroundGlow)" />
      <ellipse cx="180" cy="224" rx="135" ry="9" fill="#130722" opacity="0.85" />

      {/* 2. Building Right 3D Side Wing */}
      <polygon points="262,112 308,112 308,214 262,218" fill="url(#bhwWallSide)" />

      {/* 3. Building Main Front Facade */}
      <rect x="64" y="110" width="200" height="108" rx="4" fill="url(#bhwWallFront)" />
      {/* Subtle Top Eave Shadow on Front Wall */}
      <rect x="64" y="110" width="200" height="8" fill="#2E1065" opacity="0.45" />

      {/* 4. Building Foundation Plinth */}
      <rect x="58" y="213" width="212" height="8" rx="3" fill="#9333EA" />
      <polygon points="270,213 314,209 314,216 270,221" fill="#4C1D95" />

      {/* 5. 3D Roof Structure */}
      {/* Right Gable Triangle */}
      <polygon points="264,110 288,66 316,110" fill="#3B0764" />
      <polygon points="288,62 322,112 314,114 286,70" fill="#7E22CE" />
      {/* Main Front Sloped Roof */}
      <polygon points="48,112 92,62 288,62 264,112" fill="url(#bhwRoofTop)" />
      {/* Front Roof Overhang Fascia */}
      <rect x="44" y="107" width="224" height="7" rx="3.5" fill="url(#bhwRoofTrim)" />

      {/* 6. 3D Medical Cross Roof Sign */}
      {/* Sign 3D Side Depth */}
      <rect x="139" y="24" width="66" height="46" rx="10" fill="#4C1D95" />
      {/* Sign Front Face */}
      <rect
        x="133"
        y="22"
        width="66"
        height="46"
        rx="10"
        fill="url(#bhwCrossBoard)"
        stroke="#F3E8FF"
        strokeWidth="1.5"
        strokeOpacity="0.65"
      />
      {/* Glowing White Medical Cross (+) */}
      <rect x="160" y="31" width="12" height="28" rx="3" fill="#FFFFFF" />
      <rect x="152" y="39" width="28" height="12" rx="3" fill="#FFFFFF" />

      {/* 7. Left Illuminated 4-Pane Window */}
      <rect x="82" y="132" width="44" height="46" rx="6" fill="#3B0764" />
      <rect
        x="85"
        y="135"
        width="38"
        height="40"
        rx="4"
        fill="url(#bhwWindowGlow)"
      />
      {/* Window Muntin Bars */}
      <rect x="102.5" y="135" width="3" height="40" fill="#7E22CE" />
      <rect x="85" y="153.5" width="38" height="3" fill="#7E22CE" />
      {/* Window Sill */}
      <rect x="79" y="177" width="50" height="5" rx="2.5" fill="#D8B4FE" />

      {/* 8. Right Illuminated 4-Pane Window */}
      <rect x="202" y="132" width="44" height="46" rx="6" fill="#3B0764" />
      <rect
        x="205"
        y="135"
        width="38"
        height="40"
        rx="4"
        fill="url(#bhwWindowGlow)"
      />
      {/* Window Muntin Bars */}
      <rect x="222.5" y="135" width="3" height="40" fill="#7E22CE" />
      <rect x="205" y="153.5" width="38" height="3" fill="#7E22CE" />
      {/* Window Sill */}
      <rect x="199" y="177" width="50" height="5" rx="2.5" fill="#D8B4FE" />

      {/* 9. Central Clinic Entrance Door & Steps */}
      {/* Outer Door Frame */}
      <rect x="142" y="128" width="46" height="86" rx="7" fill="#C084FC" />
      {/* Inner Recessed Door */}
      <rect x="147" y="133" width="36" height="81" rx="4" fill="url(#bhwDoorGrad)" />
      {/* Door Panel Detailing */}
      <rect x="152" y="139" width="26" height="30" rx="3" fill="#7E22CE" opacity="0.55" />
      <rect x="152" y="175" width="26" height="30" rx="3" fill="#581C87" opacity="0.65" />
      {/* Glowing Door Handle */}
      <circle cx="176" cy="173" r="3" fill="#F3E8FF" />
      {/* Entrance Steps */}
      <rect x="136" y="213" width="58" height="6" rx="3" fill="#D8B4FE" />
      <rect x="130" y="219" width="70" height="6" rx="3" fill="#A855F7" />

      {/* 10. Left Potted Plant */}
      <g transform="translate(18, 148)">
        {/* Back Leaf */}
        <path
          d="M24,42 C12,26 16,6 26,2 C34,10 36,28 24,42 Z"
          fill="url(#bhwLeafDark)"
        />
        {/* Left Leaf */}
        <path
          d="M22,45 C4,36 0,18 8,12 C18,16 24,30 22,45 Z"
          fill="url(#bhwLeafLight)"
        />
        {/* Right Leaf */}
        <path
          d="M26,45 C42,36 46,18 38,12 C28,16 24,30 26,45 Z"
          fill="url(#bhwLeafLight)"
        />
        {/* Pot Rim & Body */}
        <path d="M10,44 L38,44 L34,68 C33,71 31,72 28,72 L20,72 C17,72 15,71 14,68 Z" fill="url(#bhwPotGrad)" />
        <rect x="8" y="41" width="32" height="6" rx="3" fill="#D8B4FE" />
      </g>

      {/* 11. Right Potted Plant */}
      <g transform="translate(296, 148)">
        {/* Back Leaf */}
        <path
          d="M24,42 C12,26 16,6 26,2 C34,10 36,28 24,42 Z"
          fill="url(#bhwLeafDark)"
        />
        {/* Left Leaf */}
        <path
          d="M22,45 C4,36 0,18 8,12 C18,16 24,30 22,45 Z"
          fill="url(#bhwLeafLight)"
        />
        {/* Right Leaf */}
        <path
          d="M26,45 C42,36 46,18 38,12 C28,16 24,30 26,45 Z"
          fill="url(#bhwLeafLight)"
        />
        {/* Pot Rim & Body */}
        <path d="M10,44 L38,44 L34,68 C33,71 31,72 28,72 L20,72 C17,72 15,71 14,68 Z" fill="url(#bhwPotGrad)" />
        <rect x="8" y="41" width="32" height="6" rx="3" fill="#D8B4FE" />
      </g>
    </svg>
  );
}

export default BarangayBannerIllustration;