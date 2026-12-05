import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  Phone,
} from 'lucide-react';
import { ModalShell } from './ModalShell';
import {
  buildWhatsAppUrl,
  downloadTextFile,
  normalizeIndonesianWhatsAppNumber,
} from '../lib/exportAndShare';

export interface WhatsAppSharePayload {
  title: string;
  subtitle?: string;
  message: string;
  defaultPhone?: string;
  downloadFilename?: string;
}

interface WhatsAppShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  payload: WhatsAppSharePayload | null;
}

export const WhatsAppShareModal: React.FC<WhatsAppShareModalProps> = ({
  isOpen,
  onClose,
  payload,
}) => {
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen && payload) {
      setPhone(payload.defaultPhone || '');
      setMessage(payload.message || '');
      setCopied(false);
    }
  }, [isOpen, payload]);

  if (!isOpen || !payload) return null;

  const waHref = buildWhatsAppUrl(message, phone);
  const normalizedPhone = normalizeIndonesianWhatsAppNumber(phone);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadTxt = () => {
    const baseName =
      payload.downloadFilename ||
      payload.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') ||
      'ringkasan-whatsapp';
    downloadTextFile({
      filename: `${baseName}.txt`,
      content: message,
    });
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-xl"
      zIndexClass="z-[70]"
      title={
        <span className="flex items-center gap-2">
          <span>Bagikan ke WhatsApp</span>
        </span>
      }
      subtitle={payload.subtitle || payload.title}
      headerIcon={
        <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center">
          <MessageCircle className="w-5 h-5" />
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Pesan</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadTxt}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh .TXT</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Tutup
            </button>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Kirim via WhatsApp</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </a>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
          <p className="font-bold">{payload.title}</p>
          <p className="text-emerald-800/85 mt-0.5">
            Anda dapat mengedit isi pesan di bawah sebelum mengirim. Kosongkan nomor tujuan jika ingin memilih kontak atau grup langsung di WhatsApp.
          </p>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Nomor WhatsApp Tujuan (Opsional)
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Contoh: 081234567890 (kosongkan untuk pilih kontak di WA)"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
          </div>
          {normalizedPhone && (
            <p className="mt-1 text-[11px] font-semibold text-emerald-700">
              Format tujuan: +{normalizedPhone}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-bold text-slate-700">
              Pratinjau & Edit Pesan WhatsApp
            </label>
            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
              {message.length} karakter
            </span>
          </div>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={10}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-mono text-slate-800 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 leading-relaxed"
          />
        </div>
      </div>
    </ModalShell>
  );
};
