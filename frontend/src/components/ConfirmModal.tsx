import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Tasdiqlash',
  cancelLabel = 'Bekor qilish',
  loading = false,
  danger = true,
  onConfirm,
  onCancel,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onCancel}
            className="absolute inset-0 bg-[#17143D]/40 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            className="relative z-10 w-full max-w-md rounded-3xl bg-white p-6 shadow-venus-lg border border-[#6335F5]/10"
          >
            <button
              onClick={onCancel}
              className="absolute right-4 top-4 rounded-xl p-1.5 text-[#77749A] hover:bg-[#F2EFFF] hover:text-[#17143D]"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex items-start gap-4">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                  danger ? 'bg-rose-50 text-rose-600' : 'bg-[#F2EFFF] text-[#6335F5]'
                }`}
              >
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#17143D]">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#77749A]">{description}</p>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onCancel}
                disabled={loading}
                className="btn-lavender px-4 py-2 text-sm"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={loading}
                className={`inline-flex items-center justify-center rounded-xl px-5 py-2 text-sm font-semibold text-white transition-all ${
                  danger
                    ? 'bg-gradient-to-r from-rose-500 to-rose-600 shadow-md hover:brightness-105'
                    : 'btn-purple'
                } disabled:opacity-50`}
              >
                {loading ? 'Bajarilmoqda...' : confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
