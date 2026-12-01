package com.theaterfullday.app.data

import android.util.Base64
import com.google.firebase.Firebase
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.DocumentSnapshot.ServerTimestampBehavior
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.snapshots
import com.theaterfullday.app.model.BlockedUser
import com.theaterfullday.app.model.ChatMessage
import com.theaterfullday.app.model.ChatMessageDoc
import com.theaterfullday.app.model.FriendContact
import com.theaterfullday.app.model.FriendRequest
import com.theaterfullday.app.model.MessageType
import com.theaterfullday.app.model.ReportReason
import com.theaterfullday.app.model.SendFriendRequestResult
import com.theaterfullday.app.model.StageAttendee
import com.theaterfullday.app.model.StatusPost
import com.theaterfullday.app.model.TypingStatus
import com.theaterfullday.app.model.TypingStatusDoc
import com.theaterfullday.app.model.UserProfile
import com.theaterfullday.app.model.UserProfileDoc
import com.theaterfullday.app.model.VideoKind
import com.theaterfullday.app.model.VideoPlatform
import com.theaterfullday.app.util.ChatLogic
import com.theaterfullday.app.util.ImageCompressor
import com.theaterfullday.app.util.PickedAttachmentFile
import com.theaterfullday.app.util.VideoEmbed
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await
import java.io.ByteArrayOutputStream
import java.util.UUID

@OptIn(ExperimentalCoroutinesApi::class)
class ChatRepository(private val db: FirebaseFirestore) {
    private val auth = Firebase.auth

    private fun requireUserId(): String {
        val uid = auth.currentUser?.uid
        if (uid.isNullOrBlank()) {
            throw IllegalStateException("Pengguna harus masuk dengan Google sebelum mengakses Firestore.")
        }
        return uid
    }

    private fun timestampToMillis(ts: Timestamp?): Long =
        ts?.toDate()?.time ?: System.currentTimeMillis()

    private fun DocumentSnapshot.getMillis(field: String): Long =
        getTimestamp(field, ServerTimestampBehavior.ESTIMATE)?.toDate()?.time
            ?: (get(field) as? Number)?.toLong()
            ?: System.currentTimeMillis()

    suspend fun ensureUserProfileAndPin(user: FirebaseUser): Result<Unit> {
        val uid = user.uid
        if (uid.isBlank()) {
            return Result.failure(IllegalStateException("UID pengguna tidak valid."))
        }
        val userPath = "users/$uid"
        val userRef = db.collection("users").document(uid)
        val privatePath = "users/$uid/private/info"
        val privateRef = userRef.collection("private").document("info")

        return try {
            var existingPin: String? = null
            var exists = false
            var hasPhotoField = false

            try {
                val snap = userRef.get().await()
                if (snap.exists()) {
                    exists = true
                    existingPin = snap.getString("pin")
                    hasPhotoField = snap.contains("photoUrl")
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                handleFirestoreError(e, OperationType.GET, userPath)
                throw e
            }

            val displayName = (
                user.displayName?.takeIf { it.isNotBlank() }
                    ?: user.email?.substringBefore('@')?.takeIf { it.isNotBlank() }
                    ?: "Penonton"
                ).trim().take(60)

            val googlePhoto = user.photoUrl?.toString()?.let { raw ->
                ChatLogic.validateAvatarPhotoUrl(raw).getOrNull()?.takeIf { it.isNotEmpty() }
            }

            if (!exists) {
                val payload = buildMap<String, Any> {
                    put("uid", uid)
                    put("name", displayName.ifEmpty { "Penonton" })
                    put("status", "Baru bergabung di Theater Fullday")
                    if (googlePhoto != null) put("photoUrl", googlePhoto)
                    put("online", true)
                    put("lastSeen", FieldValue.serverTimestamp())
                    put("createdAt", FieldValue.serverTimestamp())
                }
                try {
                    userRef.set(payload).await()
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    handleFirestoreError(e, OperationType.CREATE, userPath)
                    throw e
                }
            } else if (!hasPhotoField && googlePhoto != null) {
                runCatching {
                    userRef.update(
                        mapOf(
                            "photoUrl" to googlePhoto,
                            "lastSeen" to FieldValue.serverTimestamp()
                        )
                    ).await()
                }
            }

            val email = user.email?.trim()?.lowercase()?.take(200)
            if (!email.isNullOrEmpty()) {
                try {
                    privateRef.set(
                        mapOf(
                            "uid" to uid,
                            "email" to email,
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    handleFirestoreError(e, OperationType.WRITE, privatePath)
                    throw e
                }
            }

            if (existingPin.isNullOrBlank() || !ChatLogic.isValidPin(existingPin)) {
                for (attempt in 0 until 6) {
                    val candidate = ChatLogic.generatePin(8)
                    val pinPath = "pins/$candidate"
                    val pinRef = db.collection("pins").document(candidate)
                    try {
                        val pinSnap = pinRef.get().await()
                        if (!pinSnap.exists()) {
                            pinRef.set(
                                mapOf(
                                    "uid" to uid,
                                    "createdAt" to FieldValue.serverTimestamp()
                                )
                            ).await()
                            userRef.update(
                                mapOf(
                                    "pin" to candidate,
                                    "lastSeen" to FieldValue.serverTimestamp()
                                )
                            ).await()
                            break
                        }
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        handleFirestoreError(e, OperationType.WRITE, pinPath)
                        throw e
                    }
                }
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    fun observeMyProfile(uid: String): Flow<UserProfile?> {
        if (uid.isBlank()) return flowOf(null)
        val path = "users/$uid"
        return db.collection("users").document(uid)
            .snapshots()
            .map { snap ->
                if (!snap.exists()) return@map null
                val doc = snap.toObject(UserProfileDoc::class.java, ServerTimestampBehavior.ESTIMATE)
                    ?: return@map null
                UserProfile(
                    uid = doc.uid.ifBlank { uid },
                    name = doc.name.ifBlank { "Penonton" },
                    status = doc.status,
                    pin = doc.pin?.takeIf { it.isNotBlank() },
                    photoUrl = doc.photoUrl?.takeIf { it.isNotBlank() },
                    online = doc.online,
                    lastSeenMs = timestampToMillis(doc.lastSeen),
                    createdAtMs = timestampToMillis(doc.createdAt)
                )
            }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                if (auth.currentUser?.uid == uid) {
                    handleFirestoreError(firestoreError ?: error, OperationType.GET, path)
                }
                throw error
            }
    }

    fun observeFriends(uid: String): Flow<List<FriendContact>> {
        if (uid.isBlank()) return flowOf(emptyList())
        val listPath = "users/$uid/friends"
        return db.collection("users").document(uid).collection("friends")
            .snapshots()
            .flatMapLatest { edgeSnap ->
                val edges = edgeSnap.documents.map { d ->
                    d.id to d.getMillis("addedAt")
                }
                if (edges.isEmpty()) {
                    flowOf(emptyList())
                } else {
                    val profileFlows = edges.map { (friendUid, addedAtMs) ->
                        db.collection("users").document(friendUid)
                            .snapshots()
                            .map { pSnap ->
                                if (!pSnap.exists()) return@map null
                                val pDoc = pSnap.toObject(
                                    UserProfileDoc::class.java,
                                    ServerTimestampBehavior.ESTIMATE
                                ) ?: return@map null
                                FriendContact(
                                    uid = friendUid,
                                    name = pDoc.name.ifBlank { "Teman" },
                                    status = pDoc.status,
                                    pin = pDoc.pin?.takeIf { it.isNotBlank() },
                                    photoUrl = pDoc.photoUrl?.takeIf { it.isNotBlank() },
                                    online = pDoc.online,
                                    lastSeenMs = timestampToMillis(pDoc.lastSeen),
                                    addedAtMs = addedAtMs
                                )
                            }
                            .catch { err ->
                                val fe = generateSequence(err) { it.cause }
                                    .filterIsInstance<FirebaseFirestoreException>()
                                    .firstOrNull()
                                if (fe == null && err is CancellationException) throw err
                                if (auth.currentUser?.uid == uid) {
                                    handleFirestoreError(fe ?: err, OperationType.GET, "users/$friendUid")
                                }
                                emit(null)
                            }
                    }
                    combine(profileFlows) { array -> array.filterNotNull() }
                }
            }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                if (auth.currentUser?.uid == uid) {
                    handleFirestoreError(firestoreError ?: error, OperationType.LIST, listPath)
                }
                throw error
            }
    }

    fun observeIncomingFriendRequests(uid: String): Flow<List<FriendRequest>> {
        if (uid.isBlank()) return flowOf(emptyList())
        val path = "friendRequests"
        return db.collection("friendRequests")
            .whereEqualTo("toUid", uid)
            .snapshots()
            .map { snap ->
                snap.documents.map { d -> parseFriendRequest(d) }
                    .sortedByDescending { it.createdAtMs }
            }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                if (auth.currentUser?.uid == uid) {
                    handleFirestoreError(firestoreError ?: error, OperationType.LIST, path)
                }
                throw error
            }
    }

    fun observeOutgoingFriendRequests(uid: String): Flow<List<FriendRequest>> {
        if (uid.isBlank()) return flowOf(emptyList())
        val path = "friendRequests"
        return db.collection("friendRequests")
            .whereEqualTo("fromUid", uid)
            .snapshots()
            .map { snap ->
                snap.documents.map { d -> parseFriendRequest(d) }
                    .sortedByDescending { it.createdAtMs }
            }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                if (auth.currentUser?.uid == uid) {
                    handleFirestoreError(firestoreError ?: error, OperationType.LIST, path)
                }
                throw error
            }
    }

    private fun parseFriendRequest(doc: DocumentSnapshot): FriendRequest = FriendRequest(
        id = doc.id,
        fromUid = doc.getString("fromUid").orEmpty(),
        toUid = doc.getString("toUid").orEmpty(),
        fromName = doc.getString("fromName")?.takeIf { it.isNotBlank() } ?: "Pengguna",
        fromStatus = doc.getString("fromStatus").orEmpty(),
        fromPhotoUrl = doc.getString("fromPhotoUrl")?.takeIf { it.isNotBlank() },
        toPin = doc.getString("toPin").orEmpty(),
        createdAtMs = doc.getMillis("createdAt")
    )

    suspend fun updateOnlineState(online: Boolean): Result<Unit> {
        var path = "users/unknown"
        return try {
            val uid = requireUserId()
            path = "users/$uid"
            db.collection("users").document(uid).update(
                mapOf(
                    "online" to online,
                    "lastSeen" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun updateUserStatus(status: String, name: String?): Result<Unit> {
        var path = "users/unknown"
        return try {
            val uid = requireUserId()
            path = "users/$uid"
            val cleanStatus = ChatLogic.validateStatusText(status)
            val cleanName = name?.trim()?.take(60)
            val updates = if (!cleanName.isNullOrEmpty()) {
                mapOf(
                    "name" to cleanName,
                    "status" to cleanStatus,
                    "lastSeen" to FieldValue.serverTimestamp()
                )
            } else {
                mapOf(
                    "status" to cleanStatus,
                    "lastSeen" to FieldValue.serverTimestamp()
                )
            }
            db.collection("users").document(uid).update(updates).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun updateUserPhoto(photoUrl: String): Result<Unit> {
        var path = "users/unknown"
        return try {
            val uid = requireUserId()
            path = "users/$uid"
            val safeUrl = ChatLogic.validateAvatarPhotoUrl(photoUrl).getOrThrow()
            db.collection("users").document(uid).update(
                mapOf(
                    "photoUrl" to safeUrl,
                    "lastSeen" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    suspend fun sendFriendRequestByPin(
        myProfile: UserProfile,
        rawPin: String
    ): Result<SendFriendRequestResult> {
        var path = "pins"
        return try {
            val myUid = requireUserId()
            val cleanPin = ChatLogic.normalizePin(rawPin)
            require(ChatLogic.isValidPin(cleanPin)) {
                "PIN harus terdiri dari 8 karakter huruf dan angka."
            }

            path = "pins/$cleanPin"
            val pinSnap = db.collection("pins").document(cleanPin).get().await()
            if (!pinSnap.exists()) {
                return Result.failure(
                    IllegalArgumentException("PIN tidak ditemukan. Periksa kembali PIN teman Anda.")
                )
            }
            val targetUid = pinSnap.getString("uid").orEmpty()
            if (targetUid.isBlank()) {
                return Result.failure(
                    IllegalStateException("PIN tidak terhubung ke pengguna yang valid.")
                )
            }
            if (targetUid == myUid) {
                return Result.failure(
                    IllegalArgumentException("Anda tidak dapat menambahkan PIN milik sendiri.")
                )
            }

            path = "users/$myUid/friends/$targetUid"
            val existingEdge = db.collection("users").document(myUid)
                .collection("friends").document(targetUid).get().await()
            if (existingEdge.exists()) {
                return Result.failure(
                    IllegalArgumentException("Pengguna dengan PIN ini sudah ada di daftar teman Anda.")
                )
            }

            val reverseReqId = ChatLogic.getFriendRequestId(targetUid, myUid)
            path = "friendRequests/$reverseReqId"
            val reverseSnap = db.collection("friendRequests").document(reverseReqId).get().await()
            if (reverseSnap.exists()) {
                val senderName = reverseSnap.getString("fromName")?.takeIf { it.isNotBlank() } ?: "Teman"
                acceptFriendRequest(targetUid).getOrThrow()
                return Result.success(SendFriendRequestResult.Accepted(targetUid, senderName))
            }

            val outgoingReqId = ChatLogic.getFriendRequestId(myUid, targetUid)
            path = "friendRequests/$outgoingReqId"
            val existingReq = db.collection("friendRequests").document(outgoingReqId).get().await()
            if (existingReq.exists()) {
                return Result.failure(
                    IllegalArgumentException(
                        "Permintaan pertemanan ke PIN ini sudah dikirim dan sedang menunggu persetujuan."
                    )
                )
            }

            val safePhoto = myProfile.photoUrl?.let {
                ChatLogic.validateAvatarPhotoUrl(it).getOrNull()?.takeIf { u -> u.isNotEmpty() }
            }
            val payload = buildMap<String, Any> {
                put("fromUid", myUid)
                put("toUid", targetUid)
                put("fromName", myProfile.name.trim().take(60).ifEmpty { "Penonton" })
                put("fromStatus", ChatLogic.validateStatusText(myProfile.status))
                if (safePhoto != null) put("fromPhotoUrl", safePhoto)
                put("toPin", cleanPin)
                put("createdAt", FieldValue.serverTimestamp())
            }
            db.collection("friendRequests").document(outgoingReqId).set(payload).await()
            Result.success(SendFriendRequestResult.Sent(targetUid, cleanPin))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    suspend fun acceptFriendRequest(fromUid: String): Result<Unit> {
        var path = "friendRequests"
        return try {
            val myUid = requireUserId()
            val requestId = ChatLogic.getFriendRequestId(fromUid, myUid)
            path = "friendRequests/$requestId"

            val myFriendSnap = db.collection("users").document(myUid)
                .collection("friends").document(fromUid).get().await()
            val batch = db.batch()
            if (!myFriendSnap.exists()) {
                batch.set(
                    db.collection("users").document(myUid).collection("friends").document(fromUid),
                    mapOf("uid" to fromUid, "addedAt" to FieldValue.serverTimestamp())
                )
            }
            batch.set(
                db.collection("users").document(fromUid).collection("friends").document(myUid),
                mapOf("uid" to myUid, "addedAt" to FieldValue.serverTimestamp())
            )
            batch.delete(db.collection("friendRequests").document(requestId))
            batch.commit().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    suspend fun declineOrCancelFriendRequest(requestId: String): Result<Unit> {
        val path = "friendRequests/$requestId"
        return try {
            requireUserId()
            db.collection("friendRequests").document(requestId).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    suspend fun removeFriend(friendUid: String): Result<Unit> {
        var path = "users/unknown/friends/$friendUid"
        return try {
            val myUid = requireUserId()
            path = "users/$myUid/friends/$friendUid"
            db.collection("users").document(myUid)
                .collection("friends").document(friendUid).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    fun observeMessages(chatId: String): Flow<List<ChatMessage>> = flow {
        val uid = requireUserId()
        val path = "chats/$chatId/messages"
        emitAll(
            db.collection("chats").document(chatId).collection("messages")
                .orderBy("createdAt", Query.Direction.ASCENDING)
                .limit(150)
                .snapshots()
                .map { snap ->
                    snap.documents.mapNotNull { doc ->
                        val dto = doc.toObject(ChatMessageDoc::class.java, ServerTimestampBehavior.ESTIMATE)
                            ?: return@mapNotNull null
                        ChatMessage(
                            id = dto.id.ifBlank { doc.id },
                            uid = dto.uid,
                            senderName = dto.senderName.ifBlank { "Pengguna" },
                            type = MessageType.fromWire(dto.type),
                            text = dto.text,
                            image = dto.image,
                            fileName = dto.fileName,
                            fileMime = dto.fileMime,
                            fileSize = dto.fileSize,
                            fileUrl = dto.fileUrl,
                            fileData = dto.fileData,
                            fileId = dto.fileId,
                            fileChunkCount = dto.fileChunkCount?.toInt(),
                            audioData = dto.audioData,
                            audioDurationSec = dto.audioDurationSec?.toInt(),
                            read = dto.read == true,
                            createdAtMs = timestampToMillis(dto.createdAt)
                        )
                    }
                }
                .catch { error ->
                    val fe = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (fe == null && error is CancellationException) throw error
                    if (auth.currentUser?.uid == uid) {
                        handleFirestoreError(fe ?: error, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    suspend fun sendTextMessage(chatId: String, senderName: String, text: String): Result<Unit> {
        val path = "chats/$chatId/messages"
        return try {
            val uid = requireUserId()
            val cleanText = ChatLogic.validateMessageText(text).getOrThrow()
            val payload = buildMap<String, Any> {
                put("uid", uid)
                put("senderName", senderName.trim().take(60).ifEmpty { "Pengguna" })
                put("type", MessageType.TEXT.wireValue)
                put("text", cleanText)
                if (chatId != ChatLogic.PANGGUNG_UTAMA_ID) put("read", false)
                put("createdAt", FieldValue.serverTimestamp())
            }
            db.collection("chats").document(chatId).collection("messages").add(payload).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    suspend fun sendImageMessage(chatId: String, senderName: String, imageDataUrl: String): Result<Unit> {
        val path = "chats/$chatId/messages"
        return try {
            val uid = requireUserId()
            require(imageDataUrl.isNotEmpty() && imageDataUrl.length <= 450_000) {
                "Ukuran gambar melebihi batas pesan."
            }
            val payload = buildMap<String, Any> {
                put("uid", uid)
                put("senderName", senderName.trim().take(60).ifEmpty { "Pengguna" })
                put("type", MessageType.IMAGE.wireValue)
                put("image", imageDataUrl)
                if (chatId != ChatLogic.PANGGUNG_UTAMA_ID) put("read", false)
                put("createdAt", FieldValue.serverTimestamp())
            }
            db.collection("chats").document(chatId).collection("messages").add(payload).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    suspend fun sendAudioMessage(
        chatId: String,
        senderName: String,
        audioDataUrl: String,
        durationSec: Int
    ): Result<Unit> {
        val path = "chats/$chatId/messages"
        return try {
            val uid = requireUserId()
            require(audioDataUrl.startsWith("data:audio/") && audioDataUrl.length <= 450_000) {
                "Format atau ukuran pesan suara tidak valid."
            }
            val payload = buildMap<String, Any> {
                put("uid", uid)
                put("senderName", senderName.trim().take(60).ifEmpty { "Pengguna" })
                put("type", MessageType.AUDIO.wireValue)
                put("audioData", audioDataUrl)
                put("audioDurationSec", durationSec.coerceIn(0, 120))
                if (chatId != ChatLogic.PANGGUNG_UTAMA_ID) put("read", false)
                put("createdAt", FieldValue.serverTimestamp())
            }
            db.collection("chats").document(chatId).collection("messages").add(payload).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    suspend fun uploadChatFileAndSend(
        chatId: String,
        senderName: String,
        file: PickedAttachmentFile,
        onProgress: (Int) -> Unit
    ): Result<Unit> {
        var path = "chats/$chatId/messages"
        return try {
            val uid = requireUserId()
            require(file.bytes.isNotEmpty() && file.bytes.size.toLong() <= ChatLogic.MAX_SHARED_FILE_BYTES) {
                "Ukuran file melebihi batas 5 MB."
            }
            onProgress(10)
            val cleanSender = senderName.trim().take(60).ifEmpty { "Pengguna" }
            if (file.bytes.size <= ChatLogic.MAX_INLINE_FILE_BYTES) {
                onProgress(45)
                val b64 = Base64.encodeToString(file.bytes, Base64.NO_WRAP)
                require(b64.length <= 800_000) { "Lampiran terlalu besar." }
                onProgress(85)
                val payload = buildMap<String, Any> {
                    put("uid", uid)
                    put("senderName", cleanSender)
                    put("type", MessageType.FILE.wireValue)
                    put("fileName", file.fileName)
                    put("fileMime", file.mimeType)
                    put("fileSize", file.bytes.size.toLong())
                    put("fileData", b64)
                    if (chatId != ChatLogic.PANGGUNG_UTAMA_ID) put("read", false)
                    put("createdAt", FieldValue.serverTimestamp())
                }
                db.collection("chats").document(chatId).collection("messages").add(payload).await()
                onProgress(100)
                return Result.success(Unit)
            }

            val chunks = ImageCompressor.splitBytesIntoBase64Chunks(file.bytes)
            require(chunks.isNotEmpty() && chunks.size <= ChatLogic.MAX_CHUNKS) {
                "File melebihi kapasitas potongan Firestore."
            }
            val cleanPrefix = uid.replace(Regex("[^a-zA-Z0-9_-]"), "").take(12).ifEmpty { "u" }
            val rand = UUID.randomUUID().toString().take(6).replace("-", "")
            val fileId = "f_${cleanPrefix}_${System.currentTimeMillis()}_$rand"

            for (i in chunks.indices) {
                val chunkId = "${fileId}_$i"
                path = "chats/$chatId/fileChunks/$chunkId"
                db.collection("chats").document(chatId).collection("fileChunks").document(chunkId)
                    .set(
                        mapOf(
                            "uid" to uid,
                            "fileId" to fileId,
                            "chunkIndex" to i,
                            "totalChunks" to chunks.size,
                            "data" to chunks[i],
                            "createdAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                onProgress((15 + ((i + 1) * 80) / chunks.size).coerceAtMost(95))
            }

            path = "chats/$chatId/messages"
            val payload = buildMap<String, Any> {
                put("uid", uid)
                put("senderName", cleanSender)
                put("type", MessageType.FILE.wireValue)
                put("fileName", file.fileName)
                put("fileMime", file.mimeType)
                put("fileSize", file.bytes.size.toLong())
                put("fileId", fileId)
                put("fileChunkCount", chunks.size)
                if (chatId != ChatLogic.PANGGUNG_UTAMA_ID) put("read", false)
                put("createdAt", FieldValue.serverTimestamp())
            }
            db.collection("chats").document(chatId).collection("messages").add(payload).await()
            onProgress(100)
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    suspend fun downloadChatFileBytes(chatId: String, msg: ChatMessage): Result<ByteArray> {
        var path = "chats/$chatId/fileChunks"
        return try {
            requireUserId()
            if (!msg.fileData.isNullOrEmpty()) {
                return Result.success(Base64.decode(msg.fileData, Base64.DEFAULT))
            }
            val fileId = msg.fileId
            val chunkCount = msg.fileChunkCount ?: 0
            if (fileId.isNullOrBlank() || chunkCount <= 0) {
                return Result.failure(IllegalStateException("Lampiran file tidak tersedia."))
            }

            val parts = coroutineScope {
                (0 until chunkCount).map { idx ->
                    async {
                        val chunkId = "${fileId}_$idx"
                        val chunkPath = "chats/$chatId/fileChunks/$chunkId"
                        path = chunkPath
                        val snap = db.collection("chats").document(chatId)
                            .collection("fileChunks").document(chunkId).get().await()
                        if (!snap.exists()) {
                            error("Bagian file #${idx + 1} tidak ditemukan.")
                        }
                        val b64 = snap.getString("data")
                            ?.takeIf { it.isNotEmpty() }
                            ?: error("Data bagian file #${idx + 1} tidak valid.")
                        Base64.decode(b64, Base64.DEFAULT)
                    }
                }.awaitAll()
            }
            val out = ByteArrayOutputStream()
            parts.forEach { out.write(it) }
            Result.success(out.toByteArray())
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.GET, path)
            Result.failure(e)
        }
    }

    suspend fun markPrivateMessagesAsRead(chatId: String, messageIds: List<String>): Result<Unit> {
        if (chatId == ChatLogic.PANGGUNG_UTAMA_ID || messageIds.isEmpty()) {
            return Result.success(Unit)
        }
        val path = "chats/$chatId/messages"
        return try {
            requireUserId()
            for (chunk in messageIds.chunked(400)) {
                val batch = db.batch()
                for (messageId in chunk) {
                    val ref = db.collection("chats").document(chatId)
                        .collection("messages").document(messageId)
                    batch.update(ref, mapOf("read" to true))
                }
                batch.commit().await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
        }
    }

    fun observePeerTyping(chatId: String, peerUid: String): Flow<TypingStatus?> {
        if (chatId == ChatLogic.PANGGUNG_UTAMA_ID || peerUid.isBlank()) return flowOf(null)
        val uid = auth.currentUser?.uid ?: return flowOf(null)
        val path = "chats/$chatId/typing/$peerUid"
        return db.collection("chats").document(chatId).collection("typing").document(peerUid)
            .snapshots()
            .map { snap ->
                if (!snap.exists()) return@map null
                val dto = snap.toObject(TypingStatusDoc::class.java, ServerTimestampBehavior.ESTIMATE)
                    ?: return@map null
                TypingStatus(
                    uid = dto.uid.ifBlank { peerUid },
                    isTyping = dto.isTyping,
                    updatedAtMs = timestampToMillis(dto.updatedAt)
                )
            }
            .catch { error ->
                val fe = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (fe == null && error is CancellationException) throw error
                if (auth.currentUser?.uid == uid) {
                    handleFirestoreError(fe ?: error, OperationType.GET, path)
                }
                emit(null)
            }
    }

    suspend fun setTypingStatus(chatId: String, isTyping: Boolean): Result<Unit> {
        if (chatId == ChatLogic.PANGGUNG_UTAMA_ID) return Result.success(Unit)
        var path = "chats/$chatId/typing"
        return try {
            val uid = requireUserId()
            path = "chats/$chatId/typing/$uid"
            db.collection("chats").document(chatId).collection("typing").document(uid)
                .set(
                    mapOf(
                        "uid" to uid,
                        "isTyping" to isTyping,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    suspend fun setStagePresence(profile: UserProfile, online: Boolean): Result<Unit> {
        if (profile.uid.isBlank()) return Result.success(Unit)
        val path = "chats/${ChatLogic.PANGGUNG_UTAMA_ID}/presence/${profile.uid}"
        return try {
            val uid = requireUserId()
            val safePhoto = profile.photoUrl?.let {
                ChatLogic.validateAvatarPhotoUrl(it).getOrNull()?.takeIf { u -> u.isNotEmpty() }
            }
            val payload = buildMap<String, Any> {
                put("uid", uid)
                put("name", profile.name.trim().take(60).ifEmpty { "Penonton" })
                put("status", ChatLogic.validateStatusText(profile.status))
                if (safePhoto != null) put("photoUrl", safePhoto)
                put("online", online)
                put("lastActiveAt", FieldValue.serverTimestamp())
            }
            db.collection("chats").document(ChatLogic.PANGGUNG_UTAMA_ID)
                .collection("presence").document(uid).set(payload).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    fun observeStagePresence(): Flow<List<StageAttendee>> = flow {
        val uid = requireUserId()
        val path = "chats/${ChatLogic.PANGGUNG_UTAMA_ID}/presence"
        emitAll(
            db.collection("chats").document(ChatLogic.PANGGUNG_UTAMA_ID)
                .collection("presence")
                .whereEqualTo("online", true)
                .limit(100)
                .snapshots()
                .map { snap ->
                    snap.documents.map { doc ->
                        StageAttendee(
                            uid = doc.getString("uid")?.takeIf { it.isNotBlank() } ?: doc.id,
                            name = doc.getString("name")?.takeIf { it.isNotBlank() } ?: "Penonton",
                            status = doc.getString("status").orEmpty(),
                            photoUrl = doc.getString("photoUrl")?.takeIf { it.isNotBlank() },
                            online = doc.getBoolean("online") == true,
                            lastActiveAtMs = doc.getMillis("lastActiveAt")
                        )
                    }
                }
                .catch { error ->
                    val fe = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (fe == null && error is CancellationException) throw error
                    if (auth.currentUser?.uid == uid) {
                        handleFirestoreError(fe ?: error, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    fun observeBlockedUsers(uid: String): Flow<List<BlockedUser>> {
        if (uid.isBlank()) return flowOf(emptyList())
        val path = "users/$uid/blocked"
        return db.collection("users").document(uid).collection("blocked")
            .snapshots()
            .map { snap ->
                snap.documents.map { doc ->
                    BlockedUser(
                        uid = doc.getString("uid")?.takeIf { it.isNotBlank() } ?: doc.id,
                        blockedName = doc.getString("blockedName")?.takeIf { it.isNotBlank() } ?: "Pengguna",
                        blockedAtMs = doc.getMillis("blockedAt")
                    )
                }.sortedByDescending { it.blockedAtMs }
            }
            .catch { error ->
                val fe = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (fe == null && error is CancellationException) throw error
                if (auth.currentUser?.uid == uid) {
                    handleFirestoreError(fe ?: error, OperationType.LIST, path)
                }
                throw error
            }
    }

    suspend fun blockUser(targetUid: String, targetName: String): Result<Unit> {
        var path = "users/unknown/blocked/$targetUid"
        return try {
            val myUid = requireUserId()
            require(targetUid.isNotBlank() && myUid != targetUid) {
                "Tidak dapat memblokir pengguna ini."
            }
            path = "users/$myUid/blocked/$targetUid"
            val cleanName = targetName.trim().take(60).ifEmpty { "Pengguna" }
            db.collection("users").document(myUid).collection("blocked").document(targetUid)
                .set(
                    mapOf(
                        "uid" to targetUid,
                        "blockedName" to cleanName,
                        "blockedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    suspend fun unblockUser(targetUid: String): Result<Unit> {
        var path = "users/unknown/blocked/$targetUid"
        return try {
            val myUid = requireUserId()
            if (targetUid.isBlank()) return Result.success(Unit)
            path = "users/$myUid/blocked/$targetUid"
            db.collection("users").document(myUid).collection("blocked").document(targetUid)
                .delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    suspend fun reportChatMessage(
        reportedUid: String,
        chatId: String,
        messageId: String,
        reason: ReportReason,
        details: String
    ): Result<Unit> {
        val path = "reports"
        return try {
            val myUid = requireUserId()
            require(reportedUid.isNotBlank() && myUid != reportedUid) {
                "Anda tidak dapat melaporkan pesan milik sendiri."
            }
            val cleanDetails = ChatLogic.validateReportInput(reason, details).getOrThrow()
            db.collection("reports").add(
                mapOf(
                    "reporterUid" to myUid,
                    "reportedUid" to reportedUid,
                    "chatId" to chatId,
                    "messageId" to messageId,
                    "reason" to reason.wireValue,
                    "details" to cleanDetails,
                    "createdAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    fun observeStatusPosts(): Flow<List<StatusPost>> = flow {
        val uid = requireUserId()
        val path = "statusPosts"
        emitAll(
            db.collection("statusPosts")
                .whereEqualTo("visibility", "public")
                .limit(60)
                .snapshots()
                .map { snap ->
                    snap.documents.map { doc ->
                        StatusPost(
                            id = doc.id,
                            uid = doc.getString("uid").orEmpty(),
                            authorName = doc.getString("authorName")?.takeIf { it.isNotBlank() } ?: "Pengguna",
                            authorPhotoUrl = doc.getString("authorPhotoUrl")?.takeIf { it.isNotBlank() },
                            text = doc.getString("text").orEmpty(),
                            videoUrl = doc.getString("videoUrl")?.takeIf { it.isNotBlank() },
                            videoPlatform = VideoPlatform.fromWire(doc.getString("videoPlatform")),
                            videoId = doc.getString("videoId")?.takeIf { it.isNotBlank() },
                            videoKind = VideoKind.fromWire(doc.getString("videoKind")),
                            createdAtMs = doc.getMillis("createdAt")
                        )
                    }.sortedByDescending { it.createdAtMs }
                }
                .catch { error ->
                    val fe = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (fe == null && error is CancellationException) throw error
                    if (auth.currentUser?.uid == uid) {
                        handleFirestoreError(fe ?: error, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    suspend fun createStatusPost(
        author: UserProfile,
        text: String,
        videoUrlInput: String
    ): Result<Unit> {
        val path = "statusPosts"
        return try {
            val uid = requireUserId()
            val validation = VideoEmbed.validateStatusPostInput(text, videoUrlInput)
            if (!validation.valid) {
                return Result.failure(
                    IllegalArgumentException(validation.error ?: "Status tidak valid.")
                )
            }
            val safePhoto = author.photoUrl?.let {
                ChatLogic.validateAvatarPhotoUrl(it).getOrNull()?.takeIf { u -> u.isNotEmpty() }
            }
            val payload = buildMap<String, Any> {
                put("uid", uid)
                put("authorName", author.name.trim().take(60).ifEmpty { "Penonton" })
                if (safePhoto != null) put("authorPhotoUrl", safePhoto)
                put("text", validation.text)
                put("visibility", "public")
                put("createdAt", FieldValue.serverTimestamp())
                validation.video?.let { v ->
                    put("videoUrl", v.canonicalUrl)
                    put("videoPlatform", v.platform.wireValue)
                    put("videoId", v.videoId)
                    put("videoKind", v.kind.wireValue)
                }
            }
            db.collection("statusPosts").add(payload).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, path)
            Result.failure(e)
        }
    }

    suspend fun deleteStatusPost(postId: String): Result<Unit> {
        val path = "statusPosts/$postId"
        return try {
            requireUserId()
            db.collection("statusPosts").document(postId).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }
}
