import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BellRing,
  Camera,
  Check,
  Copy,
  FileText,
  Loader2,
  LogOut,
  Save,
  Share2,
  Shield,
  ShieldBan,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { BlockedUser, UserProfile } from '../types/chat';
import { validateStatusText } from '../utils/chatLogic';
import { compressAvatarToDataUrl } from '../utils/imageCompress';
import {
  STAGE_SOUND_OPTIONS,
  type StageSoundId,
  type StageSoundSettings,
} from '../utils/stageSound';
import { PWAInstallButton } from './PWAInstallButton';
import { LegalModal, type LegalTab } from './LegalModal';
import { UserAvatar } from './UserAvatar';

const QUICK_STATUSES = [
  'Lagi santai',
  'Sibuk kerja',
  'Nonton pertunjukan',
  'Lagi dengerin musik',
  'Di perjalanan',
];

interface ProfileViewProps {
  profile: UserProfile;
  email: string;
  usesPasswordAuth: boolean;
  blockedUsers: BlockedUser[];
  soundSettings: StageSoundSettings;
  onChangeSoundSettings: (next: StageSoundSettings) => void;
  onPreviewSound: (soundId: StageSoundId) => void;
  onBackMobile?: () => void;
  onSaveStatus: (status: string, name?: string) => Promise<void>;
  onUpdatePhoto: (photoUrl: string) => Promise<void>;
  onUnblockUser: (targetUid: string) => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onReauthenticateAndDelete: (password?: string) => Promise<void>;
  onLogout: () => Promise<void>;
}

const CONSOLE_PATHS = [
  { label: 'Kebijakan Privasi (OAuth & Play Store)', path: '/privacy.html' },
  { label: 'Syarat & Ketentuan Layanan', path: '/terms.html' },
  { label: 'URL Penghapusan Akun (Play Console)', path: '/delete-account.html' },
  { label: 'Digital Asset Links (Android TWA)', path: '/.well-known/assetlinks.json' },
];

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  email,
  usesPasswordAuth,
  blockedUsers,
  soundSettings,
  onChangeSoundSettings,
  onPreviewSound,
  onBackMobile,
  onSaveStatus,
  onUpdatePhoto,
  onUnblockUser,
  onDeleteAccount,
  onReauthenticateAndDelete,
  onLogout,
}) => {
  const [nameInput, setNameInput] = useState(profile.name);
  const [statusInput, setStatusInput] = useState(profile.status);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [copiedPin, setCopiedPin] = useState(false);
  const [shareAppNotice, setShareAppNotice] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [unblockingUid, setUnblockingUid] = useState<string | null>(null);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab>('privacy');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [requiresReauth, setRequiresReauth] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNameInput(profile.name);
    setStatusInput(profile.status);
  }, [profile.name, profile.status]);

  const handlePickAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoError(null);
    setPhotoNotice(null);
    setPhotoBusy(true);
    try {
      const compressed = await compressAvatarToDataUrl(file);
      await onUpdatePhoto(compressed);
      setPhotoNotice('Foto profil berhasil diperbarui.');
      window.setTimeout(() => setPhotoNotice(null), 3000);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Gagal memperbarui foto profil.'
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setPhotoError(null);
    setPhotoNotice(null);
    setPhotoBusy(true);
    try {
      await onUpdatePhoto('');
      setPhotoNotice('Foto profil dihapus.');
      window.setTimeout(() => setPhotoNotice(null), 3000);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Gagal menghapus foto profil.'
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleCopyPin = async () => {
    if (!profile.pin) return;
    try {
      await navigator.clipboard.writeText(profile.pin);
      setCopiedPin(true);
      window.setTimeout(() => setCopiedPin(false), 2000);
    } catch {
      setErrorMsg('Gagal menyalin PIN ke papan klip.');
    }
  };

  const handleSharePin = async () => {
    if (!profile.pin) return;
    const shareText = `Tambahkan saya di Theater Fullday dengan PIN: ${profile.pin}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'PIN Theater Fullday',
          text: shareText,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await handleCopyPin();
  };

  const handleShareApp = async () => {
    const appUrl =
      typeof window !== 'undefined' ? window.location.origin : '';
    const pinNote = profile.pin ? ` (PIN saya: ${profile.pin})` : '';
    const shareText = `Gabung ke Theater Fullday${pinNote}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Theater Fullday',
          text: shareText,
          url: appUrl,
        });
        return;
      } catch {
        // Fallback to clipboard when user cancels or browser rejects
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(`${shareText} — ${appUrl}`);
        setShareAppNotice('Tautan aplikasi disalin ke papan klip.');
        window.setTimeout(() => setShareAppNotice(null), 2500);
      } catch {
        setErrorMsg('Gagal menyalin tautan aplikasi.');
      }
    }
  };

  const handleSave = async (customStatus?: string) => {
    setErrorMsg(null);
    setSavedNotice(null);
    const nextStatus = validateStatusText(customStatus ?? statusInput);
    const nextName = nameInput.trim();
    if (!nextName) {
      setErrorMsg('Nama tampilan tidak boleh kosong.');
      return;
    }

    setSaving(true);
    try {
      await onSaveStatus(nextStatus, nextName);
      setStatusInput(nextStatus);
      setSavedNotice('Profil dan status berhasil disimpan.');
      window.setTimeout(() => setSavedNotice(null), 2500);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan perubahan.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCopyConsoleUrl = async (path: string) => {
    const fullUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${path}`
        : path;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedPath(path);
      window.setTimeout(() => setCopiedPath(null), 2000);
    } catch {
      setErrorMsg('Gagal menyalin URL kepatuhan ke papan klip.');
    }
  };

  const handleUnblock = async (targetUid: string) => {
    setUnblockingUid(targetUid);
    try {
      await onUnblockUser(targetUid);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuka blokir pengguna.'
      );
    } finally {
      setUnblockingUid(null);
    }
  };

  const handleRequestDeleteAccount = async () => {
    setDeleteError(null);
    if (deleteConfirmText.trim().toUpperCase() !== 'HAPUS') {
      setDeleteError('Ketik HAPUS dengan huruf besar untuk mengonfirmasi.');
      return;
    }

    setDeletingAccount(true);
    try {
      await onDeleteAccount();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'REQUIRES_RECENT_LOGIN' || msg.includes('requires-recent-login')) {
        setRequiresReauth(true);
        setDeleteError(
          'Demi keamanan Google Play & Firebase, silakan verifikasi ulang login Anda sebelum akun dihapus.'
        );
      } else {
        setDeleteError(msg || 'Gagal menghapus akun.');
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleReauthAndDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    setDeletingAccount(true);
    try {
      await onReauthenticateAndDelete(
        usesPasswordAuth ? reauthPassword : undefined
      );
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (
        raw.includes('auth/wrong-password') ||
        raw.includes('auth/invalid-credential')
      ) {
        setDeleteError('Kata sandi verifikasi tidak sesuai.');
      } else if (raw.includes('popup-closed-by-user')) {
        setDeleteError('Jendela verifikasi Google ditutup sebelum selesai.');
      } else {
        setDeleteError(raw || 'Verifikasi ulang gagal.');
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <section
      aria-label="Profil dan PIN Pertemanan"
      className="flex flex-col h-full bg-[#0F1016] overflow-y-auto"
    >
      <header className="h-14 px-4 sm:px-6 border-b border-white/10 bg-[#14151E]/95 backdrop-blur-md flex items-center gap-3 shrink-0">
        {onBackMobile && (
          <button
            type="button"
            aria-label="Kembali ke beranda"
            onClick={onBackMobile}
            className="lg:hidden min-h-[44px] min-w-[44px] -ml-1 flex items-center justify-center rounded-xl text-[#C4C7D6] hover:text-white hover:bg-white/5"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
        )}
        <h1 className="font-display text-base font-semibold text-white">
          Profil &amp; PIN Pertemanan
        </h1>
      </header>

      <div className="max-w-2xl w-full mx-auto px-4 sm:px-6 py-5 space-y-4">
        {/* Account Overview & Profile Photo */}
        <div className="rounded-2xl bg-[#171822] border border-white/10 p-4 sm:p-5 space-y-3.5">
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handlePickAvatar(e)}
            data-testid="profile-photo-input"
            className="hidden"
            aria-hidden="true"
          />

          <div className="flex items-center gap-4">
            <button
              type="button"
              disabled={photoBusy}
              onClick={() => avatarInputRef.current?.click()}
              aria-label="Ubah foto profil"
              className="relative group rounded-full shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1] disabled:opacity-60"
            >
              <UserAvatar
                name={profile.name}
                photoUrl={profile.photoUrl}
                size="xl"
                accentFallback
              />
              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-full bg-[#6366F1] group-hover:bg-[#5558E3] border-2 border-[#171822] text-white flex items-center justify-center absolute -bottom-0.5 -right-0.5 shadow-md transition-colors"
              >
                {photoBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
              </span>
            </button>

            <div className="min-w-0 flex-1 space-y-0.5">
              <h2 className="font-display text-lg font-semibold text-white truncate">
                {profile.name}
              </h2>
              <p className="text-xs text-[#A2A5B8] truncate">{email}</p>
              <p className="text-xs text-[#34D399]">Online · Terhubung</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              disabled={photoBusy}
              onClick={() => avatarInputRef.current?.click()}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#222432] hover:bg-[#2C2F42] border border-white/10 text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
            >
              {photoBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Camera className="w-3.5 h-3.5 text-[#A5A8FF] shrink-0" aria-hidden="true" />
              )}
              <span>
                {photoBusy
                  ? 'Menyimpan Foto...'
                  : profile.photoUrl
                    ? 'Ganti Foto Profil'
                    : 'Pasang Foto Profil'}
              </span>
            </button>

            {profile.photoUrl && (
              <button
                type="button"
                disabled={photoBusy}
                onClick={() => void handleRemoveAvatar()}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#222432] hover:bg-[#2D181B] border border-white/10 hover:border-[#F87171]/30 text-xs font-medium text-[#FCA5A5] inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Hapus Foto</span>
              </button>
            )}
          </div>

          {photoError && (
            <p
              role="alert"
              className="text-xs text-[#FCA5A5] bg-[#2D181B] border border-[#F87171]/30 rounded-xl px-3.5 py-2.5"
            >
              {photoError}
            </p>
          )}

          {photoNotice && (
            <p
              role="status"
              className="text-xs text-[#6EE7B7] bg-[#132920] border border-[#10B981]/30 rounded-xl px-3.5 py-2.5"
            >
              {photoNotice}
            </p>
          )}
        </div>

        {/* Friend PIN Card */}
        <div className="rounded-2xl bg-[#171822] border border-white/10 p-4 sm:p-5 space-y-3.5">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-white">
              PIN Pertemanan Anda
            </h2>
            <p className="text-xs text-[#A2A5B8]">
              Bagikan PIN 8 karakter ini agar teman dapat menambahkan kontak
              Anda.
            </p>
          </div>

          <div className="rounded-xl bg-[#11121A] border border-white/10 py-4 px-5 text-center">
            <p
              data-testid="my-pin-code"
              className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold tracking-[0.22em] text-[#F59E0B]"
            >
              {profile.pin || 'MEMUAT...'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void handleCopyPin()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#6366F1] hover:bg-[#5558E3] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              {copiedPin ? (
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{copiedPin ? 'PIN Disalin' : 'Salin PIN'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSharePin()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#222432] hover:bg-[#2B2E40] border border-white/10 text-[#F4F4F8] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Bagikan PIN</span>
            </button>
          </div>
        </div>

        {/* Status & Name Editor */}
        <div className="rounded-2xl bg-[#171822] border border-white/10 p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-white">
              Nama &amp; Status Tulisan
            </h2>
            <p className="text-xs text-[#A2A5B8]">
              Status ini terlihat langsung oleh teman-teman di daftar kontak.
            </p>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="profile-name-input"
                className="block text-xs font-medium text-[#C4C7D6]"
              >
                Nama tampilan
              </label>
              <input
                id="profile-name-input"
                type="text"
                maxLength={60}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#222432] border border-white/10 text-sm text-white placeholder-[#7A7E94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="profile-status-input"
                  className="block text-xs font-medium text-[#C4C7D6]"
                >
                  Status tulisan
                </label>
                <span className="text-[11px] font-mono tabular-nums text-[#8D90A6]">
                  {statusInput.length}/140
                </span>
              </div>
              <input
                id="profile-status-input"
                type="text"
                maxLength={140}
                placeholder="Tulis status Anda saat ini..."
                value={statusInput}
                onChange={(e) => setStatusInput(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#222432] border border-white/10 text-sm text-white placeholder-[#7A7E94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#A2A5B8]">Pilih cepat</p>
            <div className="flex flex-wrap gap-2">
              {QUICK_STATUSES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => void handleSave(item)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    statusInput === item
                      ? 'bg-[#6366F1]/20 border-[#6366F1] text-white'
                      : 'bg-[#222432] hover:bg-[#2C2F42] border-white/10 text-[#C4C7D6]'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="text-xs text-[#FCA5A5] bg-[#2D181B] border border-[#F87171]/30 rounded-xl px-3.5 py-2.5"
            >
              {errorMsg}
            </p>
          )}

          {savedNotice && (
            <p
              role="status"
              className="text-xs text-[#6EE7B7] bg-[#132920] border border-[#10B981]/30 rounded-xl px-3.5 py-2.5"
            >
              {savedNotice}
            </p>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#6366F1] hover:bg-[#5558E3] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
          </button>
        </div>

        {/* Stage Notification Sound Settings */}
        <div className="rounded-2xl bg-[#171822] border border-white/10 p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <BellRing className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
                <span>Suara Notifikasi Panggung</span>
              </h2>
              <p className="text-xs text-[#A2A5B8]">
                Pilih efek suara khas teater saat ada pesan masuk baru.
              </p>
            </div>

            <button
              type="button"
              aria-pressed={soundSettings.enabled}
              onClick={() => {
                const nextEnabled = !soundSettings.enabled;
                onChangeSoundSettings({
                  ...soundSettings,
                  enabled: nextEnabled,
                });
                if (nextEnabled) {
                  onPreviewSound(soundSettings.soundId);
                }
              }}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                soundSettings.enabled
                  ? 'bg-[#132920] border-[#10B981]/40 text-[#6EE7B7]'
                  : 'bg-[#222432] border-white/10 text-[#A2A5B8]'
              }`}
            >
              {soundSettings.enabled ? (
                <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{soundSettings.enabled ? 'Aktif' : 'Senyap'}</span>
            </button>
          </div>

          <div
            role="radiogroup"
            aria-label="Pilih nada notifikasi panggung"
            className="space-y-2"
          >
            {STAGE_SOUND_OPTIONS.map((opt) => {
              const selected = soundSettings.soundId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => {
                    onChangeSoundSettings({
                      enabled: true,
                      soundId: opt.id,
                    });
                    onPreviewSound(opt.id);
                  }}
                  className={`w-full min-h-[56px] text-left rounded-xl px-3.5 py-2.5 border transition-colors flex items-center justify-between gap-3 ${
                    selected
                      ? 'bg-[#212438] border-[#6366F1]/70 text-white'
                      : 'bg-[#1E202E] hover:bg-[#25283A] border-white/10 text-[#C4C7D6]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white">
                      {opt.label}
                    </p>
                    <p className="text-xs text-[#A2A5B8] mt-0.5">
                      {opt.description}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium shrink-0 ${
                      selected ? 'text-[#A5A8FF]' : 'text-[#8D90A6]'
                    }`}
                  >
                    {selected ? 'Dipilih' : 'Pilih'}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onPreviewSound(soundSettings.soundId)}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#222432] hover:bg-[#2C2F42] border border-white/10 text-xs sm:text-sm font-medium text-[#F59E0B] inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Coba Suara Notifikasi</span>
          </button>
        </div>

        {/* Blocked Users Management (Google Play UGC Compliance) */}
        <div className="rounded-2xl bg-[#171822] border border-white/10 p-5 sm:p-6 space-y-3.5">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <ShieldBan className="w-4 h-4 text-[#FCA5A5] shrink-0" aria-hidden="true" />
              <span>Pengguna Diblokir</span>
            </h2>
            <p className="text-xs text-[#A2A5B8]">
              Pesan dari akun yang diblokir otomatis disembunyikan dari ruang obrolan.
            </p>
          </div>

          {blockedUsers.length === 0 ? (
            <p className="text-xs text-[#8D90A6] rounded-xl bg-[#11121A] border border-white/5 px-3.5 py-3">
              Belum ada pengguna yang diblokir.
            </p>
          ) : (
            <ul className="space-y-2">
              {blockedUsers.map((b) => (
                <li
                  key={b.uid}
                  className="flex items-center justify-between gap-3 rounded-xl bg-[#11121A] border border-white/10 px-3.5 py-2.5"
                >
                  <span className="text-xs sm:text-sm font-medium text-white truncate">
                    {b.blockedName}
                  </span>
                  <button
                    type="button"
                    disabled={unblockingUid === b.uid}
                    onClick={() => void handleUnblock(b.uid)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#222432] hover:bg-[#2C2F42] border border-white/10 text-xs font-medium text-[#A5A8FF] hover:text-white transition-colors shrink-0 disabled:opacity-50"
                  >
                    {unblockingUid === b.uid ? 'Membuka...' : 'Buka Blokir'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Google Play Console & OAuth Compliance Card */}
        <div className="rounded-2xl bg-[#171822] border border-white/10 p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#A5A8FF] shrink-0" aria-hidden="true" />
              <span>Kepatuhan &amp; Privasi Google Console</span>
            </h2>
            <p className="text-xs text-[#A2A5B8] leading-relaxed">
              Tautan halaman publik wajib untuk Google Play Console (Data
              Safety, Penghapusan Akun, Android TWA) dan verifikasi OAuth.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setLegalTab('privacy');
                setLegalModalOpen(true);
              }}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-[#222432] hover:bg-[#2C2F42] border border-white/10 text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Shield className="w-3.5 h-3.5 text-[#A5A8FF]" aria-hidden="true" />
              <span>Kebijakan Privasi</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLegalTab('terms');
                setLegalModalOpen(true);
              }}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-[#222432] hover:bg-[#2C2F42] border border-white/10 text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
              <span>Syarat Layanan</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLegalTab('deletion');
                setLegalModalOpen(true);
              }}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-[#222432] hover:bg-[#2C2F42] border border-white/10 text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5 text-[#FCA5A5]" aria-hidden="true" />
              <span>Info Hapus Akun</span>
            </button>
          </div>

          <div className="space-y-2 pt-1">
            {CONSOLE_PATHS.map((item) => (
              <div
                key={item.path}
                className="flex items-center justify-between gap-3 rounded-xl bg-[#11121A] border border-white/10 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">
                    {item.label}
                  </p>
                  <p className="text-[11px] font-mono text-[#8D90A6] truncate">
                    {item.path}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyConsoleUrl(item.path)}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#222432] hover:bg-[#2C2F42] border border-white/10 text-[11px] font-medium text-[#C4C7D6] hover:text-white inline-flex items-center gap-1 shrink-0"
                >
                  {copiedPath === item.path ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                      <span>Disalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Salin URL</span>
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* PWA Install, App Share, Permanent Account Deletion & Sign Out */}
        <div className="space-y-3 pb-6">
          <PWAInstallButton variant="full" />

          <div className="rounded-2xl bg-[#171822] border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-semibold text-white">
                Bagikan Aplikasi Theater Fullday
              </p>
              <p className="text-xs text-[#A2A5B8]">
                {shareAppNotice ||
                  'Kirim tautan aplikasi & PIN Anda ke teman lewat WhatsApp atau aplikasi lain.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleShareApp()}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#222432] hover:bg-[#2C2F42] border border-white/10 text-xs sm:text-sm font-medium text-white inline-flex items-center justify-center gap-2 transition-colors shrink-0"
            >
              <Share2 className="w-4 h-4 text-[#A5A8FF] shrink-0" aria-hidden="true" />
              <span>Bagikan Aplikasi</span>
            </button>
          </div>

          <div className="rounded-2xl bg-[#1C1418] border border-[#F87171]/25 p-5 space-y-3">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[#FCA5A5] flex items-center gap-2">
                <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Hapus Akun Permanen</span>
              </h2>
              <p className="text-xs text-[#C4C7D6] leading-relaxed">
                Menghapus akun autentikasi, profil, PIN pertemanan, daftar teman,
                dan daftar blokir secara permanen sesuai kebijakan Google Play.
              </p>
            </div>

            {!deleteConfirmOpen ? (
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmOpen(true);
                  setDeleteError(null);
                  setRequiresReauth(false);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2D181B] hover:bg-[#3B1E22] border border-[#F87171]/35 text-xs sm:text-sm font-semibold text-[#FCA5A5] inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Ajukan Penghapusan Akun</span>
              </button>
            ) : requiresReauth ? (
              <form
                onSubmit={(e) => void handleReauthAndDelete(e)}
                className="space-y-3 pt-1"
              >
                {usesPasswordAuth && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="reauth-password-input"
                      className="block text-xs font-medium text-[#FCA5A5]"
                    >
                      Masukkan kata sandi akun untuk verifikasi ulang
                    </label>
                    <input
                      id="reauth-password-input"
                      type="password"
                      value={reauthPassword}
                      onChange={(e) => setReauthPassword(e.target.value)}
                      placeholder="Kata sandi Anda"
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#11121A] border border-white/15 text-sm text-white placeholder-[#7A7E94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F87171]"
                    />
                  </div>
                )}

                {deleteError && (
                  <p role="alert" className="text-xs text-[#FCA5A5]">
                    {deleteError}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={deletingAccount}
                    onClick={() => {
                      setDeleteConfirmOpen(false);
                      setRequiresReauth(false);
                      setReauthPassword('');
                      setDeleteError(null);
                    }}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#222432] hover:bg-[#2C2F42] text-xs font-medium text-[#C4C7D6]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={deletingAccount}
                    className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-xs font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {deletingAccount && (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    )}
                    <span>
                      {usesPasswordAuth
                        ? 'Verifikasi & Hapus Akun'
                        : 'Verifikasi Google & Hapus Akun'}
                    </span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3 pt-1">
                <div className="space-y-1.5">
                  <label
                    htmlFor="delete-confirm-input"
                    className="block text-xs font-medium text-[#C4C7D6]"
                  >
                    Ketik <span className="font-mono text-white">HAPUS</span>{' '}
                    untuk mengonfirmasi penghapusan permanen
                  </label>
                  <input
                    id="delete-confirm-input"
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="HAPUS"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#11121A] border border-white/15 text-sm font-mono text-white placeholder-[#7A7E94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F87171]"
                  />
                </div>

                {deleteError && (
                  <p role="alert" className="text-xs text-[#FCA5A5]">
                    {deleteError}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={deletingAccount}
                    onClick={() => {
                      setDeleteConfirmOpen(false);
                      setDeleteConfirmText('');
                      setDeleteError(null);
                    }}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#222432] hover:bg-[#2C2F42] text-xs font-medium text-[#C4C7D6]"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={deletingAccount}
                    onClick={() => void handleRequestDeleteAccount()}
                    className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-xs font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {deletingAccount && (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    )}
                    <span>Hapus Akun Saya Sekarang</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void onLogout()}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#2D181B] hover:bg-[#3B1E22] border border-[#F87171]/30 text-[#FCA5A5] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Keluar Akun</span>
          </button>
        </div>
      </div>

      <LegalModal
        open={legalModalOpen}
        initialTab={legalTab}
        onClose={() => setLegalModalOpen(false)}
      />
    </section>
  );
};
