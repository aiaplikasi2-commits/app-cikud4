import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { ModalShell } from './ModalShell';

interface ConfirmDeleteModalProps {
  isOpen: boolean;
  fileTitle?: string;
  isDeleting?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  isOpen,
  fileTitle,
  isDeleting = false,
  onConfirm,
  onCancel,
}) => {
  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onCancel}
      disableClose={isDeleting}
      title="Konfirmasi Penghapusan"
      titleId="confirm-delete-title"
      maxWidthClass="max-w-sm"
      headerIcon={
        <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
          <AlertTriangle className="w-4 h-4" aria-hidden="true" />
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isDeleting}
            onClick={onCancel}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onConfirm}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 text-sm font-semibold text-white hover:bg-rose-700 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
          >
            {isDeleting ? 'Menghapus...' : 'Ya, Hapus'}
          </button>
        </div>
      }
    >
      <div className="space-y-1.5">
        <p className="text-sm text-slate-700 leading-relaxed">
          Apakah Anda yakin ingin menghapus file ini?
        </p>
        {fileTitle && (
          <p className="text-xs font-medium text-slate-500">
            Bagian: {fileTitle}
          </p>
        )}
      </div>
    </ModalShell>
  );
};
