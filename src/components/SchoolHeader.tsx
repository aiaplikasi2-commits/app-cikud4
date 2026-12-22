import React, { useEffect, useState } from 'react';
import { Building2, Landmark } from 'lucide-react';
import type { SchoolIdentity } from '../types/settings';
import { resolveAssetUrl } from '../lib/authApi';

interface SchoolHeaderProps {
  identity?: SchoolIdentity;
  logoUrl?: string | null;
  logoPemdaUrl?: string | null;
}

export const SchoolHeader: React.FC<SchoolHeaderProps> = ({
  identity,
  logoUrl,
  logoPemdaUrl,
}) => {
  const [schoolLogoError, setSchoolLogoError] = useState(false);
  const [regionLogoError, setRegionLogoError] = useState(false);

  const effectiveLogoSrc = resolveAssetUrl(logoUrl) || '/assets/aistudio/logo_1128ead8.png';
  const effectivePemdaSrc = resolveAssetUrl(logoPemdaUrl) || '/assets/aistudio/LOGO_KOTA_44c6ccf7.png';

  useEffect(() => {
    setSchoolLogoError(false);
  }, [effectiveLogoSrc]);

  useEffect(() => {
    setRegionLogoError(false);
  }, [effectivePemdaSrc]);

  const schoolTitle = identity?.schoolName?.trim() || 'Nama Sekolah';
  const cityPart = identity?.city?.trim();
  const deptPart = identity?.department?.trim();
  const subtitle =
    cityPart || deptPart
      ? [cityPart, deptPart].filter(Boolean).join(' · ')
      : 'Kota/Kabupaten · Dinas Pendidikan';

  return (
    <header className="w-full rounded-2xl bg-white border border-[#E5EAE7] shadow-[0_1px_3px_rgba(38,50,56,0.04)] px-3.5 py-3 sm:px-5 sm:py-3.5">
      <div className="flex items-center justify-between gap-3 sm:gap-5">
        {/* Identitas Utama: Logo Sekolah (Kiri) + Nama Sekolah & Subjudul */}
        <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
          <div className="w-11 h-11 sm:w-[52px] sm:h-[52px] shrink-0 flex items-center justify-center rounded-xl bg-[#F5F7F5] border border-[#E5EAE7] p-1.5">
            {!schoolLogoError ? (
              <img
                src={effectiveLogoSrc}
                alt="Logo Sekolah"
                referrerPolicy="no-referrer"
                onError={() => setSchoolLogoError(true)}
                className="w-full h-full object-contain"
              />
            ) : (
              <Building2
                className="w-6 h-6 text-[#176B50]"
                strokeWidth={1.8}
                aria-label="Logo Sekolah"
              />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h1 className="text-[15px] sm:text-lg md:text-[20px] font-bold tracking-tight text-[#263238] leading-snug line-clamp-2 sm:truncate">
              {schoolTitle}
            </h1>
            <p className="mt-0.5 text-[11px] sm:text-[13px] font-normal text-[#718096] leading-tight truncate">
              {subtitle}
            </p>
          </div>
        </div>

        {/* Logo Instansi / Pemerintah Daerah (Kanan) */}
        <div className="w-10 h-10 sm:w-12 sm:h-12 shrink-0 flex items-center justify-center rounded-xl bg-[#F5F7F5] border border-[#E5EAE7] p-1.5">
          {!regionLogoError ? (
            <img
              src={effectivePemdaSrc}
              alt="Logo Pemerintah Daerah"
              referrerPolicy="no-referrer"
              onError={() => setRegionLogoError(true)}
              className="w-full h-full object-contain"
            />
          ) : (
            <Landmark
              className="w-5 h-5 sm:w-6 sm:h-6 text-[#24476B]"
              strokeWidth={1.8}
              aria-label="Logo Pemerintah Daerah"
            />
          )}
        </div>
      </div>
    </header>
  );
};
