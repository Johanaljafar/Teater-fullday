import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2, Theater } from 'lucide-react';
import { validateAuthInput } from '../utils/chatLogic';
import {
  registerWithEmail,
  signInWithEmail,
  signInWithGoogle,
} from '../services/chatService';
import { isNativeAndroid } from '../utils/androidBridge';
import { LegalModal, type LegalTab } from './LegalModal';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  authNotice?: string | null;
  onDismissAuthNotice?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  authNotice,
  onDismissAuthNotice,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
  }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState<'google' | 'email' | null>(null);
  const [bannerImgFailed, setBannerImgFailed] = useState(false);
  const [emblemImgFailed, setEmblemImgFailed] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab>('privacy');

  const openLegalModal = (tab: LegalTab) => {
    setLegalTab(tab);
    setLegalModalOpen(true);
  };

  const handleGoogleSignIn = async () => {
    setSubmitError(null);
    setLoading('google');
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      if (msg.includes('popup-closed-by-user')) {
        setSubmitError('Jendela masuk Google ditutup sebelum selesai.');
      } else if (
        isNativeAndroid() &&
        (msg.includes('popup-blocked') ||
          msg.includes('operation-not-supported') ||
          msg.includes('disallowed_useragent') ||
          msg.includes('auth/internal-error'))
      ) {
        setSubmitError(
          'Login Google di APK Android memerlukan konfigurasi Google Sign-In native. Silakan masuk atau daftar menggunakan Email & Kata Sandi di bawah.'
        );
      } else {
        setSubmitError(msg);
      }
    } finally {
      setLoading(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const validation = validateAuthInput({ mode, name, email, password });
    setFieldErrors(validation.errors);
    if (!validation.valid) {
      return;
    }

    setLoading('email');
    try {
      if (mode === 'register') {
        await registerWithEmail(name, email, password);
      } else {
        await signInWithEmail(email, password);
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('auth/operation-not-allowed')) {
        setSubmitError(
          'Login Email/Kata Sandi belum diaktifkan di Firebase Console. Gunakan "Masuk dengan Google" atau aktifkan Email/Password di Firebase Console > Authentication.'
        );
      } else if (
        raw.includes('auth/invalid-credential') ||
        raw.includes('auth/wrong-password') ||
        raw.includes('auth/user-not-found')
      ) {
        setSubmitError('Email atau kata sandi tidak sesuai.');
      } else if (raw.includes('auth/email-already-in-use')) {
        setSubmitError('Email ini sudah terdaftar. Silakan masuk.');
      } else {
        setSubmitError(raw);
      }
    } finally {
      setLoading(null);
    }
  };

  return (
    <main className="min-h-[100dvh] bg-[#0F1016] text-[#F4F4F8] flex items-stretch sm:items-center justify-center sm:p-6 lg:p-10">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 bg-[#171822] sm:border sm:border-white/10 sm:rounded-3xl overflow-hidden shadow-2xl">
        {/* Left Editorial Stage Showcase (Compact Banner on Mobile) */}
        <section className="lg:col-span-6 relative min-h-[156px] sm:min-h-[200px] lg:min-h-[600px] flex flex-col justify-between p-5 sm:p-8 lg:p-10 bg-[#12131C]">
          {!bannerImgFailed ? (
            <img
              src="/src/assets/images/theater_stage_banner_1795947835322.jpg"
              alt="Panggung teater dengan tirai beludru biru malam dan sorotan lampu amber"
              referrerPolicy="no-referrer"
              onError={() => setBannerImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#1C1F33] via-[#12131C] to-[#261D14]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F1016] via-[#0F1016]/70 to-[#0F1016]/45" />

          <div className="relative z-10 flex items-center gap-3">
            {!emblemImgFailed ? (
              <img
                src="/src/assets/images/theater_app_emblem_1795947834490.jpg"
                alt="Ikon Theater Fullday"
                referrerPolicy="no-referrer"
                onError={() => setEmblemImgFailed(true)}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl object-cover border border-white/15"
              />
            ) : (
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B]">
                <Theater className="w-5 h-5" aria-hidden="true" />
              </div>
            )}
            <span className="font-display text-base sm:text-lg font-semibold tracking-tight text-white">
              Theater Fullday
            </span>
          </div>

          <div className="relative z-10 space-y-2 sm:space-y-4 mt-4 lg:mt-0">
            <h1 className="font-display text-xl sm:text-3xl lg:text-4xl font-semibold tracking-tight text-white leading-tight text-balance">
              Ruang obrolan panggung terbuka dan percakapan pribadi.
            </h1>
            <p className="hidden sm:block text-sm lg:text-base text-[#C4C7D6] leading-relaxed max-w-md">
              Bergabung di Panggung Utama, tambahkan teman dengan PIN 8
              karakter, kirim foto terkompresi, dan bagikan file dari perangkat
              secara langsung.
            </p>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] sm:text-xs text-[#C4C7D6] sm:text-[#A2A5B8] pt-0.5">
              <span>Panggung Utama</span>
              <span aria-hidden="true">·</span>
              <span>PIN Pertemanan</span>
              <span aria-hidden="true">·</span>
              <span>Foto &amp; File</span>
            </div>
          </div>
        </section>

        {/* Right Auth Form Panel */}
        <section className="lg:col-span-6 p-5 sm:p-8 lg:p-10 flex flex-col justify-center">
          <div className="max-w-md w-full mx-auto space-y-6">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-semibold text-white">
                {mode === 'login' ? 'Masuk ke Akun' : 'Buat Akun Baru'}
              </h2>
              <p className="text-sm text-[#A2A5B8]">
                {mode === 'login'
                  ? 'Gunakan akun Google atau email terdaftar Anda.'
                  : 'Daftarkan akun untuk mendapatkan PIN pertemanan unik.'}
              </p>
            </div>

            {authNotice && (
              <div
                role="alert"
                className="rounded-xl bg-[#2D181B] border border-[#F87171]/35 px-3.5 py-2.5 text-xs text-[#FCA5A5] flex items-start justify-between gap-3 leading-relaxed"
              >
                <span>{authNotice}</span>
                {onDismissAuthNotice && (
                  <button
                    type="button"
                    onClick={onDismissAuthNotice}
                    className="text-white/80 hover:text-white underline shrink-0"
                  >
                    Tutup
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={loading !== null}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#EAEAF0] text-[#0F1016] text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
            >
              {loading === 'google' ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <svg
                  className="w-4 h-4 shrink-0"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="#4285F4"
                    d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46c-.28 1.5-1.12 2.77-2.38 3.62v3.01h3.85c2.25-2.07 3.59-5.12 3.59-8.84z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.85-3.01c-1.07.72-2.44 1.15-4.08 1.15-3.14 0-5.8-2.12-6.75-4.97H1.27v3.11C3.24 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.25 14.27c-.24-.72-.38-1.49-.38-2.27s.14-1.55.38-2.27V6.62H1.27C.46 8.23 0 10.06 0 12s.46 3.77 1.27 5.38l3.98-3.11z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.24 2.7 1.27 6.62l3.98 3.11c.95-2.85 3.61-4.98 6.75-4.98z"
                  />
                </svg>
              )}
              <span>Masuk dengan Google</span>
            </button>

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-white/10" />
              <span className="text-xs text-[#8D90A6]">atau dengan email</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            <form
              onSubmit={(e) => void handleEmailSubmit(e)}
              noValidate
              className="space-y-4"
            >
              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-medium text-[#C4C7D6]"
                  >
                    Nama tampilan
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Contoh: Arif Naufal"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#222432] border border-white/10 text-sm text-white placeholder-[#7A7E94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
                  />
                  {fieldErrors.name && (
                    <p className="text-xs text-[#F87171]" role="alert">
                      {fieldErrors.name}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-[#C4C7D6]"
                >
                  Alamat email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  placeholder="nama@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#222432] border border-white/10 text-sm text-white placeholder-[#7A7E94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
                />
                {fieldErrors.email && (
                  <p className="text-xs text-[#F87171]" role="alert">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-[#C4C7D6]"
                >
                  Kata sandi
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={
                      mode === 'register' ? 'new-password' : 'current-password'
                    }
                    placeholder="Minimal 6 karakter"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[44px] pl-3.5 pr-12 py-2.5 rounded-xl bg-[#222432] border border-white/10 text-sm text-white placeholder-[#7A7E94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
                  />
                  <button
                    type="button"
                    aria-label={
                      showPassword
                        ? 'Sembunyikan kata sandi'
                        : 'Tampilkan kata sandi'
                    }
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#A2A5B8] hover:text-white"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="text-xs text-[#F87171]" role="alert">
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#2D181B] border border-[#F87171]/30 px-3.5 py-2.5 text-xs text-[#FCA5A5] leading-relaxed"
                >
                  {submitError}
                </div>
              )}

              <button
                type="submit"
                disabled={loading !== null}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#6366F1] hover:bg-[#5558E3] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {loading === 'email' ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{mode === 'login' ? 'Masuk' : 'Daftar'}</span>
              </button>
            </form>

            <div className="pt-2 border-t border-white/10 space-y-3">
              <button
                type="button"
                onClick={() => {
                  setMode((m) => (m === 'login' ? 'register' : 'login'));
                  setFieldErrors({});
                  setSubmitError(null);
                }}
                className="min-h-[44px] w-full text-center text-xs font-medium text-[#A5A8FF] hover:text-white transition-colors"
              >
                {mode === 'login'
                  ? 'Belum punya akun? Daftar sekarang'
                  : 'Sudah punya akun? Masuk di sini'}
              </button>

              <div className="pt-2 border-t border-white/5 text-center space-y-2">
                <p className="text-[11px] text-[#8D90A6] leading-relaxed">
                  Dengan masuk atau mendaftar, Anda menyetujui ketentuan layanan
                  dan pengelolaan data Theater Fullday.
                </p>
                <div
                  className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1"
                  data-testid="auth-legal-links"
                >
                  <button
                    type="button"
                    onClick={() => openLegalModal('privacy')}
                    className="min-h-[36px] px-1.5 text-[11px] font-medium text-[#C4C7D6] hover:text-white underline underline-offset-4"
                  >
                    Kebijakan Privasi
                  </button>
                  <button
                    type="button"
                    onClick={() => openLegalModal('terms')}
                    className="min-h-[36px] px-1.5 text-[11px] font-medium text-[#C4C7D6] hover:text-white underline underline-offset-4"
                  >
                    Syarat &amp; Ketentuan
                  </button>
                  <button
                    type="button"
                    onClick={() => openLegalModal('deletion')}
                    className="min-h-[36px] px-1.5 text-[11px] font-medium text-[#C4C7D6] hover:text-white underline underline-offset-4"
                  >
                    Info Hapus Akun
                  </button>
                </div>

                <div className="pt-1 flex justify-center">
                  <PWAInstallButton variant="compact" />
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <LegalModal
        open={legalModalOpen}
        initialTab={legalTab}
        onClose={() => setLegalModalOpen(false)}
      />
    </main>
  );
};
