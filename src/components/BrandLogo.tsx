/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

interface BrandLogoProps {
  className?: string;
  iconOnly?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  layout?: 'inline' | 'stacked';
}

export const BrandLogo: React.FC<BrandLogoProps> = React.memo(({
  className = '',
  iconOnly = false,
  size = 'md',
  layout,
}) => {
  const sizeMap = {
    sm: { icon: 'w-7 h-7', text: 'text-sm' },
    md: { icon: 'w-8 h-8', text: 'text-[15px]' },
    lg: { icon: 'w-11 h-11', text: 'text-xl' },
    xl: { icon: 'w-14 h-14', text: 'text-2xl' },
  };

  const currentSize = sizeMap[size];
  const activeLayout = layout || (size === 'xl' || size === 'lg' ? 'stacked' : 'inline');

  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      {/* Institutional Geometric Emerald Mark */}
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${currentSize.icon} shrink-0`}
        aria-hidden="true"
      >
        <rect
          x="1"
          y="1"
          width="34"
          height="34"
          rx="8"
          fill="var(--brand-primary)"
        />
        <path
          d="M11 25V11H19.5C22.5376 11 25 13.4624 25 16.5C25 19.5376 22.5376 22 19.5 22H14.5V25H11Z"
          fill="var(--brand-fg)"
        />
        <rect x="14.5" y="14.25" width="4.75" height="4.5" rx="1.25" fill="var(--brand-primary)" />
      </svg>

      {!iconOnly &&
        (activeLayout === 'stacked' ? (
          <div className="flex flex-col text-left leading-tight tracking-tight">
            <span className={`${currentSize.text} font-bold text-[var(--text-primary)]`}>
              Paper Market
            </span>
            <span className="text-xs font-semibold text-[var(--brand-primary)]">
              Pro Terminal
            </span>
          </div>
        ) : (
          <span
            className={`font-bold tracking-tight ${currentSize.text} text-[var(--text-primary)] whitespace-nowrap shrink-0`}
          >
            Paper Market{' '}
            <span className="text-[var(--brand-primary)]">Pro</span>
          </span>
        ))}
    </div>
  );
});
