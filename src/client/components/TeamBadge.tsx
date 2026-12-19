import React from 'react';
import { FRANCHISE_MAP } from '@shared/constants';
import type { FranchiseCode } from '@shared/types';

interface TeamBadgeProps {
  franchise: FranchiseCode;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showCode?: boolean;
  variant?: 'pill' | 'crest';
}

/**
 * Compact broadcast-style team color pills matching the reference auction console,
 * plus crest sizing for hero/championship banners.
 */
export const TeamBadge: React.FC<TeamBadgeProps> = ({
  franchise,
  size = 'md',
  showCode = true,
  variant = 'pill',
}) => {
  const f = FRANCHISE_MAP[franchise];
  const isLightPrimary = franchise === 'CSK';
  if (variant === 'crest' || size === 'md' || size === 'lg') {
    const px = size === 'lg' ? 60 : size === 'md' ? 44 : size === 'sm' ? 32 : 24;
    return (
      <img
        src={`/team-logos/${franchise}.png`}
        alt={f.name}
        title={f.name}
        width={px}
        height={px}
        className="shrink-0 object-contain"
        onError={(event) => {
          event.currentTarget.style.display = 'none';
        }}
      />
    );
  }

  if (variant === 'pill' && (size === 'xs' || size === 'sm')) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-md font-bold tracking-wide select-none uppercase ${
          size === 'xs'
            ? 'h-5 min-w-[38px] px-1.5 text-[10px]'
            : 'h-6 min-w-[44px] px-2 text-[11px]'
        }`}
        style={{
          backgroundColor: f.primaryColor,
          color: isLightPrimary ? '#0b0e13' : '#ffffff',
          border: `1px solid ${f.accentColor}44`,
        }}
        title={`${f.name} (${f.code})`}
      >
        {showCode ? f.code : ''}
      </span>
    );
  }

  const dims = 'h-7 w-7 text-[10px] rounded-md';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center font-extrabold tracking-wide shadow-md select-none ${dims}`}
      style={{
        background: `linear-gradient(145deg, ${f.primaryColor}, ${f.secondaryColor})`,
        color: isLightPrimary ? '#0b0e13' : '#ffffff',
        border: `1.5px solid ${f.accentColor}66`,
      }}
      title={`${f.name} (${f.code})`}
    >
      {showCode ? f.code : ''}
    </span>
  );
};
