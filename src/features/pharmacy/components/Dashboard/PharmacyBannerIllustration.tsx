import React from 'react';
import pharmacyBannerImg from '../../../../assets/pharmacy-banner.png';

interface PharmacyBannerIllustrationProps {
  className?: string;
}

export function PharmacyBannerIllustration({ className = '' }: PharmacyBannerIllustrationProps) {
  return (
    <img
      src={pharmacyBannerImg}
      alt="eMEDICS City Pharmacy 3D Storefront"
      draggable={false}
      className={`select-none pointer-events-none object-contain object-right-bottom drop-shadow-[0_8px_20px_rgba(0,155,99,0.22)] ${className}`}
    />
  );
}

export default PharmacyBannerIllustration;