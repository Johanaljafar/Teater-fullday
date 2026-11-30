import React, { useState } from 'react';
import {
  Check,
  ChevronRight,
  Clapperboard,
  Clock,
  Loader2,
  Search,
  Sparkles,
  Theater,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  ActiveChatTarget,
  FriendContact,
  FriendRequest,
  UserProfile,
} from '../types/chat';
import { getPrivateChatId } from '../utils/chatLogic';
import { PWAInstallButton } from './PWAInstallButton';
import { UserAvatar } from './UserAvatar';

interface SidebarProps {
  myProfile: UserProfile;
  friends: FriendContact[];
  statusCount: number;
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  friendNotice?: string | null;
  onDismissFriendNotice?: () => void;
  activeChat: ActiveChatTarget | null;
  activeSection: 'chat' | 'status' | 'profile';
  onSelectChat: (target: ActiveChatTarget) => void;
  onOpenStatus: () => void;
  onOpenProfile: () => void;
  onOpenAddFriend: () => void;
  onAcceptRequest: (request: FriendRequest) => Promise<void>;
  onDeclineRequest: (request: FriendRequest) => Promise<void>;
  onCancelRequest: (request: FriendRequest) => Promise<void>;
}

export const Sidebar: React.FC<SidebarProps> = ({
  myProfile,
  friends,
  statusCount,
  incomingRequests,
  outgoingRequests,
  friendNotice,
  onDismissFriendNotice,
  activeChat,
  activeSection,
  onSelectChat,
  onOpenStatus,
  onOpenProfile,
  onOpenAddFriend,
  onAcceptRequest,
  onDeclineRequest,
  onCancelRequest,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [contactFilter, setContactFilter] = useState<'all' | 'online'>('all');
  const [emblemFailed, setEmblemFailed] = useState(false);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);

  const handleRequestAction = async (
    requestId: string,
    action: () => Promise<void>
  ) => {
    setRequestError(null);
    setBusyRequestId(requestId);
    try {
      await action();
    } catch (err) {
      setRequestError(
        err instanceof Error
          ? err.message
          : 'Gagal memproses permintaan pertemanan.'
      );
    } finally {
      setBusyRequestId(null);
    }
  };

  const onlineCount = friends.filter((f) => f.online).length;

  const filteredFriends = friends.filter((f) => {
    if (contactFilter === 'online' && !f.online) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      f.name.toLowerCase().includes(q) ||
      f.status.toLowerCase().includes(q) ||
      (f.pin && f.pin.toLowerCase().includes(q))
    );
  });

  const isGroupSelected =
    activeSection === 'chat' && activeChat?.chatId === 'panggung-utama';

  return (
    <aside className="flex flex-col h-full bg-[#14151E] border-r border-white/10">
      {/* Compact Top Header (56px) */}
      <header className="h-14 px-3.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {!emblemFailed ? (
            <img
              src="/src/assets/images/theater_app_emblem_1795947834490.jpg"
              alt="Logo Theater Fullday"
              referrerPolicy="no-referrer"
              onError={() => setEmblemFailed(true)}
              className="w-8 h-8 rounded-lg object-cover border border-white/15 shrink-0"
            />
          ) : (
            <div className="w-8 h-8 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B] shrink-0">
              <Theater className="w-4 h-4" aria-hidden="true" />
            </div>
          )}
          <span className="font-display text-base font-semibold tracking-tight text-white truncate">
            Theater Fullday
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <PWAInstallButton variant="compact" />
          <button
            type="button"
            onClick={onOpenAddFriend}
            className="min-h-[44px] lg:min-h-[40px] px-3.5 lg:px-3 py-1.5 rounded-xl bg-[#6366F1] hover:bg-[#5558E3] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Teman</span>
            {incomingRequests.length > 0 && (
              <span
                aria-label={`${incomingRequests.length} permintaan teman masuk`}
                className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#F59E0B] text-[#0F1016] text-[10px] font-mono font-bold inline-flex items-center justify-center leading-none"
              >
                {incomingRequests.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Buka profil dan PIN saya"
            className={`hidden lg:inline-flex items-center justify-center min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              activeSection === 'profile'
                ? 'bg-[#26293B] border-[#6366F1]/60 text-white'
                : 'bg-[#1D1F2C] hover:bg-[#26293B] border-white/10 text-[#C4C7D6]'
            }`}
          >
            Profil
          </button>
        </div>
      </header>

      {/* Scrollable Stage & Contacts List */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-4 space-y-5">
        {/* Featured Group Stage */}
        <div className="space-y-2">
          <p className="px-2 text-xs font-medium text-[#8D90A6]">Ruang Utama</p>
          <button
            type="button"
            onClick={() =>
              onSelectChat({
                chatId: 'panggung-utama',
                title: 'Panggung Utama',
                isGroup: true,
              })
            }
            className={`w-full min-h-[72px] text-left rounded-2xl p-3.5 border transition-colors flex items-center gap-3.5 active:scale-[0.99] ${
              isGroupSelected
                ? 'bg-[#212438] border-[#6366F1]/60'
                : 'bg-[#1A1C28] hover:bg-[#202334] border-white/10'
            }`}
          >
            <div className="w-11 h-11 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B] shrink-0">
              <Sparkles className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-semibold text-white truncate">
                  Panggung Utama
                </span>
                <span className="text-[11px] font-medium text-[#F59E0B] shrink-0">
                  Grup
                </span>
              </div>
              <p className="text-xs text-[#A2A5B8] truncate mt-0.5">
                Obrolan terbuka · Semua pengguna
              </p>
            </div>
            <ChevronRight
              className="w-4 h-4 text-[#7A7E94] lg:hidden shrink-0"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={onOpenStatus}
            className={`w-full min-h-[72px] text-left rounded-2xl p-3.5 border transition-colors flex items-center gap-3.5 active:scale-[0.99] ${
              activeSection === 'status'
                ? 'bg-[#212438] border-[#6366F1]/60'
                : 'bg-[#1A1C28] hover:bg-[#202334] border-white/10'
            }`}
          >
            <div className="w-11 h-11 rounded-xl bg-[#6366F1]/15 border border-[#6366F1]/30 flex items-center justify-center text-[#A5A8FF] shrink-0">
              <Clapperboard className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-semibold text-white truncate">
                  Beranda Status
                </span>
                {statusCount > 0 && (
                  <span className="text-[11px] font-mono tabular-nums text-[#A5A8FF] shrink-0">
                    {statusCount}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#A2A5B8] truncate mt-0.5">
                Video YouTube, TikTok &amp; IG otomatis putar
              </p>
            </div>
            <ChevronRight
              className="w-4 h-4 text-[#7A7E94] lg:hidden shrink-0"
              aria-hidden="true"
            />
          </button>
        </div>

        {/* Friend Requests Section (Incoming + Outgoing Pending) */}
        {(friendNotice ||
          requestError ||
          incomingRequests.length > 0 ||
          outgoingRequests.length > 0) && (
          <div className="space-y-2.5" data-testid="friend-requests-section">
            {friendNotice && (
              <div
                role="status"
                className="mx-1 rounded-xl bg-[#132920] border border-[#10B981]/30 px-3 py-2 flex items-center justify-between gap-2"
              >
                <p className="text-xs text-[#6EE7B7] leading-snug">
                  {friendNotice}
                </p>
                {onDismissFriendNotice && (
                  <button
                    type="button"
                    aria-label="Tutup notifikasi pertemanan"
                    onClick={onDismissFriendNotice}
                    className="text-[#A7F3D0] hover:text-white shrink-0 p-1"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            {requestError && (
              <div
                role="alert"
                className="mx-1 rounded-xl bg-[#2D181B] border border-[#F87171]/30 px-3 py-2 flex items-center justify-between gap-2"
              >
                <p className="text-xs text-[#FCA5A5] leading-snug">
                  {requestError}
                </p>
                <button
                  type="button"
                  aria-label="Tutup galat permintaan teman"
                  onClick={() => setRequestError(null)}
                  className="text-[#FCA5A5] hover:text-white shrink-0 p-1"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {incomingRequests.length > 0 && (
              <div className="space-y-2">
                <div className="px-2 flex items-center justify-between gap-2">
                  <h2 className="text-xs font-medium text-[#F59E0B] flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Permintaan Masuk</span>
                    <span className="font-mono tabular-nums text-white">
                      ({incomingRequests.length})
                    </span>
                  </h2>
                </div>

                <ul
                  className="space-y-2"
                  aria-label="Permintaan pertemanan masuk"
                >
                  {incomingRequests.map((req) => {
                    const isBusy = busyRequestId === req.id;
                    return (
                      <li
                        key={req.id}
                        className="mx-1 rounded-2xl bg-[#1A1C28] border border-[#F59E0B]/30 p-3 space-y-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            name={req.fromName}
                            photoUrl={req.fromPhotoUrl}
                            size="sm"
                            accentFallback
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-white truncate">
                              {req.fromName}
                            </p>
                            <p className="text-[11px] text-[#A2A5B8] truncate">
                              {req.fromStatus || 'Ingin berteman dengan Anda'}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleRequestAction(req.id, () =>
                                onAcceptRequest(req)
                              )
                            }
                            aria-label={`Terima permintaan dari ${req.fromName}`}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#6366F1] hover:bg-[#5558E3] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                          >
                            {isBusy ? (
                              <Loader2
                                className="w-3.5 h-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>Terima</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleRequestAction(req.id, () =>
                                onDeclineRequest(req)
                              )
                            }
                            aria-label={`Tolak permintaan dari ${req.fromName}`}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#222432] hover:bg-[#2D181B] border border-white/10 hover:border-[#F87171]/30 text-[#C4C7D6] hover:text-[#FCA5A5] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Tolak</span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {outgoingRequests.length > 0 && (
              <div className="space-y-2">
                <div className="px-2 flex items-center justify-between gap-2">
                  <h2 className="text-xs font-medium text-[#8D90A6] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Menunggu Persetujuan</span>
                    <span className="font-mono tabular-nums text-[#C4C7D6]">
                      ({outgoingRequests.length})
                    </span>
                  </h2>
                </div>

                <ul
                  className="space-y-1.5"
                  aria-label="Permintaan pertemanan terkirim"
                >
                  {outgoingRequests.map((req) => {
                    const isBusy = busyRequestId === req.id;
                    return (
                      <li
                        key={req.id}
                        className="mx-1 rounded-xl bg-[#171822] border border-white/10 px-3 py-2.5 flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-mono font-semibold text-white tracking-wider truncate">
                            PIN: {req.toPin}
                          </p>
                          <p className="text-[11px] text-[#A2A5B8] truncate">
                            Menunggu penerima menyetujui
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleRequestAction(req.id, () =>
                              onCancelRequest(req)
                            )
                          }
                          aria-label={`Batalkan permintaan ke PIN ${req.toPin}`}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#222432] hover:bg-[#2D181B] border border-white/10 text-[11px] font-medium text-[#C4C7D6] hover:text-[#FCA5A5] transition-colors shrink-0 disabled:opacity-60"
                        >
                          {isBusy ? '...' : 'Batalkan'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Contacts Search, Segmented Filter & List */}
        <div className="space-y-2.5">
          <div className="px-2 flex items-center justify-between gap-2">
            <h2 className="text-xs font-medium text-[#8D90A6] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Daftar Kontak</span>
              <span className="font-mono tabular-nums text-[#C4C7D6]">
                ({friends.length})
              </span>
            </h2>

            <div
              role="group"
              aria-label="Filter status kontak"
              className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#1B1D29] border border-white/10"
            >
              <button
                type="button"
                onClick={() => setContactFilter('all')}
                className={`min-h-[30px] px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  contactFilter === 'all'
                    ? 'bg-[#2A2D40] text-white'
                    : 'text-[#8D90A6] hover:text-white'
                }`}
              >
                Semua
              </button>
              <button
                type="button"
                onClick={() => setContactFilter('online')}
                className={`min-h-[30px] px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  contactFilter === 'online'
                    ? 'bg-[#2A2D40] text-[#34D399]'
                    : 'text-[#8D90A6] hover:text-white'
                }`}
              >
                Online ({onlineCount})
              </button>
            </div>
          </div>

          <div className="relative px-1">
            <label htmlFor="contact-search" className="sr-only">
              Cari kontak
            </label>
            <Search
              className="w-4 h-4 text-[#7A7E94] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="contact-search"
              type="search"
              placeholder="Cari nama atau status..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[44px] lg:min-h-[40px] pl-9 pr-10 py-2 rounded-xl bg-[#1B1D29] border border-white/10 text-sm lg:text-xs text-white placeholder-[#7A7E94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Hapus pencarian kontak"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-[#8D90A6] hover:text-white"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {filteredFriends.length === 0 ? (
            <div className="mx-1 rounded-2xl border border-white/5 bg-[#171822] p-5 text-center space-y-2.5">
              <p className="text-xs text-[#A2A5B8] leading-relaxed">
                {friends.length === 0
                  ? 'Belum ada kontak teman. Ketuk tombol "+ Teman" untuk menambahkan teman menggunakan PIN.'
                  : contactFilter === 'online' && !searchQuery
                    ? 'Tidak ada teman yang sedang online saat ini.'
                    : 'Kontak tidak ditemukan untuk kata kunci tersebut.'}
              </p>
              {friends.length === 0 && (
                <button
                  type="button"
                  onClick={onOpenAddFriend}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#222432] hover:bg-[#2C2F42] text-xs font-medium text-[#A5A8FF] transition-colors"
                >
                  Masukkan PIN Teman
                </button>
              )}
            </div>
          ) : (
            <ul
              className="divide-y divide-white/[0.06]"
              aria-label="Kontak teman"
            >
              {filteredFriends.map((friend) => {
                const dmId = getPrivateChatId(myProfile.uid, friend.uid);
                const isSelected =
                  activeSection === 'chat' && activeChat?.chatId === dmId;

                return (
                  <li key={friend.uid}>
                    <button
                      type="button"
                      onClick={() =>
                        onSelectChat({
                          chatId: dmId,
                          title: friend.name,
                          isGroup: false,
                          friendUid: friend.uid,
                        })
                      }
                      className={`w-full min-h-[64px] text-left px-3 py-3 rounded-xl transition-colors flex items-center gap-3 active:scale-[0.99] ${
                        isSelected ? 'bg-[#212438]' : 'hover:bg-[#1B1D2A]'
                      }`}
                    >
                      <UserAvatar
                        name={friend.name}
                        photoUrl={friend.photoUrl}
                        size="md"
                        showOnlineDot
                        online={friend.online}
                        dotBorderClass="border-[#14151E]"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-white truncate">
                            {friend.name}
                          </span>
                          <span
                            className={`text-[11px] shrink-0 ${
                              friend.online
                                ? 'text-[#34D399]'
                                : 'text-[#8D90A6]'
                            }`}
                          >
                            {friend.online ? 'Online' : 'Offline'}
                          </span>
                        </div>
                        <p className="text-xs text-[#A2A5B8] truncate mt-0.5">
                          {friend.status ||
                            (friend.online ? 'Sedang aktif' : 'Sedang offline')}
                        </p>
                      </div>

                      <ChevronRight
                        className="w-4 h-4 text-[#686C82] lg:hidden shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Desktop Current User Summary Footer */}
      <div className="hidden lg:flex items-center justify-between gap-2.5 px-3.5 py-3 border-t border-white/10 bg-[#12131B] shrink-0">
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex items-center gap-2.5 min-w-0 text-left rounded-xl hover:bg-white/5 p-1 -m-1 transition-colors flex-1"
        >
          <UserAvatar
            name={myProfile.name}
            photoUrl={myProfile.photoUrl}
            size="sm"
            accentFallback
            showOnlineDot
            online
            dotBorderClass="border-[#12131B]"
          />
          <div className="min-w-0">
            <p className="text-xs font-medium text-white truncate">
              {myProfile.name}
            </p>
            <p className="text-[11px] font-mono text-[#A2A5B8] truncate">
              PIN: {myProfile.pin || 'Memuat...'}
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={onOpenProfile}
          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#222432] hover:bg-[#2C2F42] text-xs font-medium text-[#C4C7D6] transition-colors whitespace-nowrap shrink-0"
        >
          Kelola
        </button>
      </div>
    </aside>
  );
};
