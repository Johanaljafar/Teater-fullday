import { createRequire } from "node:module";
import { test, before, after, beforeEach } from "node:test";
import fs from "node:fs";

const require = createRequire(import.meta.url);
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "aliceStage01";
const BOB_UID = "bobStage02";
const CHARLIE_UID = "charlieStage03";
const ALICE_PIN = "AB3K7M9P";
const BOB_PIN = "CD4L8N2Q";
const DIRECT_CHAT_ID = [ALICE_UID, BOB_UID].sort().join("_");

const [emulatorHost, emulatorPortStr] = (
  process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085"
).split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

function pastDate(msAgo = 2000) {
  return new Date(Date.now() - msAgo);
}

function futureDate(msAhead = 60000) {
  return new Date(Date.now() + msAhead);
}

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

async function seedUser(uid, pin, name = "Pengguna") {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const ts = pastDate(10000);
    await db.collection("users").doc(uid).set({
      uid,
      name,
      status: "Siap menonton",
      pin,
      online: true,
      lastSeen: ts,
      createdAt: ts,
    });
    await db.collection("pins").doc(pin).set({
      uid,
      createdAt: ts,
    });
  });
}

test("Unauthenticated user is denied on all collections", async () => {
  const unauth = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauth.collection("users").doc(ALICE_UID).get());
  await assertFails(unauth.collection("pins").doc(ALICE_PIN).get());
  await assertFails(
    unauth.collection("chats").doc("panggung-utama").collection("messages").get()
  );
  await assertFails(
    unauth.collection("statusPosts").where("visibility", "==", "public").get()
  );
  await assertFails(unauth.collection("calls").where("calleeUid", "==", ALICE_UID).get());
});

test("User profile, private info, and PIN lifecycle match ChatRepository", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const created = pastDate(5000);

  // Create profile without pin/photoUrl first (matches ensureUserProfileAndPin)
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).set({
      uid: ALICE_UID,
      name: "Alice Stage",
      status: "Baru bergabung di Theater Fullday",
      online: true,
      lastSeen: created,
      createdAt: created,
    })
  );

  // Create private/info
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("private").doc("info").set({
      uid: ALICE_UID,
      email: "alice@example.com",
      updatedAt: created,
    })
  );

  // Claim PIN and update profile pin
  await assertSucceeds(
    aliceDb.collection("pins").doc(ALICE_PIN).set({
      uid: ALICE_UID,
      createdAt: pastDate(3000),
    })
  );
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).update({
      pin: ALICE_PIN,
      lastSeen: pastDate(2000),
    })
  );

  // Partial updates allowed: online, status, name+status, photoUrl
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).update({
      online: false,
      lastSeen: pastDate(1500),
    })
  );
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).update({
      name: "Alice Renamed",
      status: "Nonton pertunjukan",
      lastSeen: pastDate(1000),
    })
  );
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).update({
      photoUrl: "",
      lastSeen: pastDate(500),
    })
  );

  // Reject tampered future timestamp, @DocumentId leak, and cross-user read before friendship
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      online: true,
      lastSeen: futureDate(),
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      createdAt: pastDate(100),
      lastSeen: pastDate(100),
    })
  );
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("private").doc("info").get()
  );
  await assertFails(aliceDb.collection("users").get());
});

test("PIN friend request flow, batch accept, friend profile read, and removal", async () => {
  await seedUser(ALICE_UID, ALICE_PIN, "Alice");
  await seedUser(BOB_UID, BOB_PIN, "Bob");

  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const reqId = `${ALICE_UID}_${BOB_UID}`;

  // Alice looks up Bob's PIN and sends request
  await assertSucceeds(aliceDb.collection("pins").doc(BOB_PIN).get());
  await assertSucceeds(
    aliceDb.collection("friendRequests").doc(reqId).set({
      fromUid: ALICE_UID,
      toUid: BOB_UID,
      fromName: "Alice",
      fromStatus: "Siap menonton",
      toPin: BOB_PIN,
      createdAt: pastDate(2000),
    })
  );

  // Queries mirrored from ChatRepository
  await assertSucceeds(
    bobDb.collection("friendRequests").where("toUid", "==", BOB_UID).get()
  );
  await assertSucceeds(
    aliceDb.collection("friendRequests").where("fromUid", "==", ALICE_UID).get()
  );

  // Charlie cannot read Bob's incoming requests
  const charlieDb = testEnv.authenticatedContext(CHARLIE_UID).firestore();
  await assertFails(
    charlieDb.collection("friendRequests").where("toUid", "==", BOB_UID).get()
  );

  // Bob accepts via atomic batch (mirrors acceptFriendRequest)
  const batch = bobDb.batch();
  const ts = pastDate(1000);
  batch.set(
    bobDb.collection("users").doc(BOB_UID).collection("friends").doc(ALICE_UID),
    { uid: ALICE_UID, addedAt: ts }
  );
  batch.set(
    bobDb.collection("users").doc(ALICE_UID).collection("friends").doc(BOB_UID),
    { uid: BOB_UID, addedAt: ts }
  );
  batch.delete(bobDb.collection("friendRequests").doc(reqId));
  await assertSucceeds(batch.commit());

  // Now Alice and Bob can read each other's profiles and list own friends
  await assertSucceeds(aliceDb.collection("users").doc(BOB_UID).get());
  await assertSucceeds(bobDb.collection("users").doc(ALICE_UID).get());
  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).collection("friends").get());
  await assertFails(charlieDb.collection("users").doc(ALICE_UID).collection("friends").get());

  // Remove friend
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("friends").doc(BOB_UID).delete()
  );
});

test("Chat messages, private read receipts, typing status, and chunked files", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const charlieDb = testEnv.authenticatedContext(CHARLIE_UID).firestore();

  // Panggung Utama text + audio messages (query orderBy + limit)
  await assertSucceeds(
    aliceDb.collection("chats").doc("panggung-utama").collection("messages").doc("m1").set({
      uid: ALICE_UID,
      senderName: "Alice",
      type: "text",
      text: "Halo semua di Panggung Utama!",
      createdAt: pastDate(3000),
    })
  );
  await assertSucceeds(
    aliceDb.collection("chats").doc("panggung-utama").collection("messages").doc("m2").set({
      uid: ALICE_UID,
      senderName: "Alice",
      type: "audio",
      audioData: "data:audio/mp4;base64,AAAA",
      audioDurationSec: 4,
      createdAt: pastDate(2500),
    })
  );
  await assertSucceeds(
    bobDb
      .collection("chats")
      .doc("panggung-utama")
      .collection("messages")
      .orderBy("createdAt", "asc")
      .limit(150)
      .get()
  );

  // Private chat messages + read receipt update by recipient only
  await assertSucceeds(
    aliceDb.collection("chats").doc(DIRECT_CHAT_ID).collection("messages").doc("pm1").set({
      uid: ALICE_UID,
      senderName: "Alice",
      type: "text",
      text: "Pesan rahasia",
      read: false,
      createdAt: pastDate(2000),
    })
  );
  // Sender cannot self-mark read
  await assertFails(
    aliceDb.collection("chats").doc(DIRECT_CHAT_ID).collection("messages").doc("pm1").update({
      read: true,
    })
  );
  // Recipient Bob can mark read
  await assertSucceeds(
    bobDb.collection("chats").doc(DIRECT_CHAT_ID).collection("messages").doc("pm1").update({
      read: true,
    })
  );
  // Third party cannot access private chat
  await assertFails(
    charlieDb.collection("chats").doc(DIRECT_CHAT_ID).collection("messages").get()
  );

  // Typing status in private chat (allowed) vs Panggung Utama (denied)
  await assertSucceeds(
    aliceDb.collection("chats").doc(DIRECT_CHAT_ID).collection("typing").doc(ALICE_UID).set({
      uid: ALICE_UID,
      isTyping: true,
      updatedAt: pastDate(1000),
    })
  );
  await assertSucceeds(
    aliceDb.collection("chats").doc(DIRECT_CHAT_ID).collection("typing").doc(ALICE_UID).set({
      uid: ALICE_UID,
      isTyping: false,
      updatedAt: pastDate(500),
    })
  );
  await assertSucceeds(
    bobDb.collection("chats").doc(DIRECT_CHAT_ID).collection("typing").doc(ALICE_UID).get()
  );
  await assertFails(
    aliceDb.collection("chats").doc("panggung-utama").collection("typing").doc(ALICE_UID).set({
      uid: ALICE_UID,
      isTyping: true,
      updatedAt: pastDate(500),
    })
  );

  // Chunked file upload + metadata message + download
  const fileId = "file_abc_123";
  await assertSucceeds(
    aliceDb
      .collection("chats")
      .doc(DIRECT_CHAT_ID)
      .collection("fileChunks")
      .doc(`${fileId}_0`)
      .set({
        uid: ALICE_UID,
        fileId,
        chunkIndex: 0,
        totalChunks: 1,
        data: "SGVsbG8=",
        createdAt: pastDate(1500),
      })
  );
  await assertSucceeds(
    aliceDb.collection("chats").doc(DIRECT_CHAT_ID).collection("messages").doc("pm_file").set({
      uid: ALICE_UID,
      senderName: "Alice",
      type: "file",
      fileName: "naskah.pdf",
      fileMime: "application/pdf",
      fileSize: 5,
      fileId,
      fileChunkCount: 1,
      read: false,
      createdAt: pastDate(1400),
    })
  );
  await assertSucceeds(
    bobDb.collection("chats").doc(DIRECT_CHAT_ID).collection("fileChunks").doc(`${fileId}_0`).get()
  );
  await assertFails(
    bobDb.collection("chats").doc(DIRECT_CHAT_ID).collection("fileChunks").get()
  );
});

test("Stage presence, status posts, blocked users, and moderation reports", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();

  // Stage presence
  await assertSucceeds(
    aliceDb.collection("chats").doc("panggung-utama").collection("presence").doc(ALICE_UID).set({
      uid: ALICE_UID,
      name: "Alice",
      status: "Nonton",
      online: true,
      lastActiveAt: pastDate(1000),
    })
  );
  await assertSucceeds(
    bobDb
      .collection("chats")
      .doc("panggung-utama")
      .collection("presence")
      .where("online", "==", true)
      .limit(100)
      .get()
  );
  await assertFails(
    bobDb.collection("chats").doc("panggung-utama").collection("presence").get()
  );

  // Status post with YouTube link + query + owner-only delete
  await assertSucceeds(
    aliceDb.collection("statusPosts").doc("post_1").set({
      uid: ALICE_UID,
      authorName: "Alice",
      text: "Tonton cuplikan panggung ini!",
      visibility: "public",
      createdAt: pastDate(1000),
      videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      videoPlatform: "youtube",
      videoId: "dQw4w9WgXcQ",
      videoKind: "video",
    })
  );
  await assertSucceeds(
    bobDb.collection("statusPosts").where("visibility", "==", "public").limit(60).get()
  );
  await assertFails(bobDb.collection("statusPosts").get());
  await assertFails(bobDb.collection("statusPosts").doc("post_1").delete());
  await assertSucceeds(aliceDb.collection("statusPosts").doc("post_1").delete());

  // Blocked users
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("blocked").doc(BOB_UID).set({
      uid: BOB_UID,
      blockedName: "Bob",
      blockedAt: pastDate(1000),
    })
  );
  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).collection("blocked").get());
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("blocked").doc(BOB_UID).delete()
  );

  // Moderation report
  await assertSucceeds(
    aliceDb.collection("reports").doc("rep_1").set({
      reporterUid: ALICE_UID,
      reportedUid: BOB_UID,
      chatId: "panggung-utama",
      messageId: "m1",
      reason: "spam",
      details: "Promosi berulang",
      createdAt: pastDate(1000),
    })
  );
  await assertFails(aliceDb.collection("reports").doc("rep_1").get());
  await assertFails(
    aliceDb.collection("reports").doc("rep_self").set({
      reporterUid: ALICE_UID,
      reportedUid: ALICE_UID,
      chatId: "panggung-utama",
      messageId: "m1",
      reason: "spam",
      details: "",
      createdAt: pastDate(1000),
    })
  );
});

test("WebRTC voice call signaling lifecycle and participant isolation", async () => {
  await seedUser(ALICE_UID, ALICE_PIN, "Alice");
  await seedUser(BOB_UID, BOB_PIN, "Bob");

  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const charlieDb = testEnv.authenticatedContext(CHARLIE_UID).firestore();
  const callId = "call_alice_1001";

  // Alice creates call offer
  await assertSucceeds(
    aliceDb.collection("calls").doc(callId).set({
      callerUid: ALICE_UID,
      callerName: "Alice",
      calleeUid: BOB_UID,
      calleeName: "Bob",
      chatId: DIRECT_CHAT_ID,
      status: "ringing",
      offer: { type: "offer", sdp: "v=0\r\no=- 123 2 IN IP4 127.0.0.1\r\n" },
      createdAt: pastDate(2000),
      updatedAt: pastDate(2000),
    })
  );

  // Bob listens to incoming calls
  await assertSucceeds(
    bobDb.collection("calls").where("calleeUid", "==", BOB_UID).get()
  );
  await assertFails(charlieDb.collection("calls").where("calleeUid", "==", BOB_UID).get());

  // Caller ICE candidate write + callee query
  await assertSucceeds(
    aliceDb.collection("calls").doc(callId).collection("callerCandidates").doc("c1").set({
      uid: ALICE_UID,
      callerUid: ALICE_UID,
      calleeUid: BOB_UID,
      candidate: "candidate:1 1 UDP 2122252543 192.0.2.1 50000 typ host",
      sdpMid: "0",
      sdpMLineIndex: 0,
      createdAt: pastDate(1500),
    })
  );
  await assertSucceeds(
    bobDb
      .collection("calls")
      .doc(callId)
      .collection("callerCandidates")
      .where("calleeUid", "==", BOB_UID)
      .get()
  );

  // Bob answers call (ringing -> active + answer)
  await assertSucceeds(
    bobDb.collection("calls").doc(callId).update({
      answer: { type: "answer", sdp: "v=0\r\no=- 456 2 IN IP4 127.0.0.1\r\n" },
      status: "active",
      updatedAt: pastDate(1000),
    })
  );

  // Callee ICE candidate write + caller query
  await assertSucceeds(
    bobDb.collection("calls").doc(callId).collection("calleeCandidates").doc("a1").set({
      uid: BOB_UID,
      callerUid: ALICE_UID,
      calleeUid: BOB_UID,
      candidate: "candidate:2 1 UDP 2122252543 192.0.2.2 50001 typ host",
      sdpMid: "0",
      sdpMLineIndex: 0,
      createdAt: pastDate(900),
    })
  );
  await assertSucceeds(
    aliceDb
      .collection("calls")
      .doc(callId)
      .collection("calleeCandidates")
      .where("callerUid", "==", ALICE_UID)
      .get()
  );

  // End call
  await assertSucceeds(
    aliceDb.collection("calls").doc(callId).update({
      status: "ended",
      updatedAt: pastDate(500),
    })
  );
});
