import React, { useEffect, useRef } from 'react';
import { Mic, MicOff, Phone, PhoneIncoming, PhoneOff, X } from 'lucide-react';
import type { CallSession } from '../types/chat';
import { formatCallDuration } from '../utils/audioNote';
import { UserAvatar } from './UserAvatar';

interface CallOverlayProps {
  incomingCall: CallSession | null;
  activeCall: CallSession | null;
  myUid: string;
  connectionState: RTCPeerConnectionState | 'initializing';
  isMuted: boolean;
  durationSec: number;
  remoteStream: MediaStream | null;
  callNotice: string | null;
  onAcceptIncoming: (call: CallSession) => void;
  onDeclineIncoming: (call: CallSession) => void;
  onToggleMute: () => void;
  onEndCall: () => void;
  onDismissNotice: () => void;
}

export const CallOverlay: React.FC<CallOverlayProps> = ({
  incomingCall,
  activeCall,
  myUid,
  connectionState,
  isMuted,
  durationSec,
  remoteStream,
  callNotice,
  onAcceptIncoming,
  onDeclineIncoming,
  onToggleMute,
  onEndCall,
  onDismissNotice,
}) => {
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const audioEl = remoteAudioRef.current;
    if (!audioEl) return;
    if (!remoteStream) {
      audioEl.srcObject = null;
      return;
    }
    audioEl.srcObject = remoteStream;
    void audioEl.play().catch(() => {
      // Ignore autoplay restriction; user gesture already triggered call accept/start
    });
  }, [remoteStream]);

  const peerName = activeCall
    ? activeCall.callerUid === myUid
      ? activeCall.calleeName
      : activeCall.callerName
    : '';
  const peerPhoto = activeCall
    ? activeCall.callerUid === myUid
      ? activeCall.calleePhotoUrl
      : activeCall.callerPhotoUrl
    : undefined;

  const getStatusLabel = (): string => {
    if (!activeCall) return '';
    if (activeCall.status === 'ringing') {
      return activeCall.callerUid === myUid
        ? 'Memanggil...'
        : 'Menghubungkan...';
    }
    if (connectionState === 'connected') {
      return formatCallDuration(durationSec);
    }
    if (
      connectionState === 'connecting' ||
      connectionState === 'new' ||
      connectionState === 'initializing'
    ) {
      return 'Menghubungkan audio...';
    }
    if (connectionState === 'disconnected') {
      return 'Koneksi audio terganggu...';
    }
    return 'Panggilan berakhir';
  };

  return (
    <>
      <audio ref={remoteAudioRef} autoPlay playsInline className="sr-only" />

      {callNotice && !activeCall && !incomingCall && (
        <div
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-[#1C1E2B] border border-white/15 shadow-2xl px-4 py-3 flex items-center justify-between gap-3"
        >
          <p className="text-xs text-[#E4E6F0]">{callNotice}</p>
          <button
            type="button"
            aria-label="Tutup pemberitahuan panggilan"
            onClick={onDismissNotice}
            className="min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center text-[#A2A5B8] hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {!activeCall && incomingCall && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="incoming-call-title"
          data-testid="incoming-call-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#171824] border border-white/15 shadow-2xl p-6 flex flex-col items-center text-center space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-[#34D399] text-xs font-medium">
              <PhoneIncoming className="w-3.5 h-3.5 animate-pulse" aria-hidden="true" />
              <span>Panggilan Suara Masuk</span>
            </div>

            <div className="space-y-3 flex flex-col items-center">
              <div className="p-1.5 rounded-full bg-[#6366F1]/20 ring-4 ring-[#6366F1]/15">
                <UserAvatar
                  name={incomingCall.callerName}
                  photoUrl={incomingCall.callerPhotoUrl}
                  size="lg"
                />
              </div>
              <div>
                <h2
                  id="incoming-call-title"
                  className="font-display text-lg font-semibold text-white"
                >
                  {incomingCall.callerName}
                </h2>
                <p className="text-xs text-[#A2A5B8] mt-0.5">
                  Ingin melakukan panggilan suara pribadi
                </p>
              </div>
            </div>

            <div className="w-full grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                data-testid="decline-call-btn"
                onClick={() => onDeclineIncoming(incomingCall)}
                className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <PhoneOff className="w-4 h-4" aria-hidden="true" />
                <span>Tolak</span>
              </button>

              <button
                type="button"
                data-testid="accept-call-btn"
                onClick={() => onAcceptIncoming(incomingCall)}
                className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#071A12] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Phone className="w-4 h-4" aria-hidden="true" />
                <span>Terima</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {activeCall && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="active-call-title"
          data-testid="active-call-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#171824] border border-white/15 shadow-2xl p-6 flex flex-col items-center text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#6366F1]/15 border border-[#6366F1]/30 text-[#A5A8FF] text-xs font-medium">
              <span className="w-2 h-2 rounded-full bg-[#34D399] animate-pulse" aria-hidden="true" />
              <span>Panggilan Suara</span>
            </div>

            <div className="space-y-3 flex flex-col items-center">
              <div className="p-1.5 rounded-full bg-[#6366F1]/20 ring-4 ring-[#6366F1]/15">
                <UserAvatar
                  name={peerName}
                  photoUrl={peerPhoto}
                  size="lg"
                />
              </div>
              <div>
                <h2
                  id="active-call-title"
                  className="font-display text-xl font-semibold text-white"
                >
                  {peerName}
                </h2>
                <p
                  data-testid="active-call-status"
                  className="text-sm font-mono tabular-nums text-[#34D399] mt-1"
                >
                  {getStatusLabel()}
                </p>
              </div>
            </div>

            <div className="w-full grid grid-cols-2 gap-3">
              <button
                type="button"
                data-testid="toggle-call-mute-btn"
                aria-pressed={isMuted}
                onClick={onToggleMute}
                className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors ${
                  isMuted
                    ? 'bg-[#F59E0B]/20 border-[#F59E0B]/40 text-[#FBBF24]'
                    : 'bg-[#222432] hover:bg-[#2C2F42] border-white/10 text-white'
                }`}
              >
                {isMuted ? (
                  <MicOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{isMuted ? 'Dibisukan' : 'Bisukan'}</span>
              </button>

              <button
                type="button"
                data-testid="end-call-btn"
                onClick={onEndCall}
                className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <PhoneOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Akhiri</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
