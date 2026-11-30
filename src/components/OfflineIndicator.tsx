import React from 'react';
import { WifiOff } from 'lucide-react';
import { useNetworkOnline } from '../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useNetworkOnline();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-5 left-4 z-50 flex items-center gap-2.5 rounded-xl bg-[#2B2012] border border-[#F59E0B]/40 px-3.5 py-2 text-xs font-medium text-[#FCD34D] shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>Mode Offline · Menunggu koneksi kembali</span>
    </div>
  );
};
