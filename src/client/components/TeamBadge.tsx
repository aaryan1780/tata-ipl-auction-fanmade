import React from 'react';
import { FRANCHISE_MAP } from '@shared/constants';
import type { FranchiseCode } from '@shared/types';

interface TeamBadgeProps {
  franchise: FranchiseCode;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showCode?: boolean;
}

const SIZE_MAP = {
  xs: 24,
  sm: 32,
  md: 44,
  lg: 60,
};

/**
 * Original geometric SVG crests for each of the 10 IPL franchises.
 */
export const TeamBadge: React.FC<TeamBadgeProps> = ({
  franchise,
  size = 'md',
  showCode = true,
}) => {
  const f = FRANCHISE_MAP[franchise];
  const px = SIZE_MAP[size];

  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-xl font-display font-bold shadow-md select-none"
      style={{
        width: px,
        height: px,
        background: `linear-gradient(145deg, ${f.primaryColor}, ${f.secondaryColor})`,
        border: `1.5px solid ${f.accentColor}88`,
        color: '#ffffff',
      }}
      title={`${f.name} (${f.code})`}
    >
      <svg
        viewBox="0 0 40 40"
        className="h-full w-full p-0.5"
        aria-hidden="true"
      >
        <polygon
          points="20,2 36,10 33,29 20,38 7,29 4,10"
          fill="rgba(8,13,26,0.35)"
          stroke={f.accentColor}
          strokeOpacity="0.65"
          strokeWidth="1.5"
        />
        {showCode && (
          <text
            x="20"
            y="24"
            textAnchor="middle"
            fill="#ffffff"
            fontSize={f.code.length > 3 ? '9.5' : '11.5'}
            fontWeight="800"
            fontFamily="Rajdhani, sans-serif"
            letterSpacing="0.4"
          >
            {f.code}
          </text>
        )}
      </svg>
    </span>
  );
};
