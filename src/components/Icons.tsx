import React from 'react';

interface IconProps {
  className?: string;
}

export const IconClose: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
    <path strokeLinecap="round" d="M5 5l10 10M15 5L5 15" />
  </svg>
);

export const IconRotate: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className={className}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M16 10a6 6 0 11-1.76-4.24M16 4v4h-4" />
  </svg>
);

export const IconPanelToggle: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className={className}>
    <rect x="2.5" y="3.5" width="15" height="13" rx="1.5" />
    <path d="M12.5 3.5v13" />
  </svg>
);

export const IconCamera: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className={className}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 7.5A1.5 1.5 0 014.5 6h2l1.2-1.8h4.6L13.5 6h2A1.5 1.5 0 0117 7.5v7A1.5 1.5 0 0115.5 16h-11A1.5 1.5 0 013 14.5v-7z" />
    <circle cx="10" cy="11" r="2.6" />
  </svg>
);
