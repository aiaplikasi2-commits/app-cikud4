import React, { useId } from 'react';

interface IconProps {
  className?: string;
}

export const AdminAvatarIcon: React.FC<IconProps> = ({
  className = 'w-11 h-11',
}) => {
  const uid = useId();
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-bg`} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E6F2FF" />
          <stop offset="1" stopColor="#BDD7FA" />
        </linearGradient>
        <linearGradient id={`${uid}-suit`} x1="20" y1="40" x2="44" y2="58" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2B4C7E" />
          <stop offset="1" stopColor="#162E54" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="31" fill={`url(#${uid}-bg)`} stroke="#93C5FD" strokeWidth="1.5" />
      <path d="M14 55C16.2 44.5 23.2 39.8 32 39.8C40.8 39.8 47.8 44.5 50 55" fill={`url(#${uid}-suit)`} />
      <path d="M26.5 39.8L32 49.5L37.5 39.8H26.5Z" fill="#FFFFFF" />
      <path d="M30.4 43.2L32 52L33.6 43.2L32 40.8L30.4 43.2Z" fill="#E11D48" />
      <rect x="28.5" y="33.5" width="7" height="7" rx="3.5" fill="#F2BFA0" />
      <circle cx="32" cy="25.5" r="9.6" fill="#F7CEB2" />
      <path
        d="M22.2 24.8C22.4 18.2 26.8 14 32 14C37.2 14 41.6 18.2 41.8 24.8C40.2 21 36.8 19.2 32 19.2C27.2 19.2 23.8 21 22.2 24.8Z"
        fill="#1E293B"
      />
      <circle cx="28.6" cy="25.5" r="1.2" fill="#1E293B" />
      <circle cx="35.4" cy="25.5" r="1.2" fill="#1E293B" />
      <path d="M29.4 29.6C30.4 30.8 33.6 30.8 34.6 29.6" stroke="#B45309" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
};

export const PengaturanIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-gear`} x1="18" y1="12" x2="60" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="0.55" stopColor="#D9F4FC" />
          <stop offset="1" stopColor="#8ECAE6" />
        </linearGradient>
        <linearGradient id={`${uid}-ring`} x1="28" y1="24" x2="50" y2="50" gradientUnits="userSpaceOnUse">
          <stop stopColor="#22B8CF" />
          <stop offset="1" stopColor="#0C7490" />
        </linearGradient>
        <linearGradient id={`${uid}-wrench`} x1="42" y1="18" x2="66" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F8FAFC" />
          <stop offset="1" stopColor="#94A3B8" />
        </linearGradient>
        <linearGradient id={`${uid}-handle`} x1="48" y1="42" x2="68" y2="66" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="1" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="69" rx="22" ry="4.5" fill="#083344" fillOpacity="0.16" />
      {/* 3D Gear */}
      <path
        d="M44.5 14L46.4 19.6C48.2 20.2 49.9 21.1 51.4 22.3L57 20.3L62.2 25.5L60.2 31.1C61.4 32.6 62.3 34.3 62.9 36.1L68.5 38V45.4L62.9 47.3C62.3 49.1 61.4 50.8 60.2 52.3L62.2 57.9L57 63.1L51.4 61.1C49.9 62.3 48.2 63.2 46.4 63.8L44.5 69.4H37.1L35.2 63.8C33.4 63.2 31.7 62.3 30.2 61.1L24.6 63.1L19.4 57.9L21.4 52.3C20.2 50.8 19.3 49.1 18.7 47.3L13.1 45.4V38L18.7 36.1C19.3 34.3 20.2 32.6 21.4 31.1L19.4 25.5L24.6 20.3L30.2 22.3C31.7 21.1 33.4 20.2 35.2 19.6L37.1 14H44.5Z"
        fill={`url(#${uid}-gear)`}
        stroke="#0E7490"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="40.8" cy="41.7" r="13.5" fill={`url(#${uid}-ring)`} stroke="#FFFFFF" strokeWidth="2.5" />
      <circle cx="40.8" cy="41.7" r="6.4" fill="#E0F7FA" />
      {/* Screwdriver / Tool Overlay */}
      <g transform="rotate(-12 56 46)">
        <rect x="52" y="18" width="4.5" height="24" rx="2" fill={`url(#${uid}-wrench)`} stroke="#475569" strokeWidth="1.2" />
        <rect x="49.5" y="40" width="9.5" height="22" rx="4.5" fill={`url(#${uid}-handle)`} stroke="#075985" strokeWidth="1.3" />
        <line x1="52.5" y1="44" x2="52.5" y2="58" stroke="#BAE6FD" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    </svg>
  );
};

export const SuratIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-folder`} x1="14" y1="16" x2="58" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFF7ED" />
          <stop offset="1" stopColor="#FDE6C4" />
        </linearGradient>
        <linearGradient id={`${uid}-env`} x1="16" y1="26" x2="54" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFD29D" />
          <stop offset="1" stopColor="#EE9B43" />
        </linearGradient>
        <linearGradient id={`${uid}-lens`} x1="46" y1="24" x2="68" y2="46" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E0F2FE" stopOpacity="0.92" />
          <stop offset="1" stopColor="#7DD3FC" stopOpacity="0.6" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="24" ry="4.5" fill="#431407" fillOpacity="0.18" />
      {/* Back Folder */}
      <path
        d="M16 20C16 17.8 17.8 16 20 16H33L37 21H57C59.2 21 61 22.8 61 25V54C61 56.2 59.2 58 57 58H20C17.8 58 16 56.2 16 54V20Z"
        fill="#D97706"
        stroke="#78350F"
        strokeWidth="1.4"
      />
      {/* Paper Sheet */}
      <rect x="21" y="19" width="35" height="28" rx="3" fill={`url(#${uid}-folder)`} stroke="#B45309" strokeWidth="1.2" />
      <line x1="27" y1="26" x2="49" y2="26" stroke="#D97706" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.45" />
      <line x1="27" y1="31.5" x2="45" y2="31.5" stroke="#D97706" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.35" />
      {/* Envelope Front */}
      <path
        d="M14 31C14 28.8 15.8 27 18 27H54C56.2 27 58 28.8 58 31V57C58 59.2 56.2 61 54 61H18C15.8 61 14 59.2 14 57V31Z"
        fill={`url(#${uid}-env)`}
        stroke="#78350F"
        strokeWidth="1.5"
      />
      <path d="M15 29L36 45L57 29" stroke="#78350F" strokeWidth="1.5" strokeLinejoin="round" />
      {/* Wax Seal */}
      <circle cx="36" cy="45" r="5.5" fill="#DC2626" stroke="#FFFFFF" strokeWidth="1.4" />
      <circle cx="36" cy="45" r="2.2" fill="#FCA5A5" />
      {/* Magnifier */}
      <line x1="62" y1="45" x2="70" y2="57" stroke="#64748B" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="56" cy="36" r="10.5" fill={`url(#${uid}-lens)`} stroke="#E2E8F0" strokeWidth="3" />
      <circle cx="56" cy="36" r="10.5" stroke="#475569" strokeWidth="1.1" />
      <path d="M51 31.5C52.5 29.8 55 29.2 57.5 29.6" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
};

export const SiswaIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-shirt`} x1="20" y1="44" x2="60" y2="66" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DBEAFE" />
        </linearGradient>
        <linearGradient id={`${uid}-hijab`} x1="32" y1="15" x2="48" y2="45" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#E2E8F0" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="26" ry="4.5" fill="#0C244E" fillOpacity="0.22" />
      {/* Left Boy */}
      <path d="M9 62C10 51.5 14.5 47 21 47C27.5 47 32 51.5 33 62Z" fill={`url(#${uid}-shirt)`} stroke="#1E3A8A" strokeWidth="1.3" />
      <path d="M18.5 47L21 53.5L23.5 47" fill="#DC2626" />
      <circle cx="21" cy="34.5" r="9.2" fill="#F6C8A8" stroke="#1E3A8A" strokeWidth="1.3" />
      <path d="M11.8 33.5C12.2 27.2 16 23.8 21 23.8C26 23.8 29.8 27.2 30.2 33.5C27.8 29.5 24.5 28.5 21 28.5C17.5 28.5 14.2 29.5 11.8 33.5Z" fill="#1E293B" />
      <rect x="14.2" y="32.8" width="5.4" height="4" rx="1.2" stroke="#1E293B" strokeWidth="1.2" fill="#FFFFFF" fillOpacity="0.35" />
      <rect x="22.4" y="32.8" width="5.4" height="4" rx="1.2" stroke="#1E293B" strokeWidth="1.2" fill="#FFFFFF" fillOpacity="0.35" />
      <line x1="19.6" y1="34.8" x2="22.4" y2="34.8" stroke="#1E293B" strokeWidth="1.2" />

      {/* Right Boy */}
      <path d="M47 62C48 51.5 52.5 47 59 47C65.5 47 70 51.5 71 62Z" fill={`url(#${uid}-shirt)`} stroke="#1E3A8A" strokeWidth="1.3" />
      <path d="M56.5 47L59 53.5L61.5 47" fill="#DC2626" />
      <circle cx="59" cy="34.5" r="9.2" fill="#F6C8A8" stroke="#1E3A8A" strokeWidth="1.3" />
      <path d="M49.8 33.5C50.2 27.2 54 23.8 59 23.8C64 23.8 67.8 27.2 68.2 33.5C65.8 29.5 62.5 28.5 59 28.5C55.5 28.5 52.2 29.5 49.8 33.5Z" fill="#334155" />
      <circle cx="55.8" cy="34.8" r="1.1" fill="#1E293B" />
      <circle cx="62.2" cy="34.8" r="1.1" fill="#1E293B" />
      <path d="M56.8 38.6C57.8 39.8 60.2 39.8 61.2 38.6" stroke="#B45309" strokeWidth="1.2" strokeLinecap="round" />

      {/* Center Girl with Hijab */}
      <path d="M26 64C27.2 52 32.5 47 40 47C47.5 47 52.8 52 54 64Z" fill="#FFFFFF" stroke="#1E3A8A" strokeWidth="1.5" />
      <path d="M37 47L40 54.5L43 47" fill="#DC2626" />
      <path d="M29 33C29 24.5 33.6 19.5 40 19.5C46.4 19.5 51 24.5 51 33V45.5C51 47.5 46.5 49 40 49C33.5 49 29 47.5 29 45.5V33Z" fill={`url(#${uid}-hijab)`} stroke="#1E3A8A" strokeWidth="1.4" />
      <circle cx="40" cy="34.2" r="8.4" fill="#F8CEB0" stroke="#9A3412" strokeWidth="0.8" />
      <circle cx="36.8" cy="33.8" r="1.2" fill="#1E293B" />
      <circle cx="43.2" cy="33.8" r="1.2" fill="#1E293B" />
      <path d="M37.5 37.8C38.8 39.2 41.2 39.2 42.5 37.8" stroke="#B45309" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
};

export const GuruIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-board`} x1="28" y1="16" x2="70" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#ECFDF5" />
        </linearGradient>
        <linearGradient id={`${uid}-blazer`} x1="12" y1="42" x2="40" y2="66" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6EE7B7" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#022C22" fillOpacity="0.24" />
      {/* Whiteboard */}
      <rect x="28" y="16" width="41" height="31" rx="4" fill={`url(#${uid}-board)`} stroke="#D1FAE5" strokeWidth="3" />
      <rect x="28" y="16" width="41" height="31" rx="4" stroke="#065F46" strokeWidth="1.2" />
      {/* Book graphic inside board */}
      <path d="M39 24C42 22.5 46 22.5 48.5 24.5C51 22.5 55 22.5 58 24V38C55 36.8 51 36.8 48.5 38.5C46 36.8 42 36.8 39 38V24Z" fill="#A7F3D0" stroke="#059669" strokeWidth="1.5" strokeLinejoin="round" />
      <line x1="48.5" y1="24.5" x2="48.5" y2="38.5" stroke="#059669" strokeWidth="1.4" />
      {/* Teacher figure */}
      <path d="M11 63C12.2 50 17.5 44.5 26 44.5C34.5 44.5 39.8 50 41 63Z" fill={`url(#${uid}-blazer)`} stroke="#064E3B" strokeWidth="1.5" />
      <path d="M22.5 44.5L26 52.5L29.5 44.5H22.5Z" fill="#FFFFFF" />
      <circle cx="26" cy="31" r="9.4" fill="#F6C8A8" stroke="#064E3B" strokeWidth="1.3" />
      <path d="M16.5 30.2C16.8 23.2 21 19.5 26 19.5C31 19.5 35.2 23.2 35.5 30.2C33 26.2 29.8 25 26 25C22.2 25 19 26.2 16.5 30.2Z" fill="#1E293B" />
      <circle cx="22.8" cy="31" r="1.2" fill="#1E293B" />
      <circle cx="29.2" cy="31" r="1.2" fill="#1E293B" />
      <path d="M23.5 35C24.8 36.3 27.2 36.3 28.5 35" stroke="#B45309" strokeWidth="1.3" strokeLinecap="round" />
      {/* Pointer stick */}
      <line x1="36" y1="53" x2="54" y2="34" stroke="#FEF08A" strokeWidth="2.8" strokeLinecap="round" />
      <line x1="36" y1="53" x2="54" y2="34" stroke="#B45309" strokeWidth="0.9" strokeLinecap="round" />
    </svg>
  );
};

export const TendikIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-jacket`} x1="24" y1="42" x2="56" y2="66" gradientUnits="userSpaceOnUse">
          <stop stopColor="#C4B5FD" />
          <stop offset="1" stopColor="#7C3AED" />
        </linearGradient>
        <linearGradient id={`${uid}-clip`} x1="14" y1="36" x2="32" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#475569" />
          <stop offset="1" stopColor="#1E293B" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="24" ry="4.5" fill="#2E1065" fillOpacity="0.24" />
      {/* Chat bubble accent */}
      <rect x="52" y="18" width="16" height="12" rx="3.5" fill="#DDD6FE" stroke="#6D28D9" strokeWidth="1.2" />
      <line x1="56" y1="22.5" x2="64" y2="22.5" stroke="#6D28D9" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="56" y1="26" x2="62" y2="26" stroke="#7C3AED" strokeWidth="1.6" strokeLinecap="round" />
      {/* Staff person */}
      <path d="M24 63C25.2 50 31.2 44.5 40 44.5C48.8 44.5 54.8 50 56 63Z" fill={`url(#${uid}-jacket)`} stroke="#4C1D95" strokeWidth="1.4" />
      <path d="M36 44.5L40 53L44 44.5H36Z" fill="#FFFFFF" />
      <circle cx="40" cy="30.5" r="9.6" fill="#F5C4A2" stroke="#4C1D95" strokeWidth="1.3" />
      <path d="M30 33.5C30 23.5 34 18.5 40 18.5C46 18.5 50 23.5 50 33.5C48 27.5 44.5 25.5 40 25.5C35.5 25.5 32 27.5 30 33.5Z" fill="#1E293B" />
      {/* Clipboard on left */}
      <rect x="13" y="37" width="19" height="24" rx="3" fill={`url(#${uid}-clip)`} stroke="#FFFFFF" strokeWidth="1.5" />
      <rect x="18" y="34" width="9" height="5" rx="1.5" fill="#CBD5E1" stroke="#334155" strokeWidth="1.1" />
      <rect x="16" y="42" width="13" height="15" rx="1.5" fill="#FFFFFF" />
      <line x1="18.5" y1="46" x2="26.5" y2="46" stroke="#7C3AED" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="18.5" y1="50" x2="26.5" y2="50" stroke="#94A3B8" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="18.5" y1="54" x2="23.5" y2="54" stroke="#94A3B8" strokeWidth="1.6" strokeLinecap="round" />
      {/* Floating Pen */}
      <g transform="rotate(35 64 42)">
        <rect x="61" y="32" width="5" height="19" rx="2.5" fill="#C4B5FD" stroke="#4C1D95" strokeWidth="1.2" />
        <path d="M61.5 50L63.5 55L65.5 50H61.5Z" fill="#FDE047" />
      </g>
    </svg>
  );
};

export const AbsenSiswaIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-cal`} x1="20" y1="18" x2="62" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#F1F5F9" />
        </linearGradient>
        <linearGradient id={`${uid}-top`} x1="20" y1="16" x2="60" y2="29" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FB7185" />
          <stop offset="1" stopColor="#E11D48" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#4C0519" fillOpacity="0.22" />
      {/* Main Calendar */}
      <rect x="20" y="18" width="40" height="39" rx="5" fill={`url(#${uid}-cal)`} stroke="#475569" strokeWidth="1.4" />
      <path d="M20 23C20 20.2 22.2 18 25 18H55C57.8 18 60 20.2 60 23V29H20V23Z" fill={`url(#${uid}-top)`} />
      <rect x="28" y="14" width="4.5" height="8" rx="2.2" fill="#E2E8F0" stroke="#475569" strokeWidth="1.2" />
      <rect x="47.5" y="14" width="4.5" height="8" rx="2.2" fill="#E2E8F0" stroke="#475569" strokeWidth="1.2" />
      {/* Grid dots */}
      <rect x="26" y="34" width="5.5" height="5" rx="1.2" fill="#CBD5E1" />
      <rect x="34" y="34" width="5.5" height="5" rx="1.2" fill="#CBD5E1" />
      <rect x="42" y="34" width="5.5" height="5" rx="1.2" fill="#CBD5E1" />
      <rect x="50" y="34" width="5.5" height="5" rx="1.2" fill="#CBD5E1" />
      <rect x="26" y="42" width="5.5" height="5" rx="1.2" fill="#CBD5E1" />
      <rect x="34" y="42" width="5.5" height="5" rx="1.2" fill="#16A34A" />
      <rect x="42" y="42" width="5.5" height="5" rx="1.2" fill="#CBD5E1" />
      {/* Checklist Mini Card Left */}
      <rect x="10" y="36" width="18" height="22" rx="3.5" fill="#FFFFFF" stroke="#9F1239" strokeWidth="1.3" />
      <path d="M13.5 43L15.2 44.7L18 41.8" stroke="#16A34A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="20" y1="43.5" x2="25" y2="43.5" stroke="#94A3B8" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M13.5 50.5L15.2 52.2L18 49.3" stroke="#16A34A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="20" y1="51" x2="25" y2="51" stroke="#94A3B8" strokeWidth="1.6" strokeLinecap="round" />
      {/* Clock Badge Bottom Right */}
      <circle cx="58" cy="54" r="11" fill="#FFFFFF" stroke="#6366F1" strokeWidth="2.8" />
      <circle cx="58" cy="54" r="8" fill="#EEF2FF" />
      <path d="M58 49.5V54L61.5 56" stroke="#312E81" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const ManajemenAkunIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-card`} x1="14" y1="22" x2="58" y2="56" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" stopOpacity="0.96" />
          <stop offset="1" stopColor="#DBEAFE" stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id={`${uid}-key`} x1="42" y1="40" x2="66" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE047" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="24" ry="4.5" fill="#1E1B4B" fillOpacity="0.22" />
      {/* ID Card */}
      <rect x="14" y="24" width="44" height="32" rx="5" fill={`url(#${uid}-card)`} stroke="#4338CA" strokeWidth="1.5" />
      {/* Avatar in ID card */}
      <rect x="20" y="31" width="15" height="17" rx="3" fill="#C7D2FE" />
      <circle cx="27.5" cy="37" r="3.4" fill="#4338CA" />
      <path d="M22.2 46C22.8 42.8 24.8 41.5 27.5 41.5C30.2 41.5 32.2 42.8 32.8 46" fill="#4338CA" />
      {/* Card Lines */}
      <line x1="39" y1="35" x2="52" y2="35" stroke="#6366F1" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="39" y1="40.5" x2="50" y2="40.5" stroke="#818CF8" strokeWidth="2" strokeLinecap="round" />
      <line x1="39" y1="45.5" x2="47" y2="45.5" stroke="#A5B4FC" strokeWidth="2" strokeLinecap="round" />
      {/* Security Shield */}
      <path
        d="M44 12L54 16V24C54 30.2 49.6 35.6 44 37.5C38.4 35.6 34 30.2 34 24V16L44 12Z"
        fill="#3B82F6"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M40.5 24.5L43 27L48 21.8" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      {/* Golden Key */}
      <g transform="rotate(-32 54 53)">
        <circle cx="47" cy="53" r="6.5" fill={`url(#${uid}-key)`} stroke="#92400E" strokeWidth="1.3" />
        <circle cx="47" cy="53" r="2.2" fill="#FEF9C3" />
        <rect x="53" y="51" width="15" height="4" rx="2" fill={`url(#${uid}-key)`} stroke="#92400E" strokeWidth="1.2" />
        <rect x="61" y="55" width="3" height="3.5" rx="1" fill="#F59E0B" />
        <rect x="65" y="55" width="2.8" height="2.8" rx="0.8" fill="#F59E0B" />
      </g>
    </svg>
  );
};

export const AgendaHarianIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-book`} x1="16" y1="16" x2="62" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#ECFDF5" />
        </linearGradient>
        <linearGradient id={`${uid}-hdr`} x1="18" y1="14" x2="58" y2="29" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F59E0B" />
          <stop offset="1" stopColor="#EA580C" />
        </linearGradient>
        <linearGradient id={`${uid}-badge`} x1="48" y1="42" x2="68" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#042F2E" fillOpacity="0.24" />
      {/* Back Page */}
      <rect x="20" y="18" width="42" height="42" rx="6" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.2" />
      {/* Main Calendar/Agenda Card */}
      <rect x="16" y="15" width="42" height="43" rx="6" fill={`url(#${uid}-book)`} stroke="#0F766E" strokeWidth="1.5" />
      {/* Header Band */}
      <path d="M16 21C16 17.7 18.7 15 22 15H52C55.3 15 58 17.7 58 21V28H16V21Z" fill={`url(#${uid}-hdr)`} />
      {/* Spiral Rings */}
      <rect x="24" y="11" width="4.5" height="8" rx="2.2" fill="#F8FAFC" stroke="#475569" strokeWidth="1.2" />
      <rect x="35" y="11" width="4.5" height="8" rx="2.2" fill="#F8FAFC" stroke="#475569" strokeWidth="1.2" />
      <rect x="46" y="11" width="4.5" height="8" rx="2.2" fill="#F8FAFC" stroke="#475569" strokeWidth="1.2" />
      {/* Agenda Rows */}
      <circle cx="23.5" cy="34.5" r="2.2" fill="#0D9488" />
      <line x1="28.5" y1="34.5" x2="49" y2="34.5" stroke="#0F766E" strokeWidth="2.3" strokeLinecap="round" />
      <circle cx="23.5" cy="42.5" r="2.2" fill="#F59E0B" />
      <line x1="28.5" y1="42.5" x2="45" y2="42.5" stroke="#64748B" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="23.5" cy="50.5" r="2.2" fill="#3B82F6" />
      <line x1="28.5" y1="50.5" x2="41" y2="50.5" stroke="#94A3B8" strokeWidth="2.2" strokeLinecap="round" />
      {/* Checkmark Floating Badge */}
      <circle cx="57" cy="52" r="11.5" fill={`url(#${uid}-badge)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <path d="M52 52.2L55.5 55.7L62.2 48.5" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const LaporanIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-sheet`} x1="16" y1="14" x2="58" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#F1F5F9" />
        </linearGradient>
        <linearGradient id={`${uid}-clip`} x1="28" y1="10" x2="48" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE047" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id={`${uid}-send`} x1="46" y1="42" x2="68" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="1" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#1E1B4B" fillOpacity="0.24" />
      {/* Back sheet */}
      <rect x="21" y="17" width="38" height="44" rx="5" fill="#CBD5E1" stroke="#475569" strokeWidth="1.2" />
      {/* Main clipboard sheet */}
      <rect x="16" y="14" width="40" height="46" rx="5.5" fill={`url(#${uid}-sheet)`} stroke="#334155" strokeWidth="1.5" />
      {/* Top Clip */}
      <rect x="28" y="10" width="16" height="7" rx="3" fill={`url(#${uid}-clip)`} stroke="#92400E" strokeWidth="1.2" />
      {/* Report Bars & Lines */}
      <rect x="22" y="24" width="28" height="10" rx="2.5" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="1" />
      <rect x="25" y="29" width="4" height="3.5" rx="0.8" fill="#60A5FA" />
      <rect x="31" y="27" width="4" height="5.5" rx="0.8" fill="#2563EB" />
      <rect x="37" y="25.5" width="4" height="7" rx="0.8" fill="#F59E0B" />
      <rect x="43" y="28" width="4" height="4.5" rx="0.8" fill="#10B981" />
      <line x1="23" y1="40" x2="48" y2="40" stroke="#334155" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="23" y1="46.5" x2="43" y2="46.5" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
      <line x1="23" y1="53" x2="39" y2="53" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
      {/* Deadline / Send Badge */}
      <circle cx="57" cy="52" r="11.5" fill={`url(#${uid}-send)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <path d="M52 52.5L62.5 47.5L59 58L56.8 54L52 52.5Z" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="0.8" strokeLinejoin="round" />
    </svg>
  );
};

export const SarprasIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-box`} x1="14" y1="22" x2="54" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DBEAFE" />
        </linearGradient>
        <linearGradient id={`${uid}-book`} x1="40" y1="20" x2="68" y2="58" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="1" stopColor="#0369A1" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#082F49" fillOpacity="0.24" />
      {/* Book Stack Right */}
      <rect x="38" y="18" width="28" height="40" rx="4.5" fill={`url(#${uid}-book)`} stroke="#FFFFFF" strokeWidth="2" />
      <rect x="43" y="24" width="18" height="4.5" rx="2" fill="#BAE6FD" />
      <rect x="43" y="32" width="14" height="3.5" rx="1.5" fill="#E0F2FE" fillOpacity="0.85" />
      {/* Inventory Box Left */}
      <rect x="13" y="27" width="35" height="33" rx="5" fill={`url(#${uid}-box)`} stroke="#0C4A6E" strokeWidth="1.5" />
      <path d="M13 36H48" stroke="#0284C7" strokeWidth="2" />
      <rect x="25" y="31" width="11" height="3" rx="1.5" fill="#0369A1" />
      {/* Check Tag */}
      <circle cx="57" cy="54" r="11" fill="#10B981" stroke="#FFFFFF" strokeWidth="2.4" />
      <path d="M52.5 54L55.6 57.2L61.8 50.8" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const PiketArsipIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-folder`} x1="14" y1="16" x2="62" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#FCE7F3" />
        </linearGradient>
        <linearGradient id={`${uid}-shield`} x1="46" y1="38" x2="68" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FB7185" />
          <stop offset="1" stopColor="#BE123C" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#4C0519" fillOpacity="0.22" />
      <path
        d="M15 21C15 18.2 17.2 16 20 16H34L38 21H59C61.8 21 64 23.2 64 26V55C64 57.8 61.8 60 59 60H20C17.2 60 15 57.8 15 55V21Z"
        fill={`url(#${uid}-folder)`}
        stroke="#881337"
        strokeWidth="1.5"
      />
      <rect x="22" y="29" width="24" height="5" rx="2" fill="#FDA4AF" />
      <line x1="22" y1="40" x2="48" y2="40" stroke="#9F1239" strokeWidth="2.3" strokeLinecap="round" strokeOpacity="0.7" />
      <line x1="22" y1="47" x2="42" y2="47" stroke="#BE123C" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.5" />
      <circle cx="57" cy="51" r="11.5" fill={`url(#${uid}-shield)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <path d="M57 45.5V56.5M51.5 51H62.5" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
};

export const SppdIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-paper`} x1="14" y1="12" x2="54" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DBEAFE" />
        </linearGradient>
        <linearGradient id={`${uid}-stamp`} x1="44" y1="38" x2="68" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FBBF24" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#1E3A8A" fillOpacity="0.22" />
      {/* Back sheet */}
      <rect x="21" y="16" width="38" height="44" rx="5" fill="#93C5FD" stroke="#1E40AF" strokeWidth="1.2" />
      {/* Main SPPD Sheet */}
      <rect x="15" y="13" width="39" height="46" rx="5" fill={`url(#${uid}-paper)`} stroke="#1E3A8A" strokeWidth="1.5" />
      {/* Kop Bar */}
      <rect x="20" y="19" width="29" height="5" rx="2" fill="#1D4ED8" />
      {/* Travel Lines */}
      <line x1="20" y1="30" x2="48" y2="30" stroke="#1E40AF" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="20" y1="37" x2="44" y2="37" stroke="#64748B" strokeWidth="2" strokeLinecap="round" />
      <line x1="20" y1="44" x2="39" y2="44" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
      {/* Route / Travel Compass Pin Badge */}
      <circle cx="56" cy="50" r="12.5" fill={`url(#${uid}-stamp)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <path
        d="M56 41.8C52.6 41.8 49.8 44.5 49.8 47.9C49.8 52.3 56 58.2 56 58.2C56 58.2 62.2 52.3 62.2 47.9C62.2 44.5 59.4 41.8 56 41.8Z"
        fill="#FFFFFF"
      />
      <circle cx="56" cy="47.8" r="2.3" fill="#D97706" />
    </svg>
  );
};

export const MutasiSiswaIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-card`} x1="14" y1="14" x2="62" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#D1FAE5" />
        </linearGradient>
        <linearGradient id={`${uid}-badge`} x1="46" y1="40" x2="68" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#064E3B" fillOpacity="0.22" />
      <rect x="14" y="15" width="46" height="44" rx="7" fill={`url(#${uid}-card)`} stroke="#065F46" strokeWidth="1.5" />
      {/* Incoming / Outgoing Arrows */}
      <path d="M23 30H45M45 30L39.5 24.5M45 30L39.5 35.5" stroke="#059669" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M51 44H29M29 44L34.5 38.5M29 44L34.5 49.5" stroke="#D97706" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {/* Synced Student Badge */}
      <circle cx="57" cy="51" r="11.5" fill={`url(#${uid}-badge)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <circle cx="57" cy="48.5" r="3" fill="#FFFFFF" />
      <path d="M51.8 55.8C52.6 53.6 54.6 52.5 57 52.5C59.4 52.5 61.4 53.6 62.2 55.8" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
};

export const PengumumanIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-board`} x1="14" y1="16" x2="62" y2="58" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#FFE4E6" />
        </linearGradient>
        <linearGradient id={`${uid}-horn`} x1="42" y1="36" x2="68" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FB7185" />
          <stop offset="1" stopColor="#BE123C" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#881337" fillOpacity="0.22" />
      <rect x="13" y="16" width="48" height="42" rx="7" fill={`url(#${uid}-board)`} stroke="#9F1239" strokeWidth="1.5" />
      <rect x="19" y="23" width="26" height="5" rx="2.5" fill="#E11D48" />
      <line x1="19" y1="34" x2="46" y2="34" stroke="#881337" strokeWidth="2.4" strokeLinecap="round" strokeOpacity="0.7" />
      <line x1="19" y1="41" x2="39" y2="41" stroke="#BE123C" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.5" />
      <circle cx="56" cy="49" r="12" fill={`url(#${uid}-horn)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <path d="M51 50.5L60.5 44.5V54.5L51 50.5Z" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M50 48.2V51.8" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
};

export const LinkTerkaitIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-window`} x1="12" y1="15" x2="62" y2="58" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#E0E7FF" />
        </linearGradient>
        <linearGradient id={`${uid}-badge`} x1="44" y1="38" x2="68" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#1E1B4B" fillOpacity="0.24" />
      <rect x="13" y="16" width="48" height="42" rx="7" fill={`url(#${uid}-window)`} stroke="#312E81" strokeWidth="1.5" />
      {/* Browser Top Bar */}
      <path d="M13 23C13 19.134 16.134 16 20 16H54C57.866 16 61 19.134 61 23V25H13V23Z" fill="#4F46E5" />
      <circle cx="19" cy="20.5" r="1.5" fill="#C7D2FE" />
      <circle cx="24" cy="20.5" r="1.5" fill="#C7D2FE" />
      {/* Chain Link Graphic */}
      <path
        d="M31.5 42.5L28 46C25.8 48.2 22.2 48.2 20 46C17.8 43.8 17.8 40.2 20 38L24.5 33.5C26.7 31.3 30.3 31.3 32.5 33.5"
        stroke="#4338CA"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M27.5 36.5L31 33C33.2 30.8 36.8 30.8 39 33C41.2 35.2 41.2 38.8 39 41L34.5 45.5C32.3 47.7 28.7 47.7 26.5 45.5"
        stroke="#2563EB"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* Launch Badge */}
      <circle cx="56" cy="49" r="12" fill={`url(#${uid}-badge)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <path d="M52 53L60 45M60 45H54M60 45V51" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const NipdValidasiIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-card`} x1="12" y1="15" x2="62" y2="58" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DBEAFE" />
        </linearGradient>
        <linearGradient id={`${uid}-shield`} x1="44" y1="36" x2="68" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#1E3A8A" fillOpacity="0.24" />
      <rect x="13" y="16" width="48" height="42" rx="7" fill={`url(#${uid}-card)`} stroke="#1E40AF" strokeWidth="1.5" />
      <rect x="19" y="22" width="36" height="9" rx="3" fill="#1D4ED8" />
      <text x="37" y="28.5" textAnchor="middle" fill="#FFFFFF" fontSize="6.5" fontWeight="bold" fontFamily="monospace">
        2627-01
      </text>
      <line x1="19" y1="38" x2="43" y2="38" stroke="#1E3A8A" strokeWidth="2.6" strokeLinecap="round" strokeOpacity="0.72" />
      <line x1="19" y1="45" x2="38" y2="45" stroke="#2563EB" strokeWidth="2.4" strokeLinecap="round" strokeOpacity="0.52" />
      <circle cx="56" cy="49" r="12" fill={`url(#${uid}-shield)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <path d="M51 49.2L54.5 52.8L61.5 45.5" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const ProposalIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-paper`} x1="14" y1="12" x2="54" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#ECFDF5" />
        </linearGradient>
        <linearGradient id={`${uid}-badge`} x1="44" y1="36" x2="68" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE047" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#064E3B" fillOpacity="0.24" />
      {/* Back sheet */}
      <rect x="21" y="16" width="38" height="44" rx="5" fill="#A7F3D0" stroke="#065F46" strokeWidth="1.2" />
      {/* Main proposal document */}
      <rect x="15" y="13" width="39" height="46" rx="5" fill={`url(#${uid}-paper)`} stroke="#064E3B" strokeWidth="1.5" />
      {/* Kop / Cover header bar */}
      <rect x="20" y="19" width="29" height="6" rx="2" fill="#059669" />
      {/* Formal proposal lines */}
      <line x1="20" y1="31" x2="46" y2="31" stroke="#065F46" strokeWidth="2.3" strokeLinecap="round" />
      <line x1="20" y1="37.5" x2="43" y2="37.5" stroke="#64748B" strokeWidth="2" strokeLinecap="round" />
      <line x1="20" y1="44" x2="39" y2="44" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
      <rect x="20" y="49" width="16" height="5" rx="1.8" fill="#D1FAE5" stroke="#10B981" strokeWidth="1" />
      {/* AI Sparkle Star Badge */}
      <circle cx="56" cy="50" r="12.5" fill={`url(#${uid}-badge)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <path
        d="M56 41.5L58 47.5L64 49.5L58 51.5L56 57.5L54 51.5L48 49.5L54 47.5L56 41.5Z"
        fill="#FFFFFF"
      />
    </svg>
  );
};

export const TanpaNipdIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-card`} x1="12" y1="15" x2="62" y2="58" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#FEF3C7" />
        </linearGradient>
        <linearGradient id={`${uid}-alert`} x1="44" y1="36" x2="68" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FB7185" />
          <stop offset="1" stopColor="#E11D48" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#78350F" fillOpacity="0.22" />
      <rect x="13" y="16" width="48" height="42" rx="7" fill={`url(#${uid}-card)`} stroke="#B45309" strokeWidth="1.5" />
      <rect x="19" y="22" width="36" height="9" rx="3" fill="#D97706" />
      <text x="37" y="28.5" textAnchor="middle" fill="#FFFFFF" fontSize="6.5" fontWeight="bold" fontFamily="monospace">
        ---- -- ---
      </text>
      <circle cx="24" cy="40.5" r="3.4" fill="#F59E0B" />
      <line x1="30" y1="38.5" x2="43" y2="38.5" stroke="#92400E" strokeWidth="2.4" strokeLinecap="round" strokeOpacity="0.72" />
      <line x1="30" y1="44.5" x2="40" y2="44.5" stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.52" />
      <circle cx="56" cy="49" r="12" fill={`url(#${uid}-alert)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <line x1="56" y1="43.5" x2="56" y2="50.5" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="56" cy="54.5" r="1.6" fill="#FFFFFF" />
    </svg>
  );
};

export const NotulenIcon: React.FC<IconProps> = ({
  className = 'w-16 h-16',
}) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-pad`} x1="14" y1="14" x2="58" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#E0F2FE" />
        </linearGradient>
        <linearGradient id={`${uid}-head`} x1="16" y1="12" x2="56" y2="26" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="1" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id={`${uid}-pen`} x1="46" y1="32" x2="70" y2="58" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FBBF24" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#0C4A6E" fillOpacity="0.24" />
      <rect x="20" y="16" width="39" height="45" rx="5" fill="#7DD3FC" stroke="#0369A1" strokeWidth="1.2" />
      <rect x="14" y="13" width="40" height="46" rx="5.5" fill={`url(#${uid}-pad)`} stroke="#075985" strokeWidth="1.5" />
      <path d="M14 18.5C14 15.462 16.462 13 19.5 13H48.5C51.538 13 54 15.462 54 18.5V24H14V18.5Z" fill={`url(#${uid}-head)`} />
      <rect x="22" y="10" width="4.5" height="7" rx="2.2" fill="#F8FAFC" stroke="#0369A1" strokeWidth="1.2" />
      <rect x="32" y="10" width="4.5" height="7" rx="2.2" fill="#F8FAFC" stroke="#0369A1" strokeWidth="1.2" />
      <rect x="42" y="10" width="4.5" height="7" rx="2.2" fill="#F8FAFC" stroke="#0369A1" strokeWidth="1.2" />
      <circle cx="21" cy="31.5" r="2" fill="#0284C7" />
      <line x1="26" y1="31.5" x2="46" y2="31.5" stroke="#075985" strokeWidth="2.3" strokeLinecap="round" />
      <circle cx="21" cy="39" r="2" fill="#10B981" />
      <line x1="26" y1="39" x2="44" y2="39" stroke="#475569" strokeWidth="2" strokeLinecap="round" />
      <circle cx="21" cy="46.5" r="2" fill="#F59E0B" />
      <line x1="26" y1="46.5" x2="40" y2="46.5" stroke="#64748B" strokeWidth="2" strokeLinecap="round" />
      <circle cx="56" cy="50" r="12" fill={`url(#${uid}-pen)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <path d="M51.5 54.5L53 49.5L59.5 43L63 46.5L56.5 53L51.5 54.5Z" fill="#FFFFFF" stroke="#92400E" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
};

export const PpdbIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-doc`} x1="14" y1="12" x2="58" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DBEAFE" />
        </linearGradient>
        <linearGradient id={`${uid}-plus`} x1="45" y1="38" x2="68" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#1E3A8A" fillOpacity="0.22" />
      <rect x="14" y="13" width="44" height="47" rx="7" fill={`url(#${uid}-doc)`} stroke="#1E40AF" strokeWidth="1.5" />
      <circle cx="30" cy="27" r="6" fill="#2563EB" />
      <path d="M21 41C21 36.8 25 34.5 30 34.5C35 34.5 39 36.8 39 41" fill="#3B82F6" />
      <line x1="20" y1="47" x2="46" y2="47" stroke="#1E3A8A" strokeWidth="2.4" strokeLinecap="round" strokeOpacity="0.7" />
      <line x1="20" y1="53" x2="39" y2="53" stroke="#64748B" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.6" />
      <circle cx="56" cy="50" r="12" fill={`url(#${uid}-plus)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <path d="M56 44.5V55.5M50.5 50H61.5" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
};

export const RekapAbsensiIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-bg`} x1="12" y1="14" x2="62" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#FFE4E6" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#881337" fillOpacity="0.22" />
      <rect x="13" y="15" width="54" height="45" rx="7" fill={`url(#${uid}-bg)`} stroke="#BE123C" strokeWidth="1.5" />
      <rect x="19" y="21" width="42" height="7" rx="2.5" fill="#E11D48" />
      <rect x="21" y="34" width="8" height="19" rx="2.5" fill="#34D399" />
      <rect x="33" y="39" width="8" height="14" rx="2.5" fill="#FBBF24" />
      <rect x="45" y="31" width="8" height="22" rx="2.5" fill="#38BDF8" />
    </svg>
  );
};

export const PrestasiIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-cup`} x1="24" y1="14" x2="56" y2="54" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE047" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="23" ry="4.5" fill="#78350F" fillOpacity="0.24" />
      <path d="M25 20H18C18 30 22 36 28 36" stroke="#F59E0B" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M55 20H62C62 30 58 36 52 36" stroke="#F59E0B" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M26 16H54V31C54 40 48 47 40 47C32 47 26 40 26 31V16Z" fill={`url(#${uid}-cup)`} stroke="#92400E" strokeWidth="1.5" />
      <rect x="36" y="47" width="8" height="9" fill="#D97706" />
      <rect x="29" y="56" width="22" height="6" rx="2.5" fill="#78350F" />
      <path d="M40 23L42.2 27.6L47.2 28.3L43.6 31.8L44.5 36.8L40 34.4L35.5 36.8L36.4 31.8L32.8 28.3L37.8 27.6L40 23Z" fill="#FFFFFF" />
    </svg>
  );
};

export const AlumniIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-cap`} x1="16" y1="18" x2="64" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="1" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="24" ry="4.5" fill="#1E3A8A" fillOpacity="0.22" />
      <path d="M40 17L68 30L40 43L12 30L40 17Z" fill={`url(#${uid}-cap)`} stroke="#1E3A8A" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M24 36V49C24 53.5 31 57 40 57C49 57 56 53.5 56 49V36" fill="#DBEAFE" stroke="#1D4ED8" strokeWidth="1.6" />
      <line x1="62" y1="33" x2="62" y2="52" stroke="#F59E0B" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="62" cy="54" r="3" fill="#F59E0B" />
    </svg>
  );
};

export const PembagianTugasIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-board`} x1="14" y1="14" x2="62" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#ECFDF5" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#065F46" fillOpacity="0.22" />
      <rect x="14" y="15" width="52" height="46" rx="7" fill={`url(#${uid}-board)`} stroke="#047857" strokeWidth="1.5" />
      <rect x="28" y="11" width="24" height="8" rx="3" fill="#059669" />
      <path d="M22 30L25.5 33.5L31 28" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="36" y1="31" x2="58" y2="31" stroke="#065F46" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M22 41L25.5 44.5L31 39" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="36" y1="42" x2="55" y2="42" stroke="#475569" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="26" cy="52" r="3" fill="#10B981" />
      <line x1="36" y1="52" x2="52" y2="52" stroke="#64748B" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
};

export const PerangkatAjarIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-cover`} x1="16" y1="14" x2="58" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#F3E8FF" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="24" ry="4.5" fill="#4C1D95" fillOpacity="0.22" />
      <rect x="21" y="17" width="42" height="44" rx="5" fill="#C4B5FD" stroke="#6D28D9" strokeWidth="1.2" />
      <rect x="16" y="13" width="42" height="46" rx="5.5" fill={`url(#${uid}-cover)`} stroke="#5B21B6" strokeWidth="1.5" />
      <rect x="16" y="13" width="9" height="46" rx="3" fill="#7C3AED" />
      <rect x="30" y="21" width="22" height="7" rx="2.5" fill="#8B5CF6" />
      <line x1="30" y1="35" x2="52" y2="35" stroke="#5B21B6" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="30" y1="42" x2="49" y2="42" stroke="#64748B" strokeWidth="2" strokeLinecap="round" />
      <line x1="30" y1="49" x2="45" y2="49" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
};

export const JadwalPelajaranIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-grid`} x1="12" y1="16" x2="62" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#E0F2FE" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#0369A1" fillOpacity="0.22" />
      <rect x="13" y="15" width="54" height="45" rx="7" fill={`url(#${uid}-grid)`} stroke="#0369A1" strokeWidth="1.5" />
      <rect x="13" y="15" width="54" height="12" rx="6" fill="#0284C7" />
      <rect x="20" y="32" width="12" height="8" rx="2" fill="#38BDF8" />
      <rect x="35" y="32" width="12" height="8" rx="2" fill="#34D399" />
      <rect x="50" y="32" width="11" height="8" rx="2" fill="#FBBF24" />
      <rect x="20" y="44" width="12" height="8" rx="2" fill="#818CF8" />
      <rect x="35" y="44" width="12" height="8" rx="2" fill="#FB7185" />
      <rect x="50" y="44" width="11" height="8" rx="2" fill="#2DD4BF" />
    </svg>
  );
};

export const ERaporIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-rapor`} x1="14" y1="14" x2="58" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#EEF2FF" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#312E81" fillOpacity="0.22" />
      <rect x="14" y="14" width="46" height="46" rx="7" fill={`url(#${uid}-rapor)`} stroke="#3730A3" strokeWidth="1.5" />
      <rect x="20" y="21" width="34" height="8" rx="2.5" fill="#4F46E5" />
      <line x1="20" y1="36" x2="43" y2="36" stroke="#312E81" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="20" y1="43" x2="40" y2="43" stroke="#64748B" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="20" y1="50" x2="36" y2="50" stroke="#94A3B8" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="56" cy="49" r="12" fill="#10B981" stroke="#FFFFFF" strokeWidth="2.4" />
      <text x="56" y="53" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="bold">
        A+
      </text>
    </svg>
  );
};

export const AbsensiEkskulIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-ekskul`} x1="14" y1="14" x2="62" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#FEF3C7" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#92400E" fillOpacity="0.22" />
      <rect x="14" y="15" width="46" height="46" rx="7" fill={`url(#${uid}-ekskul)`} stroke="#B45309" strokeWidth="1.5" />
      <path d="M37 22L40.5 29L48 30L42.5 35.3L43.8 42.8L37 39.2L30.2 42.8L31.5 35.3L26 30L33.5 29L37 22Z" fill="#F59E0B" />
      <line x1="21" y1="50" x2="45" y2="50" stroke="#92400E" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="56" cy="49" r="12" fill="#0EA5E9" stroke="#FFFFFF" strokeWidth="2.4" />
      <path d="M51 49.5L54.5 53L61.5 45.5" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const KalenderPendidikanIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-cal`} x1="14" y1="16" x2="62" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#CCFBF1" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#134E4A" fillOpacity="0.22" />
      <rect x="14" y="18" width="52" height="42" rx="7" fill={`url(#${uid}-cal)`} stroke="#0F766E" strokeWidth="1.5" />
      <rect x="14" y="18" width="52" height="12" rx="6" fill="#0D9488" />
      <rect x="24" y="12" width="5" height="9" rx="2.5" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.4" />
      <rect x="51" y="12" width="5" height="9" rx="2.5" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.4" />
      <text x="40" y="51" textAnchor="middle" fill="#134E4A" fontSize="16" fontWeight="900" fontFamily="sans-serif">
        26
      </text>
    </svg>
  );
};

export const HakAksesIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-shield`} x1="20" y1="12" x2="60" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#E2E8F0" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="22" ry="4.5" fill="#0F172A" fillOpacity="0.25" />
      <path
        d="M40 13L62 21V38C62 50.5 52.5 58.5 40 62C27.5 58.5 18 50.5 18 38V21L40 13Z"
        fill={`url(#${uid}-shield)`}
        stroke="#1E293B"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="40" cy="34" r="6" fill="#1D63D8" />
      <path d="M36 39L35 50H45L44 39H36Z" fill="#1D63D8" />
    </svg>
  );
};

export const TarikDapodikIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-db`} x1="16" y1="14" x2="58" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DBEAFE" />
        </linearGradient>
        <linearGradient id={`${uid}-sync`} x1="46" y1="38" x2="66" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#22C55E" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#0F172A" fillOpacity="0.22" />
      <ellipse cx="36" cy="21" rx="20" ry="7.5" fill={`url(#${uid}-db)`} stroke="#1D4ED8" strokeWidth="1.6" />
      <path
        d="M16 21V51C16 55.1 25 58.5 36 58.5C47 58.5 56 55.1 56 51V21"
        fill={`url(#${uid}-db)`}
        stroke="#1D4ED8"
        strokeWidth="1.6"
      />
      <ellipse cx="36" cy="21" rx="20" ry="7.5" fill="#EFF6FF" stroke="#1D4ED8" strokeWidth="1.6" />
      <path d="M16 34C16 38.1 25 41.5 36 41.5C47 41.5 56 38.1 56 34" stroke="#2563EB" strokeWidth="1.5" />
      <path d="M16 45.5C16 49.6 25 53 36 53C40.5 53 44.6 52.4 48 51.4" stroke="#2563EB" strokeWidth="1.5" />
      <circle cx="56" cy="50" r="13" fill={`url(#${uid}-sync)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <path
        d="M50.5 48.5C51.4 45.8 53.9 44 56.8 44C59.3 44 61.4 45.3 62.5 47.3M62.5 44.3V47.5H59.3"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M61.5 52C60.6 54.6 58.1 56.4 55.2 56.4C52.7 56.4 50.6 55.1 49.5 53.1M49.5 56.1V52.9H52.7"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const JurnalMengajarIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-book`} x1="14" y1="14" x2="60" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#ECFDF5" />
        </linearGradient>
        <linearGradient id={`${uid}-pen`} x1="45" y1="36" x2="67" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FBBF24" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#064E3B" fillOpacity="0.22" />
      <rect x="14" y="14" width="46" height="46" rx="7" fill={`url(#${uid}-book)`} stroke="#065F46" strokeWidth="1.5" />
      <rect x="14" y="14" width="10" height="46" rx="3.5" fill="#059669" />
      <rect x="29" y="21" width="24" height="6" rx="2.5" fill="#10B981" />
      <line x1="29" y1="34" x2="52" y2="34" stroke="#065F46" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="29" y1="42" x2="48" y2="42" stroke="#64748B" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="29" y1="50" x2="43" y2="50" stroke="#94A3B8" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="56" cy="50" r="12" fill={`url(#${uid}-pen)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <path d="M51 54.5L52.3 50.2L59.4 43.1L62.4 46.1L55.3 53.2L51 54.5Z" fill="#FFFFFF" />
    </svg>
  );
};

export const PenilaianHarianIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-sheet`} x1="14" y1="14" x2="60" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#FFF1F2" />
        </linearGradient>
        <linearGradient id={`${uid}-badge`} x1="45" y1="36" x2="67" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="1" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#881337" fillOpacity="0.22" />
      <rect x="14" y="14" width="46" height="46" rx="7" fill={`url(#${uid}-sheet)`} stroke="#9F1239" strokeWidth="1.5" />
      <rect x="20" y="21" width="34" height="7" rx="2.5" fill="#E11D48" />
      <rect x="20" y="33" width="14" height="6" rx="2" fill="#FDA4AF" />
      <rect x="37" y="33" width="15" height="6" rx="2" fill="#FECDD3" />
      <rect x="20" y="43" width="14" height="6" rx="2" fill="#FECDD3" />
      <rect x="37" y="43" width="15" height="6" rx="2" fill="#FDA4AF" />
      <circle cx="56" cy="50" r="12" fill={`url(#${uid}-badge)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <text x="56" y="54" textAnchor="middle" fill="#FFFFFF" fontSize="10.5" fontWeight="900" fontFamily="sans-serif">
        95
      </text>
    </svg>
  );
};

export const PortofolioGuruIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-case`} x1="14" y1="18" x2="64" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#FEF3C7" />
        </linearGradient>
        <linearGradient id={`${uid}-seal`} x1="46" y1="38" x2="68" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#78350F" fillOpacity="0.22" />
      <rect x="30" y="14" width="20" height="8" rx="3.5" stroke="#92400E" strokeWidth="2.2" fill="#FDE68A" />
      <rect x="13" y="20" width="52" height="39" rx="7" fill={`url(#${uid}-case)`} stroke="#92400E" strokeWidth="1.5" />
      <path d="M13 33H65" stroke="#D97706" strokeWidth="2" />
      <rect x="34" y="29" width="10" height="8" rx="2.5" fill="#D97706" />
      <circle cx="56" cy="50" r="12" fill={`url(#${uid}-seal)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <path d="M51.5 50.2L54.8 53.5L61 46.5" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const InfoPendidikanIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-doc`} x1="15" y1="14" x2="58" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#ECFDF5" />
        </linearGradient>
        <linearGradient id={`${uid}-globe`} x1="42" y1="34" x2="67" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#064E3B" fillOpacity="0.24" />
      <rect x="15" y="13" width="44" height="50" rx="7" fill={`url(#${uid}-doc)`} stroke="#065F46" strokeWidth="1.5" />
      <rect x="21" y="20" width="28" height="7" rx="2.5" fill="#0D9488" />
      <line x1="21" y1="34" x2="49" y2="34" stroke="#0F766E" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="21" y1="42" x2="44" y2="42" stroke="#64748B" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="21" y1="50" x2="38" y2="50" stroke="#94A3B8" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="55" cy="49" r="13" fill={`url(#${uid}-globe)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <path d="M55 37V61M43 49H67" stroke="#A7F3D0" strokeWidth="1.5" strokeLinecap="round" />
      <ellipse cx="55" cy="49" rx="6.5" ry="12" stroke="#FFFFFF" strokeWidth="1.6" />
    </svg>
  );
};

export const MenuUnduhIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-tray`} x1="16" y1="36" x2="64" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#ECFDF5" />
        </linearGradient>
        <linearGradient id={`${uid}-arrow`} x1="28" y1="14" x2="52" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE68A" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="25" ry="4.5" fill="#143326" fillOpacity="0.22" />
      <rect x="16" y="42" width="48" height="19" rx="6" fill={`url(#${uid}-tray)`} stroke="#14532D" strokeWidth="1.6" />
      <rect x="24" y="50" width="16" height="3.5" rx="1.75" fill="#34D399" />
      <circle cx="53" cy="51.5" r="2.5" fill="#059669" />
      <path
        d="M34 15H46V31H54L40 46L26 31H34V15Z"
        fill={`url(#${uid}-arrow)`}
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const ImportNilaiRaporIcon: React.FC<IconProps> = ({ className = 'w-16 h-16' }) => {
  const uid = useId();
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-sheet`} x1="12" y1="12" x2="60" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DCFCE7" />
        </linearGradient>
        <linearGradient id={`${uid}-hdr`} x1="12" y1="12" x2="58" y2="26" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2563EB" />
          <stop offset="1" stopColor="#1E40AF" />
        </linearGradient>
        <linearGradient id={`${uid}-up`} x1="44" y1="36" x2="68" y2="62" gradientUnits="userSpaceOnUse">
          <stop stopColor="#34D399" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
      </defs>
      <ellipse cx="40" cy="69" rx="25" ry="4.5" fill="#0F2E22" fillOpacity="0.22" />
      <rect x="13" y="12" width="44" height="51" rx="6" fill={`url(#${uid}-sheet)`} stroke="#166534" strokeWidth="1.6" />
      <path d="M13 18C13 14.6863 15.6863 12 19 12H51C54.3137 12 57 14.6863 57 18V25H13V18Z" fill={`url(#${uid}-hdr)`} />
      {/* Mini ledger grid */}
      <line x1="25" y1="25" x2="25" y2="57" stroke="#94A3B8" strokeWidth="1.2" />
      <line x1="39" y1="25" x2="39" y2="57" stroke="#94A3B8" strokeWidth="1.2" />
      <line x1="17" y1="33" x2="53" y2="33" stroke="#94A3B8" strokeWidth="1.2" />
      <line x1="17" y1="41" x2="53" y2="41" stroke="#94A3B8" strokeWidth="1.2" />
      <line x1="17" y1="49" x2="43" y2="49" stroke="#94A3B8" strokeWidth="1.2" />
      {/* Upload arrow badge */}
      <circle cx="55" cy="50" r="13.5" fill={`url(#${uid}-up)`} stroke="#FFFFFF" strokeWidth="2.4" />
      <path d="M55 56V44M55 44L49.5 49.5M55 44L60.5 49.5" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

