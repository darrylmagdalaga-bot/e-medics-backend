import React, { useState, useEffect } from 'react';

export interface UserAvatarProps {
  src?: string | null;
  name?: string;
  portal?: 'warehouse' | 'pharmacy';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
  indicator?: boolean;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  src,
  name = 'User',
  portal = 'warehouse',
  size = 'md',
  className = '',
  indicator = false
}) => {
  const [hasError, setHasError] = useState(false);

  // Reset error when src changes
  useEffect(() => {
    setHasError(false);
  }, [src]);

  const getInitials = (str: string) => {
    const parts = str.trim().split(/[\s,._-]+/).filter(Boolean);
    if (parts.length === 0) return 'U';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const initials = getInitials(name);

  const sizeClasses = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-9 h-9 text-xs sm:text-sm font-bold',
    lg: 'w-12 h-12 text-base font-bold',
    xl: 'w-16 h-16 text-xl font-black',
    '2xl': 'w-24 h-24 sm:w-28 sm:h-28 text-2xl sm:text-3xl font-black'
  }[size];

  const portalColors = {
    warehouse:
      'bg-gradient-to-br from-[#E6F1FF] to-[#D5E8FF] dark:from-[#14243A] dark:to-[#0B1A2E] text-[#0878FF] dark:text-[#16B8FF] border-[#0878FF]/30 dark:border-[#16B8FF]/40 shadow-[0_2px_10px_rgba(8,120,255,0.12)]',
    pharmacy:
      'bg-gradient-to-br from-[#DDF5E9] to-[#C7EED8] dark:from-[#0F3D33] dark:to-[#08261F] text-[#009B63] dark:text-[#00E69A] border-[#009B63]/30 dark:border-[#00C982]/40 shadow-[0_2px_10px_rgba(0,155,99,0.12)]'
  }[portal];

  const isImageValid = src && !hasError && typeof src === 'string' && src.trim() !== '';

  return (
    <div className={`relative inline-flex shrink-0 select-none ${className}`}>
      {isImageValid ? (
        <img
          src={src}
          alt={name}
          onError={() => setHasError(true)}
          className={`${sizeClasses} rounded-full object-cover border border-border shadow-xs`}
        />
      ) : (
        <div
          className={`${sizeClasses} ${portalColors} rounded-full border flex items-center justify-center tracking-tight transition-transform`}
        >
          {initials}
        </div>
      )}

      {indicator && (
        <span
          className="absolute bottom-0 right-0 w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full bg-emerald-500 border-2 border-background ring-1 ring-background shadow-xs flex items-center justify-center"
          title="Active Account"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-white opacity-80" />
        </span>
      )}
    </div>
  );
};
