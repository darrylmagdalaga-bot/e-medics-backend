import React from 'react';
import bannerImg from '../../../../assets/warehouse-banner.png';

interface WarehouseBannerIllustrationProps {
  className?: string;
}

export function WarehouseBannerIllustration({ className = '' }: WarehouseBannerIllustrationProps) {
  return (
    <img
      src={bannerImg}
      alt="Warehouse with delivery truck and cargo"
      draggable={false}
      className={`select-none pointer-events-none object-contain object-right-bottom drop-shadow-[0_8px_24px_rgba(8,120,255,0.35)] ${className}`}
    />
  );
}