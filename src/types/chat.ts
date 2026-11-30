export type MessageType = 'text' | 'image' | 'file' | 'audio';

export interface UserProfile {
  uid: string;
  name: string;
  status: string;
  pin?: string;
  photoUrl?: string;
  online: boolean;
  lastSeen: number;
  createdAt: number;
}

export interface FriendContact {
  uid: string;
  name: string;
  status: string;
  pin?: string;
  photoUrl?: string;
  online: boolean;
  lastSeen: number;
  addedAt: number;
}

export interface ChatMessage {
  id: string;
  uid: string;
  senderName: string;
  type: MessageType;
  text?: string;
  image?: string;
  fileName?: string;
  fileMime?: string;
  fileSize?: number;
  fileUrl?: string;
  fileData?: string;
  fileId?: string;
  fileChunkCount?: number;
  audioData?: string;
  audioDurationSec?: number;
  read?: boolean;
  createdAt: number;
}

export type CallStatus = 'ringing' | 'active' | 'ended' | 'declined' | 'missed';

export interface CallSdp {
  type: 'offer' | 'answer';
  sdp: string;
}

export interface CallSession {
  id: string;
  callerUid: string;
  callerName: string;
  callerPhotoUrl?: string;
  calleeUid: string;
  calleeName: string;
  calleePhotoUrl?: string;
  chatId: string;
  status: CallStatus;
  offer: CallSdp;
  answer?: CallSdp;
  createdAt: number;
  updatedAt: number;
}

export type ActiveChatTarget =
  | {
      chatId: 'panggung-utama';
      title: 'Panggung Utama';
      isGroup: true;
    }
  | {
      chatId: string;
      title: string;
      isGroup: false;
      friendUid: string;
    };

export type MobileView = 'home' | 'chat' | 'status' | 'profile';

export interface BlockedUser {
  uid: string;
  blockedName: string;
  blockedAt: number;
}

export type ReportReason = 'spam' | 'harassment' | 'inappropriate' | 'other';

export interface FriendRequest {
  id: string;
  fromUid: string;
  toUid: string;
  fromName: string;
  fromStatus: string;
  fromPhotoUrl?: string;
  toPin: string;
  createdAt: number;
}

export type SendFriendRequestResult =
  | {
      outcome: 'sent';
      uid: string;
      pin: string;
    }
  | {
      outcome: 'accepted';
      uid: string;
      name: string;
    };

export type VideoPlatform = 'youtube' | 'tiktok' | 'instagram';
export type VideoKind = 'video' | 'shorts' | 'reel' | 'post';

export interface StatusPost {
  id: string;
  uid: string;
  authorName: string;
  authorPhotoUrl?: string;
  text: string;
  videoUrl?: string;
  videoPlatform?: VideoPlatform;
  videoId?: string;
  videoKind?: VideoKind;
  createdAt: number;
}

export interface StageAttendee {
  uid: string;
  name: string;
  status: string;
  photoUrl?: string;
  online: boolean;
  lastActiveAt: number;
}



