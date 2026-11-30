import {
  EmailAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
} from 'firebase/storage';
import {
  auth,
  db,
  storage,
  OperationType,
  handleFirestoreError,
  verifyAuthInstance,
} from '../firebase';
import {
  formatFileSize,
  generatePin,
  getFriendRequestId,
  isValidPin,
  normalizePin,
  sanitizeStorageFileName,
  sortFriendRequestsNewestFirst,
  validateAvatarPhotoUrl,
  validateReportInput,
  validateSharedFileMeta,
  validateStatusText,
} from '../utils/chatLogic';
import {
  MAX_FIRESTORE_FALLBACK_BYTES,
  MAX_INLINE_FILE_BYTES,
  base64ToUint8Array,
  splitFileBytesIntoBase64Chunks,
  uint8ArrayToBase64,
} from '../utils/fileShare';
import { validateStatusPostInput } from '../utils/videoEmbed';
import type {
  BlockedUser,
  ChatMessage,
  FriendContact,
  FriendRequest,
  ReportReason,
  SendFriendRequestResult,
  StageAttendee,
  StatusPost,
  UserProfile,
  VideoKind,
  VideoPlatform,
} from '../types/chat';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

export function getInitialAuthSnapshot(): {
  ready: boolean;
  user: User | null | undefined;
  error: string | null;
} {
  const authInit = verifyAuthInstance();
  if (!authInit.ready) {
    return {
      ready: true,
      user: null,
      error:
        authInit.error ||
        'Layanan autentikasi Firebase belum siap. Silakan coba masuk kembali atau muat ulang halaman.',
    };
  }
  if (auth.currentUser) {
    return {
      ready: true,
      user: auth.currentUser,
      error: null,
    };
  }
  return {
    ready: false,
    user: undefined,
    error: null,
  };
}

export function subscribeToAuthSession(handlers: {
  onAuthChange: (user: User | null) => void;
  onAuthError: (message: string | null) => void;
}): Unsubscribe {
  const authInit = verifyAuthInstance();
  if (!authInit.ready) {
    handlers.onAuthError(
      authInit.error ||
        'Layanan autentikasi Firebase belum siap. Silakan coba masuk kembali atau muat ulang halaman.'
    );
    handlers.onAuthChange(null);
    return () => undefined;
  }

  let active = true;
  let settled = false;
  let unsub: Unsubscribe | undefined;

  const fallbackTimer = window.setTimeout(() => {
    if (!active || settled) return;
    handlers.onAuthError(
      'Pemeriksaan sesi Firebase memakan waktu lebih lama dari biasanya. Silakan masuk ulang.'
    );
    handlers.onAuthChange(auth.currentUser ?? null);
  }, 3000);

  try {
    unsub = onAuthStateChanged(
      auth,
      (user) => {
        if (!active) return;
        settled = true;
        window.clearTimeout(fallbackTimer);
        handlers.onAuthError(null);
        handlers.onAuthChange(user);
      },
      (err) => {
        if (!active) return;
        settled = true;
        window.clearTimeout(fallbackTimer);
        const detail =
          err instanceof Error && err.message
            ? err.message
            : 'Layanan autentikasi tidak merespons.';
        handlers.onAuthError(
          `Gagal memeriksa status login Firebase: ${detail}. Silakan coba masuk kembali.`
        );
        handlers.onAuthChange(null);
      }
    );
  } catch (err) {
    if (active) {
      settled = true;
      window.clearTimeout(fallbackTimer);
      const detail = err instanceof Error ? err.message : String(err);
      handlers.onAuthError(
        `Inisialisasi autentikasi Firebase mengalami kendala: ${detail}`
      );
      handlers.onAuthChange(null);
    }
  }

  return () => {
    active = false;
    window.clearTimeout(fallbackTimer);
    unsub?.();
  };
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  await ensureUserProfileAndPin(cred.user);
  return cred.user;
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  await ensureUserProfileAndPin(cred.user);
  return cred.user;
}

export async function registerWithEmail(
  name: string,
  email: string,
  password: string
): Promise<User> {
  const cred = await createUserWithEmailAndPassword(
    auth,
    email.trim(),
    password
  );
  const cleanName = name.trim().slice(0, 60);
  await updateProfile(cred.user, { displayName: cleanName });
  await ensureUserProfileAndPin(cred.user, cleanName);
  return cred.user;
}

export async function signOutFirebase(uid?: string): Promise<void> {
  if (uid) {
    try {
      await updateDoc(doc(db, 'users', uid), {
        online: false,
        lastSeen: serverTimestamp(),
      });
    } catch {
      // Ignore offline / permission edge cases during sign out
    }
    try {
      await updateDoc(doc(db, 'chats', 'panggung-utama', 'presence', uid), {
        online: false,
        lastActiveAt: serverTimestamp(),
      });
    } catch {
      // Ignore if user has no stage presence doc
    }
  }
  await signOut(auth);
}

export async function ensureUserProfileAndPin(
  user: User,
  overrideName?: string
): Promise<void> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const privatePath = `users/${user.uid}/private/info`;
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');

  let existingPin: string | undefined;
  let exists = false;
  let hasPhotoField = false;

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      exists = true;
      const data = snap.data();
      existingPin = data.pin as string | undefined;
      hasPhotoField = 'photoUrl' in data;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  const displayName = (
    overrideName ||
    user.displayName ||
    user.email?.split('@')[0] ||
    'Penonton'
  )
    .trim()
    .slice(0, 60);

  const googlePhotoCheck = user.photoURL
    ? validateAvatarPhotoUrl(user.photoURL)
    : null;
  const initialPhotoUrl =
    googlePhotoCheck?.valid && googlePhotoCheck.value
      ? googlePhotoCheck.value
      : undefined;

  if (!exists) {
    try {
      await setDoc(userRef, {
        uid: user.uid,
        name: displayName || 'Penonton',
        status: 'Baru bergabung di Theater Fullday',
        ...(initialPhotoUrl ? { photoUrl: initialPhotoUrl } : {}),
        online: true,
        lastSeen: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }
  } else if (!hasPhotoField && initialPhotoUrl) {
    try {
      await updateDoc(userRef, {
        photoUrl: initialPhotoUrl,
        lastSeen: serverTimestamp(),
      });
    } catch {
      // Non-fatal: keep existing profile usable if initial Google photo sync fails
    }
  }

  if (user.email) {
    try {
      await setDoc(
        privateRef,
        {
          uid: user.uid,
          email: user.email.trim().toLowerCase().slice(0, 200),
          updatedAt: serverTimestamp(),
        },
        { merge: false }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, privatePath);
    }
  }

  if (!existingPin || !isValidPin(existingPin)) {
    for (let attempt = 0; attempt < 6; attempt++) {
      const candidate = generatePin(8);
      const pinPath = `pins/${candidate}`;
      const pinRef = doc(db, 'pins', candidate);
      try {
        const pinSnap = await getDoc(pinRef);
        if (!pinSnap.exists()) {
          await setDoc(pinRef, {
            uid: user.uid,
            createdAt: serverTimestamp(),
          });
          await updateDoc(userRef, {
            pin: candidate,
            lastSeen: serverTimestamp(),
          });
          return;
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, pinPath);
      }
    }
  }
}

export async function updateOnlineState(
  uid: string,
  online: boolean
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      online,
      lastSeen: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserStatus(
  uid: string,
  status: string,
  name?: string
): Promise<void> {
  const path = `users/${uid}`;
  const cleanStatus = validateStatusText(status);
  try {
    if (name && name.trim()) {
      await updateDoc(doc(db, 'users', uid), {
        name: name.trim().slice(0, 60),
        status: cleanStatus,
        lastSeen: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', uid), {
        status: cleanStatus,
        lastSeen: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserPhoto(
  uid: string,
  photoUrl: string
): Promise<void> {
  const check = validateAvatarPhotoUrl(photoUrl);
  if (!check.valid) {
    throw new Error(check.error || 'Foto profil tidak valid.');
  }
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      photoUrl: check.value,
      lastSeen: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeToMyProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        uid: String(d.uid || uid),
        name: String(d.name || 'Penonton'),
        status: String(d.status || ''),
        pin: typeof d.pin === 'string' ? d.pin : undefined,
        photoUrl:
          typeof d.photoUrl === 'string' && d.photoUrl.trim()
            ? d.photoUrl
            : undefined,
        online: Boolean(d.online),
        lastSeen: toMillis(d.lastSeen),
        createdAt: toMillis(d.createdAt),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeToFriends(
  uid: string,
  onFriends: (friends: FriendContact[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const listPath = `users/${uid}/friends`;
  let profileUnsubs: Unsubscribe[] = [];
  let friendEdges: { uid: string; addedAt: number }[] = [];
  const profileCache: Record<string, UserProfile> = {};

  const emitMerged = () => {
    const merged: FriendContact[] = [];
    for (const edge of friendEdges) {
      const prof = profileCache[edge.uid];
      if (!prof) continue;
      merged.push({
        uid: edge.uid,
        name: prof.name,
        status: prof.status,
        pin: prof.pin,
        photoUrl: prof.photoUrl,
        online: prof.online,
        lastSeen: prof.lastSeen,
        addedAt: edge.addedAt,
      });
    }
    onFriends(merged);
  };

  const unsubEdges = onSnapshot(
    collection(db, 'users', uid, 'friends'),
    (snap) => {
      profileUnsubs.forEach((u) => u());
      profileUnsubs = [];

      friendEdges = snap.docs.map((d) => ({
        uid: d.id,
        addedAt: toMillis(d.data().addedAt),
      }));

      if (friendEdges.length === 0) {
        onFriends([]);
        return;
      }

      profileUnsubs = friendEdges.map((edge) => {
        const profilePath = `users/${edge.uid}`;
        return onSnapshot(
          doc(db, 'users', edge.uid),
          (pSnap) => {
            if (pSnap.exists()) {
              const d = pSnap.data();
              profileCache[edge.uid] = {
                uid: edge.uid,
                name: String(d.name || 'Teman'),
                status: String(d.status || ''),
                pin: typeof d.pin === 'string' ? d.pin : undefined,
                photoUrl:
                  typeof d.photoUrl === 'string' && d.photoUrl.trim()
                    ? d.photoUrl
                    : undefined,
                online: Boolean(d.online),
                lastSeen: toMillis(d.lastSeen),
                createdAt: toMillis(d.createdAt),
              };
              emitMerged();
            }
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.GET, profilePath);
            } catch (wrapped) {
              onError?.(wrapped as Error);
            }
          }
        );
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, listPath);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );

  return () => {
    unsubEdges();
    profileUnsubs.forEach((u) => u());
  };
}

function parseFriendRequestDoc(
  id: string,
  data: Record<string, unknown>
): FriendRequest {
  return {
    id,
    fromUid: String(data.fromUid || ''),
    toUid: String(data.toUid || ''),
    fromName: String(data.fromName || 'Pengguna'),
    fromStatus: String(data.fromStatus || ''),
    fromPhotoUrl:
      typeof data.fromPhotoUrl === 'string' && data.fromPhotoUrl.trim()
        ? data.fromPhotoUrl
        : undefined,
    toPin: String(data.toPin || ''),
    createdAt: toMillis(data.createdAt),
  };
}

export function subscribeToIncomingFriendRequests(
  uid: string,
  onRequests: (requests: FriendRequest[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'friendRequests';
  const q = query(
    collection(db, 'friendRequests'),
    where('toUid', '==', uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        parseFriendRequestDoc(d.id, d.data() as Record<string, unknown>)
      );
      onRequests(sortFriendRequestsNewestFirst(items));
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

export function subscribeToOutgoingFriendRequests(
  uid: string,
  onRequests: (requests: FriendRequest[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'friendRequests';
  const q = query(
    collection(db, 'friendRequests'),
    where('fromUid', '==', uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        parseFriendRequestDoc(d.id, d.data() as Record<string, unknown>)
      );
      onRequests(sortFriendRequestsNewestFirst(items));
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

export async function acceptFriendRequest(
  myUid: string,
  fromUid: string
): Promise<void> {
  const requestId = getFriendRequestId(fromUid, myUid);
  const batchPath = `friendRequests/${requestId}`;

  let alreadyHaveFriendEdge = false;
  try {
    const myFriendSnap = await getDoc(doc(db, 'users', myUid, 'friends', fromUid));
    alreadyHaveFriendEdge = myFriendSnap.exists();
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.GET,
      `users/${myUid}/friends/${fromUid}`
    );
  }

  try {
    const batch = writeBatch(db);
    if (!alreadyHaveFriendEdge) {
      batch.set(doc(db, 'users', myUid, 'friends', fromUid), {
        uid: fromUid,
        addedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'users', fromUid, 'friends', myUid), {
      uid: myUid,
      addedAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'friendRequests', requestId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, batchPath);
  }
}

export async function declineOrCancelFriendRequest(
  requestId: string
): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'friendRequests', requestId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function sendFriendRequestByPin(
  myProfile: UserProfile,
  rawPin: string
): Promise<SendFriendRequestResult> {
  const cleanPin = normalizePin(rawPin);
  if (!isValidPin(cleanPin)) {
    throw new Error('PIN harus terdiri dari 8 karakter huruf dan angka.');
  }

  const pinPath = `pins/${cleanPin}`;
  let targetUid = '';
  try {
    const pinSnap = await getDoc(doc(db, 'pins', cleanPin));
    if (!pinSnap.exists()) {
      throw new Error('PIN tidak ditemukan. Periksa kembali PIN teman Anda.');
    }
    targetUid = String(pinSnap.data().uid || '');
  } catch (err) {
    if (err instanceof Error && err.message.includes('PIN tidak ditemukan')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.GET, pinPath);
  }

  if (!targetUid) {
    throw new Error('PIN tidak terhubung ke pengguna yang valid.');
  }

  if (targetUid === myProfile.uid) {
    throw new Error('Anda tidak dapat menambahkan PIN milik sendiri.');
  }

  // Ensure they are not already in our friends list
  const myFriendPath = `users/${myProfile.uid}/friends/${targetUid}`;
  try {
    const existingEdge = await getDoc(
      doc(db, 'users', myProfile.uid, 'friends', targetUid)
    );
    if (existingEdge.exists()) {
      throw new Error('Pengguna dengan PIN ini sudah ada di daftar teman Anda.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('sudah ada di daftar teman')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.GET, myFriendPath);
  }

  // If the target user already sent us a pending request, accept it immediately
  const reverseReqId = getFriendRequestId(targetUid, myProfile.uid);
  try {
    const reverseSnap = await getDoc(doc(db, 'friendRequests', reverseReqId));
    if (reverseSnap.exists()) {
      const senderName = String(reverseSnap.data().fromName || 'Teman');
      await acceptFriendRequest(myProfile.uid, targetUid);
      return {
        outcome: 'accepted',
        uid: targetUid,
        name: senderName,
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `friendRequests/${reverseReqId}`);
  }

  // Prevent duplicate outgoing request
  const outgoingReqId = getFriendRequestId(myProfile.uid, targetUid);
  const outgoingPath = `friendRequests/${outgoingReqId}`;
  try {
    const existingReq = await getDoc(doc(db, 'friendRequests', outgoingReqId));
    if (existingReq.exists()) {
      throw new Error(
        'Permintaan pertemanan ke PIN ini sudah dikirim dan sedang menunggu persetujuan.'
      );
    }
  } catch (err) {
    if (
      err instanceof Error &&
      err.message.includes('sedang menunggu persetujuan')
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.GET, outgoingPath);
  }

  const photoCheck = myProfile.photoUrl
    ? validateAvatarPhotoUrl(myProfile.photoUrl)
    : null;
  const safePhotoUrl =
    photoCheck?.valid && photoCheck.value ? photoCheck.value : undefined;

  try {
    await setDoc(doc(db, 'friendRequests', outgoingReqId), {
      fromUid: myProfile.uid,
      toUid: targetUid,
      fromName: myProfile.name.trim().slice(0, 60) || 'Penonton',
      fromStatus: validateStatusText(myProfile.status),
      ...(safePhotoUrl ? { fromPhotoUrl: safePhotoUrl } : {}),
      toPin: cleanPin,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, outgoingPath);
  }

  return {
    outcome: 'sent',
    uid: targetUid,
    pin: cleanPin,
  };
}

export async function removeFriend(
  myUid: string,
  friendUid: string
): Promise<void> {
  const path = `users/${myUid}/friends/${friendUid}`;
  try {
    await deleteDoc(doc(db, 'users', myUid, 'friends', friendUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeToMessages(
  chatId: string,
  onMessages: (msgs: ChatMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `chats/${chatId}/messages`;
  const q = query(
    collection(db, 'chats', chatId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: ChatMessage[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          uid: String(data.uid || ''),
          senderName: String(data.senderName || 'Pengguna'),
          type: (data.type as ChatMessage['type']) || 'text',
          text: typeof data.text === 'string' ? data.text : undefined,
          image: typeof data.image === 'string' ? data.image : undefined,
          fileName:
            typeof data.fileName === 'string' ? data.fileName : undefined,
          fileMime:
            typeof data.fileMime === 'string' ? data.fileMime : undefined,
          fileSize:
            typeof data.fileSize === 'number' ? data.fileSize : undefined,
          fileUrl:
            typeof data.fileUrl === 'string' ? data.fileUrl : undefined,
          fileData:
            typeof data.fileData === 'string' ? data.fileData : undefined,
          fileId: typeof data.fileId === 'string' ? data.fileId : undefined,
          fileChunkCount:
            typeof data.fileChunkCount === 'number'
              ? data.fileChunkCount
              : undefined,
          audioData:
            typeof data.audioData === 'string' ? data.audioData : undefined,
          audioDurationSec:
            typeof data.audioDurationSec === 'number'
              ? data.audioDurationSec
              : undefined,
          read: data.read === true,
          createdAt: toMillis(data.createdAt),
        };
      });
      onMessages(items);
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

export async function sendChatMessage(
  chatId: string,
  payload: Omit<ChatMessage, 'id' | 'createdAt'>
): Promise<void> {
  const path = `chats/${chatId}/messages`;
  const docPayload: Record<string, unknown> = {
    uid: payload.uid,
    senderName: payload.senderName.trim().slice(0, 60) || 'Pengguna',
    type: payload.type,
    createdAt: serverTimestamp(),
  };

  if (chatId !== 'panggung-utama') {
    docPayload.read = false;
  }

  if (payload.type === 'text' && payload.text) {
    docPayload.text = payload.text.trim().slice(0, 2000);
  } else if (payload.type === 'image' && payload.image) {
    docPayload.image = payload.image;
  } else if (payload.type === 'audio' && payload.audioData) {
    docPayload.audioData = payload.audioData;
    if (typeof payload.audioDurationSec === 'number') {
      docPayload.audioDurationSec = Math.max(
        0,
        Math.min(120, Math.round(payload.audioDurationSec))
      );
    }
  } else if (
    payload.type === 'file' &&
    payload.fileName &&
    payload.fileMime &&
    typeof payload.fileSize === 'number'
  ) {
    docPayload.fileName = payload.fileName.slice(0, 160);
    docPayload.fileMime = payload.fileMime.slice(0, 120);
    docPayload.fileSize = payload.fileSize;
    if (payload.fileUrl) {
      docPayload.fileUrl = payload.fileUrl.slice(0, 2000);
    } else if (payload.fileData) {
      docPayload.fileData = payload.fileData;
    } else if (
      payload.fileId &&
      typeof payload.fileChunkCount === 'number'
    ) {
      docPayload.fileId = payload.fileId.slice(0, 128);
      docPayload.fileChunkCount = payload.fileChunkCount;
    }
  }

  try {
    await addDoc(collection(db, 'chats', chatId, 'messages'), docPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markPrivateMessagesAsRead(
  chatId: string,
  messageIds: string[]
): Promise<void> {
  if (chatId === 'panggung-utama' || messageIds.length === 0) return;
  const path = `chats/${chatId}/messages`;
  try {
    for (let i = 0; i < messageIds.length; i += 400) {
      const chunk = messageIds.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const messageId of chunk) {
        batch.update(doc(db, 'chats', chatId, 'messages', messageId), {
          read: true,
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeToPeerTyping(
  chatId: string,
  peerUid: string,
  onTyping: (status: { isTyping: boolean; updatedAt: number } | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (chatId === 'panggung-utama' || !peerUid) {
    onTyping(null);
    return () => undefined;
  }

  const path = `chats/${chatId}/typing/${peerUid}`;
  return onSnapshot(
    doc(db, 'chats', chatId, 'typing', peerUid),
    (snap) => {
      if (!snap.exists()) {
        onTyping(null);
        return;
      }
      const d = snap.data();
      onTyping({
        isTyping: d.isTyping === true,
        updatedAt: toMillis(d.updatedAt),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function setTypingStatus(
  chatId: string,
  uid: string,
  isTyping: boolean
): Promise<void> {
  if (chatId === 'panggung-utama' || !uid) return;
  const path = `chats/${chatId}/typing/${uid}`;
  try {
    await setDoc(
      doc(db, 'chats', chatId, 'typing', uid),
      {
        uid,
        isTyping,
        updatedAt: serverTimestamp(),
      },
      { merge: false }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function setStagePresence(
  profile: UserProfile,
  online: boolean
): Promise<void> {
  if (!profile.uid) return;
  const path = `chats/panggung-utama/presence/${profile.uid}`;
  const photoCheck = profile.photoUrl
    ? validateAvatarPhotoUrl(profile.photoUrl)
    : null;
  const safePhotoUrl =
    photoCheck?.valid && photoCheck.value ? photoCheck.value : undefined;

  try {
    await setDoc(
      doc(db, 'chats', 'panggung-utama', 'presence', profile.uid),
      {
        uid: profile.uid,
        name: profile.name.trim().slice(0, 60) || 'Penonton',
        status: validateStatusText(profile.status),
        ...(safePhotoUrl ? { photoUrl: safePhotoUrl } : {}),
        online,
        lastActiveAt: serverTimestamp(),
      },
      { merge: false }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeToStagePresence(
  onAttendees: (attendees: StageAttendee[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'chats/panggung-utama/presence';
  const q = query(
    collection(db, 'chats', 'panggung-utama', 'presence'),
    where('online', '==', true),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const attendees: StageAttendee[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          name: String(data.name || 'Penonton'),
          status: String(data.status || ''),
          photoUrl:
            typeof data.photoUrl === 'string' && data.photoUrl.trim()
              ? data.photoUrl
              : undefined,
          online: data.online === true,
          lastActiveAt: toMillis(data.lastActiveAt),
        };
      });
      onAttendees(attendees);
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

async function tryUploadToFirebaseStorage(
  chatId: string,
  file: File,
  safeName: string,
  fileMime: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  if (!storage) {
    throw new Error('Firebase Storage belum tersedia.');
  }

  // Cap retries so missing Storage buckets / CORS failures fall back rapidly instead of hanging 10 minutes
  storage.maxUploadRetryTime = 8000;
  storage.maxOperationRetryTime = 8000;

  const storagePath = `chats/${chatId}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);
  const uploadTask = uploadBytesResumable(storageRef, file, {
    contentType: fileMime,
  });

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let movedBytes = false;

    const stallTimer = window.setTimeout(() => {
      if (settled || movedBytes) return;
      settled = true;
      try {
        uploadTask.cancel();
      } catch {
        // Ignore cancel errors
      }
      reject(new Error('STORAGE_TIMEOUT'));
    }, 4500);

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.bytesTransferred > 0) {
          movedBytes = true;
          window.clearTimeout(stallTimer);
        }
        if (snapshot.totalBytes > 0) {
          const pct = Math.min(
            100,
            Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
          );
          onProgress?.(pct);
        }
      },
      (error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(stallTimer);
        reject(error);
      },
      () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(stallTimer);
        resolve();
      }
    );
  });

  return getDownloadURL(uploadTask.snapshot.ref);
}

export async function uploadChatFileAndSend(
  chatId: string,
  uid: string,
  senderName: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<void> {
  const check = validateSharedFileMeta({
    name: file.name,
    size: file.size,
    type: file.type,
  });
  if (!check.valid) {
    throw new Error(check.error || 'File tidak valid.');
  }

  const safeName = sanitizeStorageFileName(check.fileName);

  // 1. Try Firebase Storage first when available
  try {
    const fileUrl = await tryUploadToFirebaseStorage(
      chatId,
      file,
      safeName,
      check.fileMime,
      onProgress
    );
    await sendChatMessage(chatId, {
      uid,
      senderName,
      type: 'file',
      fileName: check.fileName,
      fileMime: check.fileMime,
      fileSize: file.size,
      fileUrl,
    });
    return;
  } catch {
    // Fall through cleanly to Firestore attachment transport
  }

  // 2. Fallback: Firestore direct / chunked transfer (works without Storage rules or CORS)
  if (file.size > MAX_FIRESTORE_FALLBACK_BYTES) {
    throw new Error(
      `Ukuran file (${formatFileSize(file.size)}) melebihi batas 5 MB saat mengunggah melalui Firestore (Firebase Storage belum aktif).`
    );
  }

  onProgress?.(10);
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (bytes.byteLength <= MAX_INLINE_FILE_BYTES) {
    onProgress?.(45);
    const fileData = uint8ArrayToBase64(bytes);
    onProgress?.(85);
    await sendChatMessage(chatId, {
      uid,
      senderName,
      type: 'file',
      fileName: check.fileName,
      fileMime: check.fileMime,
      fileSize: file.size,
      fileData,
    });
    onProgress?.(100);
    return;
  }

  const chunks = splitFileBytesIntoBase64Chunks(bytes);
  if (chunks.length === 0 || chunks.length > 16) {
    throw new Error('File melebihi kapasitas potongan Firestore.');
  }

  const cleanUidPrefix = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'u';
  const randSuffix = Math.random().toString(36).slice(2, 8);
  const fileId = `f_${cleanUidPrefix}_${Date.now()}_${randSuffix}`;

  for (let i = 0; i < chunks.length; i++) {
    const chunkId = `${fileId}_${i}`;
    const chunkPath = `chats/${chatId}/fileChunks/${chunkId}`;
    try {
      await setDoc(doc(db, 'chats', chatId, 'fileChunks', chunkId), {
        uid,
        fileId,
        chunkIndex: i,
        totalChunks: chunks.length,
        data: chunks[i],
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, chunkPath);
    }
    const pct = Math.min(
      95,
      15 + Math.round(((i + 1) / chunks.length) * 80)
    );
    onProgress?.(pct);
  }

  await sendChatMessage(chatId, {
    uid,
    senderName,
    type: 'file',
    fileName: check.fileName,
    fileMime: check.fileMime,
    fileSize: file.size,
    fileId,
    fileChunkCount: chunks.length,
  });
  onProgress?.(100);
}

export async function downloadFirestoreChatFile(
  chatId: string,
  msg: Pick<
    ChatMessage,
    'fileData' | 'fileId' | 'fileChunkCount' | 'fileMime'
  >
): Promise<Blob> {
  const mime = msg.fileMime || 'application/octet-stream';

  if (msg.fileData) {
    const bytes = base64ToUint8Array(msg.fileData);
    return new Blob([bytes.buffer as ArrayBuffer], { type: mime });
  }

  if (msg.fileId && typeof msg.fileChunkCount === 'number' && msg.fileChunkCount > 0) {
    const chunkSnaps = await Promise.all(
      Array.from({ length: msg.fileChunkCount }, (_, idx) => {
        const chunkId = `${msg.fileId}_${idx}`;
        return getDoc(doc(db, 'chats', chatId, 'fileChunks', chunkId)).catch(
          (err) =>
            handleFirestoreError(
              err,
              OperationType.GET,
              `chats/${chatId}/fileChunks/${chunkId}`
            )
        );
      })
    );

    const decodedParts = chunkSnaps.map((snap, idx) => {
      if (!snap.exists()) {
        throw new Error(`Bagian file #${idx + 1} tidak ditemukan.`);
      }
      const chunkData = snap.data().data;
      if (typeof chunkData !== 'string' || !chunkData) {
        throw new Error(`Data bagian file #${idx + 1} tidak valid.`);
      }
      return base64ToUint8Array(chunkData);
    });

    const totalLen = decodedParts.reduce((acc, part) => acc + part.byteLength, 0);
    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (const part of decodedParts) {
      merged.set(part, offset);
      offset += part.byteLength;
    }
    return new Blob([merged.buffer as ArrayBuffer], { type: mime });
  }

  throw new Error('Lampiran file tidak tersedia.');
}

export function subscribeToBlockedUsers(
  uid: string,
  onBlocked: (blocked: BlockedUser[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/blocked`;
  return onSnapshot(
    collection(db, 'users', uid, 'blocked'),
    (snap) => {
      const list: BlockedUser[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            uid: String(data.uid || d.id),
            blockedName: String(data.blockedName || 'Pengguna'),
            blockedAt: toMillis(data.blockedAt),
          };
        })
        .sort((a, b) => b.blockedAt - a.blockedAt);
      onBlocked(list);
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

export async function blockUser(
  myUid: string,
  targetUid: string,
  targetName: string
): Promise<void> {
  if (!myUid || !targetUid || myUid === targetUid) {
    throw new Error('Tidak dapat memblokir pengguna ini.');
  }
  const cleanName = targetName.trim().slice(0, 60) || 'Pengguna';
  const path = `users/${myUid}/blocked/${targetUid}`;
  try {
    await setDoc(doc(db, 'users', myUid, 'blocked', targetUid), {
      uid: targetUid,
      blockedName: cleanName,
      blockedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function unblockUser(
  myUid: string,
  targetUid: string
): Promise<void> {
  if (!myUid || !targetUid) return;
  const path = `users/${myUid}/blocked/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'users', myUid, 'blocked', targetUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function reportChatMessage(input: {
  reporterUid: string;
  reportedUid: string;
  chatId: string;
  messageId: string;
  reason: ReportReason;
  details: string;
}): Promise<void> {
  if (!input.reporterUid || !input.reportedUid) {
    throw new Error('Data pelapor atau terlapor tidak valid.');
  }
  if (input.reporterUid === input.reportedUid) {
    throw new Error('Anda tidak dapat melaporkan pesan milik sendiri.');
  }
  const check = validateReportInput(input.reason, input.details);
  if (!check.valid) {
    throw new Error(check.error || 'Laporan tidak valid.');
  }

  const path = 'reports';
  try {
    await addDoc(collection(db, 'reports'), {
      reporterUid: input.reporterUid,
      reportedUid: input.reportedUid,
      chatId: input.chatId,
      messageId: input.messageId,
      reason: check.reason,
      details: check.details,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function reauthenticateUserForDeletion(
  user: User,
  password?: string
): Promise<void> {
  const usesPassword = user.providerData.some(
    (p) => p.providerId === 'password'
  );
  if (usesPassword) {
    if (!user.email || !password) {
      throw new Error('Masukkan kata sandi Anda untuk verifikasi keamanan.');
    }
    const cred = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(user, cred);
    return;
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  await reauthenticateWithPopup(user, provider);
}

export async function deleteMyAccount(
  user: User,
  pin?: string
): Promise<void> {
  const lastSignInMs = user.metadata.lastSignInTime
    ? Date.parse(user.metadata.lastSignInTime)
    : 0;
  if (!lastSignInMs || Date.now() - lastSignInMs > 3 * 60 * 1000) {
    throw new Error('REQUIRES_RECENT_LOGIN');
  }

  const uid = user.uid;

  // Delete owned subcollections (friends & blocked)
  for (const subCol of ['friends', 'blocked'] as const) {
    const subPath = `users/${uid}/${subCol}`;
    try {
      const snap = await getDocs(collection(db, 'users', uid, subCol));
      for (let i = 0; i < snap.docs.length; i += 400) {
        const batch = writeBatch(db);
        snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, subPath);
    }
  }

  // Delete pending outgoing and incoming friend requests involving this user
  for (const field of ['fromUid', 'toUid'] as const) {
    try {
      const snap = await getDocs(
        query(collection(db, 'friendRequests'), where(field, '==', uid))
      );
      for (let i = 0; i < snap.docs.length; i += 400) {
        const batch = writeBatch(db);
        snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch {
      // Best-effort cleanup of pending requests
    }
  }

  // Delete owned status posts
  try {
    const statusSnap = await getDocs(
      query(collection(db, 'statusPosts'), where('uid', '==', uid))
    );
    for (let i = 0; i < statusSnap.docs.length; i += 400) {
      const batch = writeBatch(db);
      statusSnap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch {
    // Best-effort cleanup of owned status posts
  }

  // Delete stage presence doc if present
  try {
    await deleteDoc(doc(db, 'chats', 'panggung-utama', 'presence', uid));
  } catch {
    // Ignore if absent
  }

  // Delete private info doc if present
  try {
    await deleteDoc(doc(db, 'users', uid, 'private', 'info'));
  } catch {
    // Ignore if already absent
  }

  // Delete owned PIN mapping if present
  if (pin && isValidPin(pin)) {
    const cleanPin = normalizePin(pin);
    try {
      await deleteDoc(doc(db, 'pins', cleanPin));
    } catch {
      // Ignore if absent or already removed
    }
  }

  // Delete user profile document
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }

  // Delete Firebase Auth account
  try {
    await deleteUser(user);
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/requires-recent-login') {
      await ensureUserProfileAndPin(user).catch(() => undefined);
      throw new Error('REQUIRES_RECENT_LOGIN');
    }
    throw err;
  }
}

export function subscribeToStatusPosts(
  onPosts: (posts: StatusPost[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'statusPosts';
  const q = query(
    collection(db, 'statusPosts'),
    where('visibility', '==', 'public'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const posts: StatusPost[] = snap.docs
        .map((d) => {
          const data = d.data();
          const platform = data.videoPlatform;
          const validPlatform: VideoPlatform | undefined =
            platform === 'youtube' ||
            platform === 'tiktok' ||
            platform === 'instagram'
              ? platform
              : undefined;
          const kind = data.videoKind;
          const validKind: VideoKind | undefined =
            kind === 'video' ||
            kind === 'shorts' ||
            kind === 'reel' ||
            kind === 'post'
              ? kind
              : undefined;
          return {
            id: d.id,
            uid: String(data.uid || ''),
            authorName: String(data.authorName || 'Pengguna'),
            authorPhotoUrl:
              typeof data.authorPhotoUrl === 'string' &&
              data.authorPhotoUrl.trim()
                ? data.authorPhotoUrl
                : undefined,
            text: String(data.text || ''),
            videoUrl:
              typeof data.videoUrl === 'string' && data.videoUrl.trim()
                ? data.videoUrl
                : undefined,
            videoPlatform: validPlatform,
            videoId:
              typeof data.videoId === 'string' && data.videoId.trim()
                ? data.videoId
                : undefined,
            videoKind: validKind,
            createdAt: toMillis(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt - a.createdAt);
      onPosts(posts);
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

export async function createStatusPost(
  author: UserProfile,
  input: { text: string; videoUrlInput: string }
): Promise<void> {
  const check = validateStatusPostInput(input);
  if (!check.valid) {
    throw new Error(check.error || 'Status tidak valid.');
  }

  const photoCheck = author.photoUrl
    ? validateAvatarPhotoUrl(author.photoUrl)
    : null;
  const safePhotoUrl =
    photoCheck?.valid && photoCheck.value ? photoCheck.value : undefined;

  const payload: Record<string, unknown> = {
    uid: author.uid,
    authorName: author.name.trim().slice(0, 60) || 'Penonton',
    ...(safePhotoUrl ? { authorPhotoUrl: safePhotoUrl } : {}),
    text: check.text,
    visibility: 'public',
    createdAt: serverTimestamp(),
  };

  if (check.video) {
    payload.videoUrl = check.video.canonicalUrl;
    payload.videoPlatform = check.video.platform;
    payload.videoId = check.video.videoId;
    payload.videoKind = check.video.kind;
  }

  const path = 'statusPosts';
  try {
    await addDoc(collection(db, 'statusPosts'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteStatusPost(postId: string): Promise<void> {
  const path = `statusPosts/${postId}`;
  try {
    await deleteDoc(doc(db, 'statusPosts', postId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}


