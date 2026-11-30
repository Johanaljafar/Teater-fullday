import React, { useState } from 'react';
import { Loader2, Send, X } from 'lucide-react';
import { isValidPin, normalizePin } from '../utils/chatLogic';
import type { SendFriendRequestResult } from '../types/chat';

interface AddFriendModalProps {
  open: boolean;
  onClose: () => void;
  onSendFriendRequest: (pin: string) => Promise<SendFriendRequestResult>;
}

export const AddFriendModal: React.FC<AddFriendModalProps> = ({
  open,
  onClose,
  onSendFriendRequest,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const normalized = normalizePin(pinInput);
    if (!isValidPin(normalized)) {
      setError('Masukkan 8 karakter PIN teman (huruf dan angka).');
      return;
    }

    setSubmitting(true);
    try {
      await onSendFriendRequest(normalized);
      setPinInput('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim permintaan pertemanan.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-friend-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#171822] border-t sm:border border-white/10 px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6 space-y-5 shadow-2xl">
        <div
          aria-hidden="true"
          className="sm:hidden w-10 h-1.5 bg-white/20 rounded-full mx-auto"
        />
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2
              id="add-friend-title"
              className="font-display text-lg font-semibold text-white"
            >
              Tambah Teman via PIN
            </h2>
            <p className="text-xs text-[#A2A5B8] leading-relaxed">
              Masukkan 8 karakter PIN teman untuk mengirim permintaan
              pertemanan. Kontak akan terhubung setelah teman Anda menerimanya.
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup modal tambah teman"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#A2A5B8] hover:text-white hover:bg-white/5"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="friend-pin-input"
              className="block text-xs font-medium text-[#C4C7D6]"
            >
              PIN Pertemanan (8 karakter)
            </label>
            <input
              id="friend-pin-input"
              type="text"
              maxLength={8}
              autoFocus
              placeholder="A1B2C3D4"
              value={pinInput}
              onChange={(e) => setPinInput(normalizePin(e.target.value))}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#222432] border border-white/10 font-mono tabular-nums text-center text-lg tracking-[0.25em] text-white placeholder-[#686C82] uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs text-[#FCA5A5] bg-[#2D181B] border border-[#F87171]/30 rounded-xl px-3.5 py-2.5"
            >
              {error}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#222432] hover:bg-[#2B2E40] text-sm font-medium text-[#C4C7D6] transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#6366F1] hover:bg-[#5558E3] text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Kirim Permintaan</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

