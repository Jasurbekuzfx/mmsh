import React from 'react';

interface BrandLogoProps {
  moduleName?: 'BOARD' | 'APP' | 'ADMIN' | 'BOT';
  compact?: boolean;
  showSlogan?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  moduleName = 'BOARD',
  compact = false,
  showSlogan = false,
}) => {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6335F5] to-[#4820D8] shadow-purple-glow">
        <svg viewBox="0 0 28 28" className="h-6 w-6 text-white" fill="none">
          <path
            d="M4 18V9.5C4 8.67 4.67 8 5.5 8H16.5C17.33 8 18 8.67 18 9.5V18"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M18 11.5H21.8C22.4 11.5 22.95 11.86 23.18 12.42L24.5 15.6V18H18"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="8.5" cy="19.5" r="2.2" fill="#20D997" />
          <circle cx="20.5" cy="19.5" r="2.2" fill="#20D997" />
          <path d="M7.5 12H14.5" stroke="#F2EFFF" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="text-lg font-extrabold tracking-tight text-[#17143D]">MMSH</span>
            <span className="rounded-lg bg-[#F2EFFF] px-2 py-0.5 text-xs font-bold tracking-wider text-[#6335F5]">
              {moduleName}
            </span>
          </div>
          {showSlogan && (
            <p className="text-[11px] font-medium text-[#77749A]">
              Smart Logistics. Real-Time Control.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
