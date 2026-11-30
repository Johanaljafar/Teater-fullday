import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  db,
  OperationType,
  handleFirestoreError,
} from '../firebase';
import { validateAvatarPhotoUrl } from '../utils/chatLogic';
import type {
  CallSdp,
  CallSession,
  CallStatus,
  UserProfile,
} from '../types/chat';

const RTC_CONFIGURATION: RTCConfiguration = {
  iceServers: [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
      ],
    },
  ],
};

export interface CallController {
  callId: string;
  toggleMute: () => boolean;
  endCall: (terminalStatus?: 'ended' | 'declined' | 'missed') => Promise<void>;
  cleanup: () => void;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function sanitizeOptionalPhoto(url?: string): string | undefined {
  if (!url) return undefined;
  const check = validateAvatarPhotoUrl(url);
  return check.valid && check.value ? check.value : undefined;
}

function parseCallSdp(raw: unknown): CallSdp | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const record = raw as Record<string, unknown>;
  const type = record.type;
  const sdp = record.sdp;
  if ((type === 'offer' || type === 'answer') && typeof sdp === 'string' && sdp) {
    return { type, sdp };
  }
  return undefined;
}

function parseCallSessionDoc(
  id: string,
  data: Record<string, unknown>
): CallSession | null {
  const offer = parseCallSdp(data.offer);
  if (!offer) return null;

  const statusRaw = String(data.status || 'ringing');
  const status: CallStatus =
    statusRaw === 'ringing' ||
    statusRaw === 'active' ||
    statusRaw === 'ended' ||
    statusRaw === 'declined' ||
    statusRaw === 'missed'
      ? statusRaw
      : 'ended';

  return {
    id,
    callerUid: String(data.callerUid || ''),
    callerName: String(data.callerName || 'Penonton'),
    callerPhotoUrl:
      typeof data.callerPhotoUrl === 'string' && data.callerPhotoUrl.trim()
        ? data.callerPhotoUrl
        : undefined,
    calleeUid: String(data.calleeUid || ''),
    calleeName: String(data.calleeName || 'Teman'),
    calleePhotoUrl:
      typeof data.calleePhotoUrl === 'string' && data.calleePhotoUrl.trim()
        ? data.calleePhotoUrl
        : undefined,
    chatId: String(data.chatId || ''),
    status,
    offer,
    answer: parseCallSdp(data.answer),
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

async function requestMicrophoneStream(): Promise<MediaStream> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    throw new Error(
      'Perangkat atau browser ini tidak mendukung panggilan suara (WebRTC/Mikrofon).'
    );
  }

  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
  } catch (err) {
    const name = (err as { name?: string })?.name || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      throw new Error(
        'Izin mikrofon ditolak. Aktifkan izin mikrofon di browser atau pengaturan HP untuk melakukan panggilan.'
      );
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      throw new Error('Mikrofon tidak ditemukan di perangkat Anda.');
    }
    throw new Error(
      err instanceof Error
        ? `Gagal mengakses mikrofon: ${err.message}`
        : 'Gagal mengakses mikrofon.'
    );
  }
}

export async function declineOrMissCall(
  callId: string,
  status: 'declined' | 'missed' = 'declined'
): Promise<void> {
  if (!callId) return;
  const path = `calls/${callId}`;
  try {
    await updateDoc(doc(db, 'calls', callId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeToIncomingCalls(
  myUid: string,
  onCalls: (calls: CallSession[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!myUid) {
    onCalls([]);
    return () => undefined;
  }

  const path = 'calls';
  const q = query(
    collection(db, 'calls'),
    where('calleeUid', '==', myUid)
  );

  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const freshRinging = snap.docs
        .map((d) => parseCallSessionDoc(d.id, d.data() as Record<string, unknown>))
        .filter((call): call is CallSession => {
          if (!call) return false;
          if (call.status !== 'ringing') return false;
          return now - call.createdAt < 65_000;
        })
        .sort((a, b) => b.createdAt - a.createdAt);

      onCalls(freshRinging);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function startVoiceCall(input: {
  callerProfile: UserProfile;
  callee: { uid: string; name: string; photoUrl?: string };
  chatId: string;
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange: (state: RTCPeerConnectionState) => void;
  onCallUpdated: (call: CallSession) => void;
}): Promise<{ call: CallSession; controller: CallController }> {
  if (typeof RTCPeerConnection === 'undefined') {
    throw new Error('Perangkat ini belum mendukung panggilan suara WebRTC.');
  }

  const localStream = await requestMicrophoneStream();
  const pc = new RTCPeerConnection(RTC_CONFIGURATION);

  localStream.getTracks().forEach((track) => {
    pc.addTrack(track, localStream);
  });

  const remoteStream = new MediaStream();
  pc.ontrack = (event) => {
    const incomingStream = event.streams?.[0];
    if (incomingStream) {
      incomingStream.getTracks().forEach((t) => {
        if (!remoteStream.getTracks().some((existing) => existing.id === t.id)) {
          remoteStream.addTrack(t);
        }
      });
    } else if (event.track) {
      if (!remoteStream.getTracks().some((existing) => existing.id === event.track.id)) {
        remoteStream.addTrack(event.track);
      }
    }
    input.onRemoteStream(remoteStream);
  };

  pc.onconnectionstatechange = () => {
    input.onConnectionStateChange(pc.connectionState);
  };

  const cleanUidPrefix =
    input.callerProfile.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'u';
  const randSuffix = Math.random().toString(36).slice(2, 8);
  const callId = `call_${cleanUidPrefix}_${Date.now()}_${randSuffix}`;
  const callPath = `calls/${callId}`;

  const bufferedLocalCandidates: RTCIceCandidateInit[] = [];
  let callDocCreated = false;
  let candidateSeq = 0;
  let cleanedUp = false;

  const writeLocalCandidate = async (candidateInit: RTCIceCandidateInit) => {
    if (cleanedUp || !candidateInit.candidate) return;
    const candidateId = `c_${Date.now()}_${candidateSeq++}`;
    try {
      await setDoc(doc(db, 'calls', callId, 'callerCandidates', candidateId), {
        uid: input.callerProfile.uid,
        callerUid: input.callerProfile.uid,
        calleeUid: input.callee.uid,
        candidate: candidateInit.candidate.slice(0, 2000),
        sdpMid: candidateInit.sdpMid ? candidateInit.sdpMid.slice(0, 64) : null,
        sdpMLineIndex:
          typeof candidateInit.sdpMLineIndex === 'number'
            ? candidateInit.sdpMLineIndex
            : null,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if call has already ended
    }
  };

  pc.onicecandidate = (event) => {
    if (!event.candidate || cleanedUp) return;
    const init = event.candidate.toJSON();
    if (!callDocCreated) {
      bufferedLocalCandidates.push(init);
      return;
    }
    void writeLocalCandidate(init);
  };

  let unsubCall: Unsubscribe | undefined;
  let unsubCalleeCandidates: Unsubscribe | undefined;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    unsubCall?.();
    unsubCalleeCandidates?.();
    try {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
    } catch {
      // Ignore close errors
    }
    localStream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Ignore track stop errors
      }
    });
  };

  try {
    const offerDesc = await pc.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: false,
    });
    await pc.setLocalDescription(offerDesc);

    const offerSdp = pc.localDescription?.sdp || offerDesc.sdp || '';
    if (!offerSdp || offerSdp.length > 20000) {
      throw new Error('Data sinyal panggilan tidak valid.');
    }

    const callerPhotoUrl = sanitizeOptionalPhoto(input.callerProfile.photoUrl);
    const calleePhotoUrl = sanitizeOptionalPhoto(input.callee.photoUrl);

    await setDoc(doc(db, 'calls', callId), {
      callerUid: input.callerProfile.uid,
      callerName: input.callerProfile.name.trim().slice(0, 60) || 'Penonton',
      ...(callerPhotoUrl ? { callerPhotoUrl } : {}),
      calleeUid: input.callee.uid,
      calleeName: input.callee.name.trim().slice(0, 60) || 'Teman',
      ...(calleePhotoUrl ? { calleePhotoUrl } : {}),
      chatId: input.chatId,
      status: 'ringing',
      offer: {
        type: 'offer',
        sdp: offerSdp,
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    callDocCreated = true;

    for (const c of bufferedLocalCandidates) {
      void writeLocalCandidate(c);
    }
    bufferedLocalCandidates.length = 0;
  } catch (err) {
    cleanup();
    if (err instanceof Error && !err.message.includes('Firebase')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, callPath);
  }

  let appliedAnswer = false;
  const pendingRemoteCandidates: RTCIceCandidateInit[] = [];
  const addedCandidateIds = new Set<string>();

  const flushRemoteCandidates = async () => {
    if (!pc.remoteDescription) return;
    while (pendingRemoteCandidates.length > 0) {
      const next = pendingRemoteCandidates.shift();
      if (!next) continue;
      try {
        await pc.addIceCandidate(new RTCIceCandidate(next));
      } catch {
        // Ignore stale candidate errors
      }
    }
  };

  unsubCall = onSnapshot(
    doc(db, 'calls', callId),
    (snap) => {
      if (!snap.exists() || cleanedUp) return;
      const parsed = parseCallSessionDoc(
        snap.id,
        snap.data() as Record<string, unknown>
      );
      if (!parsed) return;

      if (parsed.answer && !appliedAnswer && !pc.currentRemoteDescription) {
        appliedAnswer = true;
        void pc
          .setRemoteDescription(new RTCSessionDescription(parsed.answer))
          .then(() => flushRemoteCandidates())
          .catch(() => undefined);
      }

      input.onCallUpdated(parsed);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, callPath);
      } catch {
        // Ignore listener teardown noise
      }
    }
  );

  // Filter explicitly by callerUid to satisfy Firestore security rule list proof
  const calleeCandQuery = query(
    collection(db, 'calls', callId, 'calleeCandidates'),
    where('callerUid', '==', input.callerProfile.uid)
  );
  unsubCalleeCandidates = onSnapshot(calleeCandQuery, (snap) => {
    if (cleanedUp) return;
    snap.docChanges().forEach((change) => {
      if (change.type !== 'added') return;
      if (addedCandidateIds.has(change.doc.id)) return;
      addedCandidateIds.add(change.doc.id);
      const d = change.doc.data();
      if (typeof d.candidate !== 'string' || !d.candidate) return;
      const cand: RTCIceCandidateInit = {
        candidate: d.candidate,
        sdpMid: typeof d.sdpMid === 'string' ? d.sdpMid : null,
        sdpMLineIndex:
          typeof d.sdpMLineIndex === 'number' ? d.sdpMLineIndex : null,
      };
      if (pc.remoteDescription) {
        void pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => undefined);
      } else {
        pendingRemoteCandidates.push(cand);
      }
    });
  });

  const controller: CallController = {
    callId,
    toggleMute: () => {
      const tracks = localStream.getAudioTracks();
      const nextEnabled = tracks.some((t) => !t.enabled);
      tracks.forEach((t) => {
        t.enabled = nextEnabled;
      });
      return !nextEnabled;
    },
    endCall: async (terminalStatus = 'ended') => {
      try {
        await updateDoc(doc(db, 'calls', callId), {
          status: terminalStatus,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore if call already closed
      } finally {
        cleanup();
      }
    },
    cleanup,
  };

  const initialCall: CallSession = {
    id: callId,
    callerUid: input.callerProfile.uid,
    callerName: input.callerProfile.name.trim().slice(0, 60) || 'Penonton',
    callerPhotoUrl: sanitizeOptionalPhoto(input.callerProfile.photoUrl),
    calleeUid: input.callee.uid,
    calleeName: input.callee.name.trim().slice(0, 60) || 'Teman',
    calleePhotoUrl: sanitizeOptionalPhoto(input.callee.photoUrl),
    chatId: input.chatId,
    status: 'ringing',
    offer: {
      type: 'offer',
      sdp: pc.localDescription?.sdp || '',
    },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  return { call: initialCall, controller };
}

export async function answerVoiceCall(input: {
  call: CallSession;
  myUid: string;
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange: (state: RTCPeerConnectionState) => void;
  onCallUpdated: (call: CallSession) => void;
}): Promise<{ call: CallSession; controller: CallController }> {
  if (typeof RTCPeerConnection === 'undefined') {
    throw new Error('Perangkat ini belum mendukung panggilan suara WebRTC.');
  }

  const localStream = await requestMicrophoneStream();
  const pc = new RTCPeerConnection(RTC_CONFIGURATION);

  localStream.getTracks().forEach((track) => {
    pc.addTrack(track, localStream);
  });

  const remoteStream = new MediaStream();
  pc.ontrack = (event) => {
    const incomingStream = event.streams?.[0];
    if (incomingStream) {
      incomingStream.getTracks().forEach((t) => {
        if (!remoteStream.getTracks().some((existing) => existing.id === t.id)) {
          remoteStream.addTrack(t);
        }
      });
    } else if (event.track) {
      if (!remoteStream.getTracks().some((existing) => existing.id === event.track.id)) {
        remoteStream.addTrack(event.track);
      }
    }
    input.onRemoteStream(remoteStream);
  };

  pc.onconnectionstatechange = () => {
    input.onConnectionStateChange(pc.connectionState);
  };

  const callId = input.call.id;
  const callPath = `calls/${callId}`;
  let answerWritten = false;
  const bufferedLocalCandidates: RTCIceCandidateInit[] = [];
  let candidateSeq = 0;
  let cleanedUp = false;

  const writeLocalCandidate = async (candidateInit: RTCIceCandidateInit) => {
    if (cleanedUp || !candidateInit.candidate) return;
    const candidateId = `a_${Date.now()}_${candidateSeq++}`;
    try {
      await setDoc(doc(db, 'calls', callId, 'calleeCandidates', candidateId), {
        uid: input.myUid,
        callerUid: input.call.callerUid,
        calleeUid: input.call.calleeUid,
        candidate: candidateInit.candidate.slice(0, 2000),
        sdpMid: candidateInit.sdpMid ? candidateInit.sdpMid.slice(0, 64) : null,
        sdpMLineIndex:
          typeof candidateInit.sdpMLineIndex === 'number'
            ? candidateInit.sdpMLineIndex
            : null,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if call already ended
    }
  };

  pc.onicecandidate = (event) => {
    if (!event.candidate || cleanedUp) return;
    const init = event.candidate.toJSON();
    if (!answerWritten) {
      bufferedLocalCandidates.push(init);
      return;
    }
    void writeLocalCandidate(init);
  };

  let unsubCall: Unsubscribe | undefined;
  let unsubCallerCandidates: Unsubscribe | undefined;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    unsubCall?.();
    unsubCallerCandidates?.();
    try {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
    } catch {
      // Ignore close errors
    }
    localStream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Ignore stop errors
      }
    });
  };

  try {
    await pc.setRemoteDescription(new RTCSessionDescription(input.call.offer));
    const answerDesc = await pc.createAnswer();
    await pc.setLocalDescription(answerDesc);

    const answerSdp = pc.localDescription?.sdp || answerDesc.sdp || '';
    if (!answerSdp || answerSdp.length > 20000) {
      throw new Error('Data jawaban panggilan tidak valid.');
    }

    await updateDoc(doc(db, 'calls', callId), {
      answer: {
        type: 'answer',
        sdp: answerSdp,
      },
      status: 'active',
      updatedAt: serverTimestamp(),
    });
    answerWritten = true;

    for (const c of bufferedLocalCandidates) {
      void writeLocalCandidate(c);
    }
    bufferedLocalCandidates.length = 0;
  } catch (err) {
    cleanup();
    if (err instanceof Error && !err.message.includes('Firebase')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, callPath);
  }

  unsubCall = onSnapshot(doc(db, 'calls', callId), (snap) => {
    if (!snap.exists() || cleanedUp) return;
    const parsed = parseCallSessionDoc(
      snap.id,
      snap.data() as Record<string, unknown>
    );
    if (!parsed) return;
    input.onCallUpdated(parsed);
  });

  const addedCandidateIds = new Set<string>();
  const callerCandQuery = query(
    collection(db, 'calls', callId, 'callerCandidates'),
    where('calleeUid', '==', input.myUid)
  );
  unsubCallerCandidates = onSnapshot(callerCandQuery, (snap) => {
    if (cleanedUp) return;
    snap.docChanges().forEach((change) => {
      if (change.type !== 'added') return;
      if (addedCandidateIds.has(change.doc.id)) return;
      addedCandidateIds.add(change.doc.id);
      const d = change.doc.data();
      if (typeof d.candidate !== 'string' || !d.candidate) return;
      const cand: RTCIceCandidateInit = {
        candidate: d.candidate,
        sdpMid: typeof d.sdpMid === 'string' ? d.sdpMid : null,
        sdpMLineIndex:
          typeof d.sdpMLineIndex === 'number' ? d.sdpMLineIndex : null,
      };
      void pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => undefined);
    });
  });

  const controller: CallController = {
    callId,
    toggleMute: () => {
      const tracks = localStream.getAudioTracks();
      const nextEnabled = tracks.some((t) => !t.enabled);
      tracks.forEach((t) => {
        t.enabled = nextEnabled;
      });
      return !nextEnabled;
    },
    endCall: async (terminalStatus = 'ended') => {
      try {
        await updateDoc(doc(db, 'calls', callId), {
          status: terminalStatus,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore if call already ended
      } finally {
        cleanup();
      }
    },
    cleanup,
  };

  return {
    call: {
      ...input.call,
      status: 'active',
      answer: {
        type: 'answer',
        sdp: pc.localDescription?.sdp || '',
      },
      updatedAt: Date.now(),
    },
    controller,
  };
}
