import React, { useEffect, useState } from 'react';
import { ExternalLink, FileCheck2, Shield, Trash2, X } from 'lucide-react';

export type LegalTab = 'privacy' | 'terms' | 'deletion';

interface LegalModalProps {
  open: boolean;
  initialTab?: LegalTab;
  onClose: () => void;
}

const TAB_ITEMS: { id: LegalTab; label: string; href: string }[] = [
  { id: 'privacy', label: 'Privasi', href: '/privacy.html' },
  { id: 'terms', label: 'Ketentuan', href: '/terms.html' },
  { id: 'deletion', label: 'Hapus Akun', href: '/delete-account.html' },
];

export const LegalModal: React.FC<LegalModalProps> = ({
  open,
  initialTab = 'privacy',
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<LegalTab>(initialTab);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const currentTabMeta =
    TAB_ITEMS.find((t) => t.id === activeTab) ?? TAB_ITEMS[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      data-testid="legal-info-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5"
    >
      <div className="w-full max-w-lg max-h-[88dvh] flex flex-col rounded-2xl bg-[#171822] border border-white/15 shadow-2xl overflow-hidden">
        <header className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#6366F1]/20 border border-[#6366F1]/40 flex items-center justify-center text-[#A5A8FF] shrink-0">
              {activeTab === 'privacy' ? (
                <Shield className="w-4 h-4" aria-hidden="true" />
              ) : activeTab === 'terms' ? (
                <FileCheck2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              )}
            </div>
            <h2
              id="legal-modal-title"
              className="font-display text-base font-semibold text-white truncate"
            >
              Informasi Privasi &amp; Kepatuhan
            </h2>
          </div>

          <button
            type="button"
            aria-label="Tutup jendela informasi legal"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl flex items-center justify-center text-[#A2A5B8] hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </header>

        <div className="px-4 sm:px-5 pt-3 shrink-0">
          <div
            role="tablist"
            aria-label="Kategori informasi legal"
            className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#11121A] border border-white/10"
          >
            {TAB_ITEMS.map((item) => {
              const selected = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(item.id)}
                  className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-medium transition-colors truncate ${
                    selected
                      ? 'bg-[#6366F1] text-white'
                      : 'text-[#A2A5B8] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3 text-xs sm:text-sm text-[#C4C7D6] leading-relaxed">
          {activeTab === 'privacy' && (
            <>
              <p className="text-white font-semibold">
                Kebijakan Privasi Theater Fullday
              </p>
              <p>
                Theater Fullday mengumpulkan data minimal yang diperlukan untuk
                menjalankan obrolan real-time: alamat email autentikasi, nama
                tampilan, status, PIN pertemanan 8 karakter, pesan, foto
                terkompresi, dan lampiran file.
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  Autentikasi dan penyimpanan data menggunakan layanan Google
                  Firebase dengan koneksi terenkripsi (HTTPS/TLS).
                </li>
                <li>
                  Data profil tidak dijual kepada pihak ketiga dan hanya
                  dibagikan ke kontak teman yang Anda tambahkan melalui PIN.
                </li>
                <li>
                  Anda dapat memperbarui profil, memblokir pengguna, atau
                  menghapus akun permanen kapan saja.
                </li>
              </ul>
              <p className="text-xs text-[#A2A5B8]">
                Kontak resmi privasi:{' '}
                <a
                  href="mailto:fulldaytheater@gmail.com"
                  className="text-[#A5A8FF] underline"
                >
                  fulldaytheater@gmail.com
                </a>
              </p>
            </>
          )}

          {activeTab === 'terms' && (
            <>
              <p className="text-white font-semibold">
                Syarat &amp; Ketentuan Komunitas
              </p>
              <p>
                Panggung Utama adalah ruang obrolan terbuka bagi pengguna
                terdaftar. Demi kenyamanan bersama, setiap pengguna wajib menjaga
                etika berkomunikasi:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  Dilarang mengirim spam, pelecehan, ujaran kebencian, konten
                  eksplisit, atau file berbahaya.
                </li>
                <li>
                  Gunakan tombol <strong>Laporkan</strong> pada pesan pengguna
                  lain apabila menemukan pelanggaran aturan.
                </li>
                <li>
                  Pemblokiran langsung menyembunyikan pesan dari akun tersebut
                  dan dapat dikelola ulang di menu Profil.
                </li>
              </ul>
            </>
          )}

          {activeTab === 'deletion' && (
            <>
              <p className="text-white font-semibold">
                Penghapusan Akun &amp; Data Pengguna
              </p>
              <p>
                Sesuai kebijakan Google Play Console, pengguna yang membuat akun
                di Theater Fullday dapat menghapus akun secara langsung dari
                dalam aplikasi:
              </p>
              <ol className="list-decimal pl-5 space-y-1.5">
                <li>
                  Masuk ke akun Anda, lalu buka tab <strong>Profil &amp; PIN</strong>.
                </li>
                <li>
                  Pilih bagian <strong>Hapus Akun Permanen</strong>.
                </li>
                <li>
                  Ketik <strong>HAPUS</strong> dan selesaikan verifikasi ulang
                  login jika diminta.
                </li>
              </ol>
              <p className="text-xs text-[#A2A5B8]">
                Tindakan ini menghapus akun Firebase Auth, profil, email privat,
                PIN, daftar teman, dan daftar blokir milik Anda. Bantuan email:{' '}
                <a
                  href="mailto:fulldaytheater@gmail.com"
                  className="text-[#A5A8FF] underline"
                >
                  fulldaytheater@gmail.com
                </a>
              </p>
            </>
          )}
        </div>

        <footer className="px-4 sm:px-5 py-3 border-t border-white/10 bg-[#14151E] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <a
            href={currentTabMeta.href}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3 py-2 rounded-xl bg-[#222432] hover:bg-[#2C2F42] border border-white/10 text-xs font-medium text-[#A5A8FF] hover:text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Buka Halaman Publik</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5558E3] text-xs font-semibold text-white transition-colors"
          >
            Mengerti
          </button>
        </footer>
      </div>
    </div>
  );
};
