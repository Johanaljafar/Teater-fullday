import React, { useEffect, useMemo, useRef, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  Clapperboard,
  Loader2,
  MessageSquare,
  User as UserIcon,
} from 'lucide-react';
import {
  acceptFriendRequest,
  blockUser,
  createStatusPost,
  declineOrCancelFriendRequest,
  deleteMyAccount,
  deleteStatusPost,
  ensureUserProfileAndPin,
  getInitialAuthSnapshot,
  markPrivateMessagesAsRead,
  reauthenticateUserForDeletion,
  reportChatMessage,
  sendChatMessage,
  sendFriendRequestByPin,
  setStagePresence,
  setTypingStatus,
  signOutFirebase,
  subscribeToAuthSession,
  subscribeToBlockedUsers,
  subscribeToFriends,
  subscribeToIncomingFriendRequests,
  subscribeToMessages,
  subscribeToMyProfile,
  subscribeToOutgoingFriendRequests,
  subscribeToPeerTyping,
  subscribeToStagePresence,
  subscribeToStatusPosts,
  unblockUser,
  updateOnlineState,
  updateUserPhoto,
  updateUserStatus,
  uploadChatFileAndSend,
} from './services/chatService';
import {
  answerVoiceCall,
  declineOrMissCall,
  startVoiceCall,
  subscribeToIncomingCalls,
  type CallController,
} from './services/callService';
import {
  filterActiveStageAttendees,
  filterVisibleMessages,
  getPrivateChatId,
  hasNewIncomingMessageFromOtherUser,
  isTypingStatusFresh,
  resolveAppScreenPhase,
  shouldTriggerReadReceipts,
} from './utils/chatLogic';
import {
  STAGE_SOUND_OPTIONS,
  loadStageSoundSettings,
  playStageNotificationSound,
  saveStageSoundSettings,
  type StageSoundSettings,
} from './utils/stageSound';
import type {
  ActiveChatTarget,
  BlockedUser,
  CallSession,
  ChatMessage,
  FriendContact,
  FriendRequest,
  MobileView,
  ReportReason,
  SendFriendRequestResult,
  StageAttendee,
  StatusPost,
  UserProfile,
} from './types/chat';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { Sidebar } from './components/Sidebar';
import { ChatRoom } from './components/ChatRoom';
import { ProfileView } from './components/ProfileView';
import { StatusFeedView } from './components/StatusFeedView';
import { AddFriendModal } from './components/AddFriendModal';
import { CallOverlay } from './components/CallOverlay';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  initAndroidNativeUI,
  registerAndroidBackButton,
} from './utils/androidBridge';

const DEFAULT_GROUP_TARGET: ActiveChatTarget = {
  chatId: 'panggung-utama',
  title: 'Panggung Utama',
  isGroup: true,
};

function TheaterFulldayApp() {
  const initialAuth = useMemo(() => getInitialAuthSnapshot(), []);

  const [firebaseUser, setFirebaseUser] = useState<User | null | undefined>(
    initialAuth.user
  );
  const [authReady, setAuthReady] = useState<boolean>(initialAuth.ready);
  const [authError, setAuthError] = useState<string | null>(initialAuth.error);

  const [myProfile, setMyProfile] = useState<UserProfile | null>(null);
  const [profileTimedOut, setProfileTimedOut] = useState(false);
  const [friends, setFriends] = useState<FriendContact[]>([]);
  const [statusPosts, setStatusPosts] = useState<StatusPost[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequest[]>([]);
  const [friendNotice, setFriendNotice] = useState<string | null>(null);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [stageAttendeesRaw, setStageAttendeesRaw] = useState<StageAttendee[]>(
    []
  );
  const [presenceTick, setPresenceTick] = useState(0);
  const [peerTypingRaw, setPeerTypingRaw] = useState<{
    isTyping: boolean;
    updatedAt: number;
  } | null>(null);
  const [typingTick, setTypingTick] = useState(0);
  const [asyncError, setAsyncError] = useState<Error | null>(null);

  const [activeChat, setActiveChat] =
    useState<ActiveChatTarget>(DEFAULT_GROUP_TARGET);
  const [desktopSection, setDesktopSection] = useState<
    'chat' | 'status' | 'profile'
  >('chat');
  const [mobileView, setMobileView] = useState<MobileView>('home');
  const [addFriendOpen, setAddFriendOpen] = useState(false);
  const [soundSettings, setSoundSettings] = useState<StageSoundSettings>(() =>
    loadStageSoundSettings()
  );
  const knownMessageIdsByChatRef = useRef<Map<string, Set<string>>>(new Map());
  const [isTabVisible, setIsTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );
  const [isDesktopViewport, setIsDesktopViewport] = useState(() =>
    typeof window === 'undefined'
      ? true
      : window.matchMedia('(min-width: 1024px)').matches
  );

  // 1-on-1 Voice Call state
  const [incomingCalls, setIncomingCalls] = useState<CallSession[]>([]);
  const [activeCall, setActiveCall] = useState<CallSession | null>(null);
  const [callConnectionState, setCallConnectionState] = useState<
    RTCPeerConnectionState | 'initializing'
  >('initializing');
  const [isCallMuted, setIsCallMuted] = useState(false);
  const [callDurationSec, setCallDurationSec] = useState(0);
  const [remoteCallStream, setRemoteCallStream] = useState<MediaStream | null>(
    null
  );
  const [callNotice, setCallNotice] = useState<string | null>(null);
  const callControllerRef = useRef<CallController | null>(null);
  const notifiedCallIdsRef = useRef<Set<string>>(new Set());

  if (asyncError) {
    throw asyncError;
  }

  // Initialize native Android status bar appearance when running inside Capacitor APK
  useEffect(() => {
    void initAndroidNativeUI();
  }, []);

  // Handle Android hardware Back button cleanly across modals and mobile views
  useEffect(() => {
    return registerAndroidBackButton(() => {
      if (activeCall || incomingCalls.length > 0) {
        return true;
      }
      if (addFriendOpen) {
        setAddFriendOpen(false);
        return true;
      }
      if (mobileView !== 'home') {
        setDesktopSection('chat');
        setMobileView('home');
        return true;
      }
      if (desktopSection !== 'chat') {
        setDesktopSection('chat');
        return true;
      }
      return false;
    });
  }, [activeCall, incomingCalls.length, addFriendOpen, mobileView, desktopSection]);

  // Derive firebaseUser directly from an established auth subscriber that runs immediately
  useEffect(() => {
    return subscribeToAuthSession({
      onAuthChange: (user) => {
        setFirebaseUser(user);
        setAuthReady(true);
        if (user) {
          void ensureUserProfileAndPin(user).catch((err) => {
            setAsyncError(err instanceof Error ? err : new Error(String(err)));
          });
        } else {
          setMyProfile(null);
          setProfileTimedOut(false);
          setFriends([]);
          setStatusPosts([]);
          setIncomingRequests([]);
          setOutgoingRequests([]);
          setFriendNotice(null);
          setBlockedUsers([]);
          setMessages([]);
          setStageAttendeesRaw([]);
          setIncomingCalls([]);
          callControllerRef.current?.cleanup();
          callControllerRef.current = null;
          setActiveCall(null);
          setRemoteCallStream(null);
          knownMessageIdsByChatRef.current.clear();
          notifiedCallIdsRef.current.clear();
        }
      },
      onAuthError: (message) => {
        setAuthError(message);
      },
    });
  }, []);

  // Online presence updates for signed-in Firebase users
  useEffect(() => {
    if (!firebaseUser) return;
    void updateOnlineState(firebaseUser.uid, true).catch(() => undefined);

    const onVisibilityChange = () => {
      void updateOnlineState(
        firebaseUser.uid,
        document.visibilityState === 'visible'
      ).catch(() => undefined);
    };

    const onPageHide = () => {
      void updateOnlineState(firebaseUser.uid, false).catch(() => undefined);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [firebaseUser]);

  // Track tab and viewport visibility so private read receipts fire only when recipient views the room
  useEffect(() => {
    const onTabVisibility = () => {
      setIsTabVisible(document.visibilityState === 'visible');
    };
    const mql = window.matchMedia('(min-width: 1024px)');
    const onViewportChange = (e: MediaQueryListEvent) => {
      setIsDesktopViewport(e.matches);
    };
    setIsDesktopViewport(mql.matches);
    document.addEventListener('visibilitychange', onTabVisibility);
    mql.addEventListener('change', onViewportChange);
    return () => {
      document.removeEventListener('visibilitychange', onTabVisibility);
      mql.removeEventListener('change', onViewportChange);
    };
  }, []);

  // Subscribe to profile & friends when authenticated with Firebase
  useEffect(() => {
    if (!firebaseUser) return;

    setProfileTimedOut(false);
    const profileTimer = window.setTimeout(() => {
      setProfileTimedOut(true);
    }, 6000);

    const unsubProfile = subscribeToMyProfile(
      firebaseUser.uid,
      (prof) => {
        if (prof) {
          window.clearTimeout(profileTimer);
          setProfileTimedOut(false);
        }
        setMyProfile(prof);
      },
      (err) => {
        window.clearTimeout(profileTimer);
        setAsyncError(err);
      }
    );

    const unsubFriends = subscribeToFriends(
      firebaseUser.uid,
      (list) => setFriends(list),
      (err) => setAsyncError(err)
    );

    const unsubIncomingRequests = subscribeToIncomingFriendRequests(
      firebaseUser.uid,
      (list) => setIncomingRequests(list),
      (err) => setAsyncError(err)
    );

    const unsubOutgoingRequests = subscribeToOutgoingFriendRequests(
      firebaseUser.uid,
      (list) => setOutgoingRequests(list),
      (err) => setAsyncError(err)
    );

    const unsubBlocked = subscribeToBlockedUsers(
      firebaseUser.uid,
      (list) => setBlockedUsers(list),
      (err) => setAsyncError(err)
    );

    const unsubStatusPosts = subscribeToStatusPosts(
      (list) => setStatusPosts(list),
      (err) => setAsyncError(err)
    );

    return () => {
      window.clearTimeout(profileTimer);
      unsubProfile();
      unsubFriends();
      unsubIncomingRequests();
      unsubOutgoingRequests();
      unsubBlocked();
      unsubStatusPosts();
    };
  }, [firebaseUser]);

  // Subscribe to active chat messages when authenticated with Firebase
  useEffect(() => {
    if (!firebaseUser) return;

    const unsub = subscribeToMessages(
      activeChat.chatId,
      (msgs) => setMessages(msgs),
      (err) => setAsyncError(err)
    );
    return unsub;
  }, [firebaseUser, activeChat.chatId]);

  // Subscribe to Panggung Utama real-time presence list when signed in
  useEffect(() => {
    if (!firebaseUser) {
      setStageAttendeesRaw([]);
      return;
    }

    const unsub = subscribeToStagePresence(
      (list) => {
        setStageAttendeesRaw(list);
        setPresenceTick((t) => t + 1);
      },
      () => {
        // Non-fatal: keep chat usable if presence listener encounters transient issue
      }
    );
    return unsub;
  }, [firebaseUser]);

  // Periodically expire stale stage presence rows client-side
  useEffect(() => {
    if (!firebaseUser || !activeChat.isGroup) return;
    const interval = window.setInterval(() => {
      setPresenceTick((t) => t + 1);
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [firebaseUser, activeChat.isGroup]);

  // Publish & heartbeat user presence while actively inside Panggung Utama
  const isInPanggungUtama = Boolean(
    firebaseUser &&
      myProfile &&
      isTabVisible &&
      activeChat.chatId === 'panggung-utama' &&
      desktopSection === 'chat' &&
      (isDesktopViewport || mobileView === 'chat')
  );

  useEffect(() => {
    if (!isInPanggungUtama || !myProfile) return;

    void setStagePresence(myProfile, true).catch(() => undefined);

    const heartbeat = window.setInterval(() => {
      void setStagePresence(myProfile, true).catch(() => undefined);
    }, 30_000);

    const onPageHide = () => {
      void setStagePresence(myProfile, false).catch(() => undefined);
    };
    window.addEventListener('pagehide', onPageHide);

    return () => {
      window.clearInterval(heartbeat);
      window.removeEventListener('pagehide', onPageHide);
      void setStagePresence(myProfile, false).catch(() => undefined);
    };
  }, [
    isInPanggungUtama,
    myProfile?.uid,
    myProfile?.name,
    myProfile?.status,
    myProfile?.photoUrl,
  ]);

  // Subscribe to real-time typing status of the recipient in private chats
  useEffect(() => {
    if (!firebaseUser || activeChat.isGroup) {
      setPeerTypingRaw(null);
      return;
    }

    const unsub = subscribeToPeerTyping(
      activeChat.chatId,
      activeChat.friendUid,
      (status) => {
        setPeerTypingRaw(status);
        setTypingTick((t) => t + 1);
      },
      () => {
        // Non-fatal: keep chat usable even if typing listener fails
        setPeerTypingRaw(null);
      }
    );
    return unsub;
  }, [firebaseUser, activeChat]);

  // Auto-expire stale Firebase typing indicators after TYPING_EXPIRY_MS
  useEffect(() => {
    if (!peerTypingRaw?.isTyping) return;
    const timer = window.setInterval(() => {
      setTypingTick((t) => t + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [peerTypingRaw]);

  const activeProfile = myProfile;
  const activeFriends = friends;
  const activeMessages = messages;
  const activeEmail = firebaseUser?.email || 'Tidak ada email';
  const usesPasswordAuth = Boolean(
    firebaseUser?.providerData?.some((p) => p.providerId === 'password')
  );
  const blockedUids = useMemo(
    () => new Set(blockedUsers.map((b) => b.uid)),
    [blockedUsers]
  );

  const showCallNotice = (msg: string) => {
    setCallNotice(msg);
    window.setTimeout(() => {
      setCallNotice((prev) => (prev === msg ? null : prev));
    }, 5000);
  };

  // Subscribe to incoming voice calls when authenticated
  useEffect(() => {
    if (!firebaseUser) {
      setIncomingCalls([]);
      return;
    }

    return subscribeToIncomingCalls(
      firebaseUser.uid,
      (calls) => {
        setIncomingCalls(calls);
      },
      () => {
        // Non-fatal if call listener encounters transient offline state
      }
    );
  }, [firebaseUser]);

  const visibleIncomingCall = useMemo(() => {
    if (activeCall) return null;
    return (
      incomingCalls.find(
        (call) => !blockedUids.has(call.callerUid)
      ) ?? null
    );
  }, [incomingCalls, blockedUids, activeCall]);

  // Play stage chime when a new incoming call starts ringing
  useEffect(() => {
    if (!visibleIncomingCall) return;
    if (notifiedCallIdsRef.current.has(visibleIncomingCall.id)) return;
    notifiedCallIdsRef.current.add(visibleIncomingCall.id);
    if (soundSettings.enabled) {
      void playStageNotificationSound(soundSettings.soundId);
    }
  }, [visibleIncomingCall, soundSettings.enabled, soundSettings.soundId]);

  // Auto-expire unanswered outgoing call after 45 seconds
  useEffect(() => {
    if (
      !activeCall ||
      activeCall.status !== 'ringing' ||
      activeCall.callerUid !== firebaseUser?.uid
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      const ctrl = callControllerRef.current;
      callControllerRef.current = null;
      if (ctrl) {
        void ctrl.endCall('missed');
      }
      setActiveCall(null);
      setRemoteCallStream(null);
      setIsCallMuted(false);
      setCallDurationSec(0);
      showCallNotice(`${activeCall.calleeName} tidak menjawab panggilan.`);
    }, 45_000);

    return () => window.clearTimeout(timer);
  }, [activeCall, firebaseUser?.uid]);

  // Live active call duration timer
  useEffect(() => {
    if (!activeCall || activeCall.status !== 'active') {
      setCallDurationSec(0);
      return;
    }
    const startMs = Date.now();
    const interval = window.setInterval(() => {
      setCallDurationSec(Math.floor((Date.now() - startMs) / 1000));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeCall?.id, activeCall?.status]);

  // Cleanup active WebRTC call if app unmounts
  useEffect(() => {
    return () => {
      callControllerRef.current?.cleanup();
      callControllerRef.current = null;
    };
  }, []);

  const activeSoundLabel = useMemo(() => {
    return (
      STAGE_SOUND_OPTIONS.find((opt) => opt.id === soundSettings.soundId)
        ?.label || 'Bel Panggung'
    );
  }, [soundSettings.soundId]);

  const handleUpdateSoundSettings = (next: StageSoundSettings) => {
    setSoundSettings(next);
    saveStageSoundSettings(next);
  };

  const handleToggleSound = () => {
    const next: StageSoundSettings = {
      ...soundSettings,
      enabled: !soundSettings.enabled,
    };
    handleUpdateSoundSettings(next);
    if (next.enabled) {
      void playStageNotificationSound(next.soundId);
    }
  };

  // Play signature stage sound when a genuinely new incoming message arrives after chat hydration
  useEffect(() => {
    if (!activeProfile) return;
    const chatId = activeChat.chatId;
    const prevSet = knownMessageIdsByChatRef.current.get(chatId);
    const visibleMessages = filterVisibleMessages(activeMessages, blockedUids);
    const nextIds = new Set(visibleMessages.map((m) => m.id));

    if (!prevSet) {
      knownMessageIdsByChatRef.current.set(chatId, nextIds);
      return;
    }

    const shouldNotify =
      soundSettings.enabled &&
      hasNewIncomingMessageFromOtherUser(
        prevSet,
        visibleMessages,
        activeProfile.uid
      );

    knownMessageIdsByChatRef.current.set(chatId, nextIds);
    if (shouldNotify) {
      void playStageNotificationSound(soundSettings.soundId);
    }
  }, [
    activeChat.chatId,
    activeMessages,
    activeProfile,
    blockedUids,
    soundSettings.enabled,
    soundSettings.soundId,
  ]);

  const currentFriendInfo = useMemo(() => {
    if (activeChat.isGroup) return undefined;
    return activeFriends.find((f) => f.uid === activeChat.friendUid);
  }, [activeChat, activeFriends]);

  const friendUids = useMemo(
    () => new Set(activeFriends.map((f) => f.uid)),
    [activeFriends]
  );

  const visibleStageAttendees = useMemo(() => {
    if (!activeProfile) return [];
    void presenceTick;
    return filterActiveStageAttendees(stageAttendeesRaw, {
      viewerUid: activeProfile.uid,
      blockedUids,
      friendUids,
    });
  }, [stageAttendeesRaw, activeProfile, blockedUids, friendUids, presenceTick]);

  const avatarByUid = useMemo(() => {
    const map: Record<string, string | undefined> = {};
    if (activeProfile) {
      map[activeProfile.uid] = activeProfile.photoUrl;
    }
    for (const a of visibleStageAttendees) {
      if (a.photoUrl) {
        map[a.uid] = a.photoUrl;
      }
    }
    for (const f of activeFriends) {
      if (f.photoUrl) {
        map[f.uid] = f.photoUrl;
      }
    }
    return map;
  }, [activeProfile, activeFriends, visibleStageAttendees]);

  const visibleStatusPosts = useMemo(
    () => filterVisibleMessages(statusPosts, blockedUids),
    [statusPosts, blockedUids]
  );

  const handleSelectChat = (target: ActiveChatTarget) => {
    setActiveChat(target);
    setDesktopSection('chat');
    setMobileView('chat');
  };

  const handleOpenStatus = () => {
    setDesktopSection('status');
    setMobileView('status');
  };

  const handleOpenProfile = () => {
    setDesktopSection('profile');
    setMobileView('profile');
  };

  const handleCreateStatusPost = async (input: {
    text: string;
    videoUrlInput: string;
  }): Promise<void> => {
    if (!activeProfile) {
      throw new Error('Profil belum siap.');
    }
    await createStatusPost(activeProfile, input);
  };

  const handleDeleteStatusPost = async (postId: string): Promise<void> => {
    await deleteStatusPost(postId);
  };

  const handleOpenDirectChatFromStatus = (friend: FriendContact) => {
    if (!activeProfile) return;
    handleSelectChat({
      chatId: getPrivateChatId(activeProfile.uid, friend.uid),
      title: friend.name,
      isGroup: false,
      friendUid: friend.uid,
    });
  };

  const showFriendNotice = (msg: string) => {
    setFriendNotice(msg);
    window.setTimeout(() => {
      setFriendNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const handleSendFriendRequest = async (
    pin: string
  ): Promise<SendFriendRequestResult> => {
    if (!firebaseUser || !activeProfile) {
      throw new Error('Silakan masuk terlebih dahulu.');
    }
    const res = await sendFriendRequestByPin(activeProfile, pin);
    if (res.outcome === 'accepted') {
      showFriendNotice(
        `Permintaan dari ${res.name} otomatis diterima. Kalian sekarang berteman!`
      );
    } else {
      showFriendNotice(
        `Permintaan pertemanan ke PIN ${res.pin} terkirim. Menunggu persetujuan.`
      );
    }
    return res;
  };

  const handleAcceptRequest = async (req: FriendRequest): Promise<void> => {
    if (!firebaseUser) return;
    await acceptFriendRequest(firebaseUser.uid, req.fromUid);
    showFriendNotice(`${req.fromName} sekarang ada di daftar kontak Anda.`);
  };

  const handleDeclineRequest = async (req: FriendRequest): Promise<void> => {
    await declineOrCancelFriendRequest(req.id);
    showFriendNotice(`Permintaan pertemanan dari ${req.fromName} ditolak.`);
  };

  const handleCancelRequest = async (req: FriendRequest): Promise<void> => {
    await declineOrCancelFriendRequest(req.id);
    showFriendNotice(`Permintaan ke PIN ${req.toPin} dibatalkan.`);
  };

  const handleSendMessage = async (
    payload: Omit<ChatMessage, 'id' | 'createdAt'>
  ): Promise<void> => {
    await sendChatMessage(activeChat.chatId, payload);
  };

  const handleTypingChange = (isTyping: boolean) => {
    if (activeChat.isGroup || !firebaseUser) return;
    void setTypingStatus(activeChat.chatId, firebaseUser.uid, isTyping).catch(
      () => undefined
    );
  };

  const isPeerTyping = useMemo(() => {
    if (activeChat.isGroup) return false;
    void typingTick;
    return isTypingStatusFresh(peerTypingRaw);
  }, [activeChat, peerTypingRaw, typingTick]);

  const handleMarkMessagesRead = async (
    messageIds: string[]
  ): Promise<void> => {
    if (activeChat.isGroup || messageIds.length === 0) return;
    await markPrivateMessagesAsRead(activeChat.chatId, messageIds);
  };

  const handleSendFile = async (
    file: File,
    onProgress: (percent: number) => void
  ): Promise<void> => {
    if (!activeProfile) {
      throw new Error('Profil belum siap.');
    }
    if (!firebaseUser) {
      throw new Error('Silakan masuk terlebih dahulu.');
    }
    await uploadChatFileAndSend(
      activeChat.chatId,
      firebaseUser.uid,
      activeProfile.name,
      file,
      onProgress
    );
  };

  const handleSaveStatus = async (
    status: string,
    name?: string
  ): Promise<void> => {
    if (!firebaseUser) return;
    await updateUserStatus(firebaseUser.uid, status, name);
  };

  const handleUpdatePhoto = async (photoUrl: string): Promise<void> => {
    if (!firebaseUser) return;
    await updateUserPhoto(firebaseUser.uid, photoUrl);
  };

  const handleLogout = async (): Promise<void> => {
    callControllerRef.current?.cleanup();
    callControllerRef.current = null;
    setActiveCall(null);
    setIncomingCalls([]);
    setRemoteCallStream(null);
    knownMessageIdsByChatRef.current.clear();
    notifiedCallIdsRef.current.clear();
    await signOutFirebase(firebaseUser?.uid);
  };

  const handleCallSessionUpdate = (updated: CallSession) => {
    if (
      updated.status === 'ended' ||
      updated.status === 'declined' ||
      updated.status === 'missed'
    ) {
      callControllerRef.current?.cleanup();
      callControllerRef.current = null;
      setActiveCall(null);
      setRemoteCallStream(null);
      setIsCallMuted(false);
      setCallDurationSec(0);
      if (updated.status === 'declined') {
        showCallNotice(`${updated.calleeName} menolak panggilan.`);
      } else if (updated.status === 'missed') {
        showCallNotice('Panggilan tidak terjawab.');
      } else {
        showCallNotice('Panggilan suara telah berakhir.');
      }
      return;
    }
    setActiveCall(updated);
  };

  const handleStartVoiceCall = async () => {
    if (!activeProfile || !firebaseUser || activeChat.isGroup || activeCall) {
      return;
    }

    setCallConnectionState('initializing');
    setIsCallMuted(false);
    setCallDurationSec(0);
    setRemoteCallStream(null);

    try {
      const { call, controller } = await startVoiceCall({
        callerProfile: activeProfile,
        callee: {
          uid: activeChat.friendUid,
          name: currentFriendInfo?.name || activeChat.title,
          photoUrl: currentFriendInfo?.photoUrl,
        },
        chatId: activeChat.chatId,
        onRemoteStream: (stream) => setRemoteCallStream(stream),
        onConnectionStateChange: (state) => setCallConnectionState(state),
        onCallUpdated: handleCallSessionUpdate,
      });
      callControllerRef.current = controller;
      setActiveCall(call);
    } catch (err) {
      showCallNotice(
        err instanceof Error
          ? err.message
          : 'Gagal memulai panggilan suara.'
      );
    }
  };

  const handleAcceptIncomingCall = async (call: CallSession) => {
    if (!firebaseUser || activeCall) return;

    setCallConnectionState('initializing');
    setIsCallMuted(false);
    setCallDurationSec(0);
    setRemoteCallStream(null);

    try {
      const { call: accepted, controller } = await answerVoiceCall({
        call,
        myUid: firebaseUser.uid,
        onRemoteStream: (stream) => setRemoteCallStream(stream),
        onConnectionStateChange: (state) => setCallConnectionState(state),
        onCallUpdated: handleCallSessionUpdate,
      });
      callControllerRef.current = controller;
      setActiveCall(accepted);
    } catch (err) {
      showCallNotice(
        err instanceof Error
          ? err.message
          : 'Gagal menerima panggilan suara.'
      );
    }
  };

  const handleDeclineIncomingCall = async (call: CallSession) => {
    try {
      await declineOrMissCall(call.id, 'declined');
    } catch {
      // Ignore transient decline error
    }
  };

  const handleToggleCallMute = () => {
    if (!callControllerRef.current) return;
    const muted = callControllerRef.current.toggleMute();
    setIsCallMuted(muted);
  };

  const handleEndActiveCall = async () => {
    const ctrl = callControllerRef.current;
    callControllerRef.current = null;
    const isCallerStillRinging =
      activeCall?.status === 'ringing' &&
      activeCall.callerUid === firebaseUser?.uid;
    setActiveCall(null);
    setRemoteCallStream(null);
    setIsCallMuted(false);
    setCallDurationSec(0);
    if (ctrl) {
      await ctrl.endCall(isCallerStillRinging ? 'missed' : 'ended');
    }
  };

  const handleBlockUser = async (
    targetUid: string,
    targetName: string
  ): Promise<void> => {
    if (!firebaseUser) return;
    await blockUser(firebaseUser.uid, targetUid, targetName);
  };

  const handleUnblockUser = async (targetUid: string): Promise<void> => {
    if (!firebaseUser) return;
    await unblockUser(firebaseUser.uid, targetUid);
  };

  const handleReportMessage = async (input: {
    reportedUid: string;
    messageId: string;
    reason: ReportReason;
    details: string;
  }): Promise<void> => {
    if (!firebaseUser) return;
    await reportChatMessage({
      reporterUid: firebaseUser.uid,
      reportedUid: input.reportedUid,
      chatId: activeChat.chatId,
      messageId: input.messageId,
      reason: input.reason,
      details: input.details,
    });
  };

  const handleDeleteAccount = async (): Promise<void> => {
    if (!firebaseUser) return;
    knownMessageIdsByChatRef.current.clear();
    await deleteMyAccount(firebaseUser, activeProfile?.pin);
  };

  const handleReauthenticateAndDelete = async (
    password?: string
  ): Promise<void> => {
    if (!firebaseUser) return;
    await reauthenticateUserForDeletion(firebaseUser, password);
    knownMessageIdsByChatRef.current.clear();
    await deleteMyAccount(firebaseUser, activeProfile?.pin);
  };

  const screenPhase = resolveAppScreenPhase({
    authReady,
    firebaseUser,
    hasActiveProfile: Boolean(activeProfile),
  });

  if (screenPhase === 'auth-loading') {
    return (
      <main className="min-h-[100dvh] bg-[#0F1016] text-[#F4F4F8] flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-sm w-full bg-[#171822] border border-white/10 rounded-2xl p-6 space-y-4 shadow-xl">
          <div className="mx-auto w-11 h-11 rounded-xl bg-[#6366F1]/15 border border-[#6366F1]/30 flex items-center justify-center">
            <Loader2
              className="w-6 h-6 animate-spin text-[#A5A8FF]"
              aria-hidden="true"
            />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-lg font-semibold text-white">
              Memuat Theater Fullday
            </h1>
            <p className="text-xs text-[#A2A5B8] leading-relaxed">
              Memeriksa sesi akun Firebase dan menghubungkan ke Panggung Utama...
            </p>
          </div>
        </div>
      </main>
    );
  }

  if (screenPhase === 'auth') {
    return (
      <>
        <AuthScreen
          authNotice={authError}
          onDismissAuthNotice={() => setAuthError(null)}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (screenPhase === 'profile-loading' || !activeProfile) {
    return (
      <main className="min-h-[100dvh] bg-[#0F1016] text-[#F4F4F8] flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-sm w-full bg-[#171822] border border-white/10 rounded-2xl p-6 space-y-4 shadow-xl">
          <div className="mx-auto w-11 h-11 rounded-xl bg-[#6366F1]/15 border border-[#6366F1]/30 flex items-center justify-center">
            <Loader2
              className="w-6 h-6 animate-spin text-[#A5A8FF]"
              aria-hidden="true"
            />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-lg font-semibold text-white">
              Menyiapkan Profil &amp; PIN
            </h1>
            <p className="text-xs text-[#A2A5B8] leading-relaxed">
              {profileTimedOut
                ? 'Sinkronisasi profil membutuhkan waktu lebih lama. Periksa koneksi Anda, muat ulang, atau keluar untuk masuk kembali.'
                : 'Mengambil data profil Anda dari Firestore untuk membuka ruang obrolan...'}
            </p>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-[#6366F1] hover:bg-[#5558E3] text-xs font-semibold text-white transition-colors"
            >
              Muat Ulang
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-[#222432] hover:bg-[#2C2F42] border border-white/10 text-xs font-medium text-[#C4C7D6] hover:text-white transition-colors"
            >
              Keluar
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="h-[100dvh] w-full bg-[#0F1016] text-[#F4F4F8] flex flex-col overflow-hidden">
      {/* Desktop 2-Pane Shell + Mobile Single-Pane Flow */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
        {/* Left Sidebar: Always visible on Desktop, visible on Mobile Home */}
        <div
          className={`lg:col-span-4 xl:col-span-3 min-h-0 flex flex-col ${
            mobileView === 'home' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="flex-1 min-h-0">
            <Sidebar
              myProfile={activeProfile}
              friends={activeFriends}
              statusCount={visibleStatusPosts.length}
              incomingRequests={incomingRequests}
              outgoingRequests={outgoingRequests}
              friendNotice={friendNotice}
              onDismissFriendNotice={() => setFriendNotice(null)}
              activeChat={activeChat}
              activeSection={desktopSection}
              onSelectChat={handleSelectChat}
              onOpenStatus={handleOpenStatus}
              onOpenProfile={handleOpenProfile}
              onOpenAddFriend={() => setAddFriendOpen(true)}
              onAcceptRequest={handleAcceptRequest}
              onDeclineRequest={handleDeclineRequest}
              onCancelRequest={handleCancelRequest}
            />
          </div>
        </div>

        {/* Right Main Stage / Chat / Status Feed / Profile Pane */}
        <main
          className={`lg:col-span-8 xl:col-span-9 min-h-0 flex flex-col ${
            mobileView === 'home' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {desktopSection === 'profile' || mobileView === 'profile' ? (
            <ProfileView
              profile={activeProfile}
              email={activeEmail}
              usesPasswordAuth={usesPasswordAuth}
              blockedUsers={blockedUsers}
              soundSettings={soundSettings}
              onChangeSoundSettings={handleUpdateSoundSettings}
              onPreviewSound={(id) => void playStageNotificationSound(id)}
              onBackMobile={() => {
                setDesktopSection('chat');
                setMobileView('home');
              }}
              onSaveStatus={handleSaveStatus}
              onUpdatePhoto={handleUpdatePhoto}
              onUnblockUser={handleUnblockUser}
              onDeleteAccount={handleDeleteAccount}
              onReauthenticateAndDelete={handleReauthenticateAndDelete}
              onLogout={handleLogout}
            />
          ) : desktopSection === 'status' || mobileView === 'status' ? (
            <StatusFeedView
              myProfile={activeProfile}
              friends={activeFriends}
              posts={visibleStatusPosts}
              avatarByUid={avatarByUid}
              onBackMobile={() => {
                setDesktopSection('chat');
                setMobileView('home');
              }}
              onCreatePost={handleCreateStatusPost}
              onDeletePost={handleDeleteStatusPost}
              onOpenDirectChat={handleOpenDirectChatFromStatus}
            />
          ) : (
            <ChatRoom
              chat={activeChat}
              myProfile={activeProfile}
              friendInfo={currentFriendInfo}
              messages={activeMessages}
              onBackMobile={() => setMobileView('home')}
              onSendMessage={handleSendMessage}
              onSendFile={handleSendFile}
              onMarkMessagesRead={handleMarkMessagesRead}
              isRoomVisible={shouldTriggerReadReceipts({
                isGroup: activeChat.isGroup,
                isTabVisible,
                desktopSection,
                mobileView,
                isDesktopViewport,
              })}
              peerTyping={isPeerTyping}
              onTypingChange={handleTypingChange}
              soundEnabled={soundSettings.enabled}
              soundLabel={activeSoundLabel}
              onToggleSound={handleToggleSound}
              blockedUids={blockedUids}
              onBlockUser={handleBlockUser}
              onUnblockUser={handleUnblockUser}
              onReportMessage={handleReportMessage}
              avatarByUid={avatarByUid}
              onStartVoiceCall={
                activeChat.isGroup ? undefined : () => void handleStartVoiceCall()
              }
              callBusy={Boolean(activeCall)}
              stageAttendees={visibleStageAttendees}
              friendUids={friendUids}
              onOpenDirectChatByUid={(uid) => {
                const targetFriend = activeFriends.find((f) => f.uid === uid);
                if (targetFriend) {
                  handleOpenDirectChatFromStatus(targetFriend);
                }
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (Only on Home, Status & Profile so Chat composer stays clean) */}
      {mobileView !== 'chat' && (
        <nav
          aria-label="Navigasi utama"
          className="lg:hidden min-h-[60px] pb-[env(safe-area-inset-bottom)] border-t border-white/10 bg-[#14151E]/95 backdrop-blur-md grid grid-cols-3 shrink-0"
        >
          <button
            type="button"
            onClick={() => {
              setDesktopSection('chat');
              setMobileView('home');
            }}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
              mobileView === 'home'
                ? 'text-[#A5A8FF]'
                : 'text-[#8D90A6] hover:text-white'
            }`}
          >
            <span className="relative inline-flex">
              <MessageSquare className="w-5 h-5" aria-hidden="true" />
              {incomingRequests.length > 0 && (
                <span
                  aria-label={`${incomingRequests.length} permintaan teman masuk`}
                  className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#F59E0B] text-[#0F1016] text-[10px] font-mono font-bold inline-flex items-center justify-center leading-none absolute -top-1.5 -right-2.5"
                >
                  {incomingRequests.length}
                </span>
              )}
            </span>
            <span>Obrolan</span>
          </button>

          <button
            type="button"
            onClick={handleOpenStatus}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
              mobileView === 'status'
                ? 'text-[#A5A8FF]'
                : 'text-[#8D90A6] hover:text-white'
            }`}
          >
            <Clapperboard className="w-5 h-5" aria-hidden="true" />
            <span>Status</span>
          </button>

          <button
            type="button"
            onClick={handleOpenProfile}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
              mobileView === 'profile'
                ? 'text-[#A5A8FF]'
                : 'text-[#8D90A6] hover:text-white'
            }`}
          >
            <UserIcon className="w-5 h-5" aria-hidden="true" />
            <span>Profil</span>
          </button>
        </nav>
      )}

      <AddFriendModal
        open={addFriendOpen}
        onClose={() => setAddFriendOpen(false)}
        onSendFriendRequest={handleSendFriendRequest}
      />

      <CallOverlay
        incomingCall={visibleIncomingCall}
        activeCall={activeCall}
        myUid={activeProfile.uid}
        connectionState={callConnectionState}
        isMuted={isCallMuted}
        durationSec={callDurationSec}
        remoteStream={remoteCallStream}
        callNotice={callNotice}
        onAcceptIncoming={(call) => void handleAcceptIncomingCall(call)}
        onDeclineIncoming={(call) => void handleDeclineIncomingCall(call)}
        onToggleMute={handleToggleCallMute}
        onEndCall={() => void handleEndActiveCall()}
        onDismissNotice={() => setCallNotice(null)}
      />

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TheaterFulldayApp />
    </ErrorBoundary>
  );
}
