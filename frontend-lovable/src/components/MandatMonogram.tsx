import React from 'react';

interface MandatMonogramProps {
  size?: number;
  className?: string;
}

export const MandatMonogram: React.FC<MandatMonogramProps> = ({ size = 32, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="3" fill="#171614" />
      <path
        d="M7.5 23V8.5L8.5 7.5L16 16.2L23.5 7.5L24.5 8.5V23H22V12.2L16 19L10 12.2V23H7.5Z"
        fill="#FCFBF8"
      />
      <rect x="7.5" y="24" width="17" height="1.6" rx="0.5" fill="#16379E" />
    </svg>
  );
};

export default MandatMonogram;
