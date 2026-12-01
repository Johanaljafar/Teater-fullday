package com.theaterfullday.app.data

import android.content.Context
import android.media.AudioManager
import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentChange
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.DocumentSnapshot.ServerTimestampBehavior
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.snapshots
import com.theaterfullday.app.model.CallSdp
import com.theaterfullday.app.model.CallSession
import com.theaterfullday.app.model.CallStatus
import com.theaterfullday.app.model.UserProfile
import com.theaterfullday.app.util.ChatLogic
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.tasks.await
import org.webrtc.AudioSource
import org.webrtc.AudioTrack
import org.webrtc.DataChannel
import org.webrtc.DefaultVideoDecoderFactory
import org.webrtc.DefaultVideoEncoderFactory
import org.webrtc.EglBase
import org.webrtc.IceCandidate
import org.webrtc.MediaConstraints
import org.webrtc.MediaStream
import org.webrtc.PeerConnection
import org.webrtc.PeerConnectionFactory
import org.webrtc.RtpReceiver
import org.webrtc.SdpObserver
import org.webrtc.SessionDescription
import java.util.UUID
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

interface VoiceCallController {
    val callId: String
    fun toggleMute(): Boolean
    fun toggleSpeaker(): Boolean
    suspend fun endCall(terminalStatus: CallStatus = CallStatus.ENDED)
    fun cleanup()
}

class CallRepository(
    private val context: Context,
    private val db: FirebaseFirestore
) {
    private val auth = Firebase.auth
    private val appContext = context.applicationContext
    private val signalingScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    @Volatile
    private var factoryInitialized = false
    private var eglBase: EglBase? = null
    private var peerConnectionFactory: PeerConnectionFactory? = null

    private fun requireUserId(): String {
        val uid = auth.currentUser?.uid
        if (uid.isNullOrBlank()) {
            throw IllegalStateException("Pengguna harus masuk dengan Google untuk panggilan suara.")
        }
        return uid
    }

    @Synchronized
    private fun ensurePeerConnectionFactory(): PeerConnectionFactory {
        if (!factoryInitialized) {
            PeerConnectionFactory.initialize(
                PeerConnectionFactory.InitializationOptions.builder(appContext)
                    .setEnableInternalTracer(false)
                    .createInitializationOptions()
            )
            factoryInitialized = true
        }
        peerConnectionFactory?.let { return it }

        val egl = runCatching { EglBase.create() }.getOrNull()?.also { eglBase = it }
        val builder = PeerConnectionFactory.builder()
        if (egl != null) {
            builder
                .setVideoEncoderFactory(DefaultVideoEncoderFactory(egl.eglBaseContext, true, true))
                .setVideoDecoderFactory(DefaultVideoDecoderFactory(egl.eglBaseContext))
        }
        val factory = builder.createPeerConnectionFactory()
        peerConnectionFactory = factory
        return factory
    }

    private fun DocumentSnapshot.getMillis(field: String): Long =
        getTimestamp(field, ServerTimestampBehavior.ESTIMATE)?.toDate()?.time
            ?: (get(field) as? Number)?.toLong()
            ?: System.currentTimeMillis()

    private fun parseCallSession(doc: DocumentSnapshot): CallSession? {
        if (!doc.exists()) return null
        val offerMap = doc.get("offer") as? Map<*, *> ?: return null
        val offerType = offerMap["type"] as? String ?: return null
        val offerSdp = offerMap["sdp"] as? String ?: return null
        if (offerSdp.isBlank()) return null

        val answerMap = doc.get("answer") as? Map<*, *>
        val answer = if (answerMap != null) {
            val aType = answerMap["type"] as? String
            val aSdp = answerMap["sdp"] as? String
            if (!aType.isNullOrBlank() && !aSdp.isNullOrBlank()) CallSdp(aType, aSdp) else null
        } else null

        return CallSession(
            id = doc.id,
            callerUid = doc.getString("callerUid").orEmpty(),
            callerName = doc.getString("callerName")?.takeIf { it.isNotBlank() } ?: "Penonton",
            callerPhotoUrl = doc.getString("callerPhotoUrl")?.takeIf { it.isNotBlank() },
            calleeUid = doc.getString("calleeUid").orEmpty(),
            calleeName = doc.getString("calleeName")?.takeIf { it.isNotBlank() } ?: "Teman",
            calleePhotoUrl = doc.getString("calleePhotoUrl")?.takeIf { it.isNotBlank() },
            chatId = doc.getString("chatId").orEmpty(),
            status = CallStatus.fromWire(doc.getString("status")),
            offer = CallSdp(offerType, offerSdp),
            answer = answer,
            createdAtMs = doc.getMillis("createdAt"),
            updatedAtMs = doc.getMillis("updatedAt")
        )
    }

    fun observeIncomingCalls(): Flow<List<CallSession>> = flow {
        val uid = requireUserId()
        val path = "calls"
        emitAll(
            db.collection("calls")
                .whereEqualTo("calleeUid", uid)
                .snapshots()
                .map { snap ->
                    val now = System.currentTimeMillis()
                    snap.documents.mapNotNull { parseCallSession(it) }
                        .filter { call ->
                            call.status == CallStatus.RINGING && (now - call.createdAtMs) < 65_000L
                        }
                        .sortedByDescending { it.createdAtMs }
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

    suspend fun declineOrMissCall(
        callId: String,
        status: CallStatus = CallStatus.DECLINED
    ): Result<Unit> {
        if (callId.isBlank()) return Result.success(Unit)
        val path = "calls/$callId"
        return try {
            requireUserId()
            db.collection("calls").document(callId).update(
                mapOf(
                    "status" to status.wireValue,
                    "updatedAt" to FieldValue.serverTimestamp()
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

    suspend fun startVoiceCall(
        callerProfile: UserProfile,
        calleeUid: String,
        calleeName: String,
        calleePhotoUrl: String?,
        chatId: String,
        onConnectionStateChange: (PeerConnection.PeerConnectionState) -> Unit,
        onCallUpdated: (CallSession) -> Unit
    ): Result<Pair<CallSession, VoiceCallController>> {
        var callPath = "calls"
        return try {
            val uid = requireUserId()
            val factory = ensurePeerConnectionFactory()
            val audioManager = appContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            configureCallAudioMode(audioManager, speaker = false)

            val cleanPrefix = uid.replace(Regex("[^a-zA-Z0-9_-]"), "").take(12).ifEmpty { "u" }
            val randSuffix = UUID.randomUUID().toString().take(6).replace("-", "")
            val callId = "call_${cleanPrefix}_${System.currentTimeMillis()}_$randSuffix"
            callPath = "calls/$callId"

            var cleanedUp = false
            var callDocCreated = false
            var candidateSeq = 0
            val bufferedCandidates = mutableListOf<IceCandidate>()
            var appliedAnswer = false
            val pendingRemoteCandidates = mutableListOf<IceCandidate>()
            val addedRemoteIds = mutableSetOf<String>()

            var callReg: ListenerRegistration? = null
            var calleeCandReg: ListenerRegistration? = null
            var peerConnection: PeerConnection? = null

            val audioConstraints = MediaConstraints().apply {
                mandatory.add(MediaConstraints.KeyValuePair("googEchoCancellation", "true"))
                mandatory.add(MediaConstraints.KeyValuePair("googNoiseSuppression", "true"))
                mandatory.add(MediaConstraints.KeyValuePair("googAutoGainControl", "true"))
            }
            val audioSource: AudioSource = factory.createAudioSource(audioConstraints)
            val localAudioTrack: AudioTrack = factory.createAudioTrack("audio_local_$callId", audioSource)
            localAudioTrack.setEnabled(true)

            fun writeLocalCandidate(cand: IceCandidate) {
                if (cleanedUp || cand.sdp.isBlank()) return
                val candId = "c_${System.currentTimeMillis()}_${candidateSeq++}"
                signalingScope.launch {
                    runCatching {
                        db.collection("calls").document(callId)
                            .collection("callerCandidates").document(candId)
                            .set(
                                buildMap<String, Any> {
                                    put("uid", uid)
                                    put("callerUid", uid)
                                    put("calleeUid", calleeUid)
                                    put("candidate", cand.sdp.take(2000))
                                    cand.sdpMid?.take(64)?.let { put("sdpMid", it) }
                                    put("sdpMLineIndex", cand.sdpMLineIndex.coerceIn(0, 32))
                                    put("createdAt", FieldValue.serverTimestamp())
                                }
                            ).await()
                    }
                }
            }

            val rtcConfig = PeerConnection.RTCConfiguration(
                listOf(
                    PeerConnection.IceServer.builder("stun:stun.l.google.com:19302").createIceServer(),
                    PeerConnection.IceServer.builder("stun:stun1.l.google.com:19302").createIceServer()
                )
            )

            val observer = object : PeerConnection.Observer {
                override fun onSignalingChange(newState: PeerConnection.SignalingState?) {}
                override fun onIceConnectionChange(newState: PeerConnection.IceConnectionState?) {}
                override fun onIceConnectionReceivingChange(receiving: Boolean) {}
                override fun onIceGatheringChange(newState: PeerConnection.IceGatheringState?) {}
                override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>?) {}
                override fun onAddStream(stream: MediaStream?) {}
                override fun onRemoveStream(stream: MediaStream?) {}
                override fun onDataChannel(dataChannel: DataChannel?) {}
                override fun onRenegotiationNeeded() {}
                override fun onAddTrack(receiver: RtpReceiver?, mediaStreams: Array<out MediaStream>?) {}

                override fun onConnectionChange(newState: PeerConnection.PeerConnectionState?) {
                    if (newState != null) onConnectionStateChange(newState)
                }

                override fun onIceCandidate(candidate: IceCandidate?) {
                    if (candidate == null || cleanedUp) return
                    if (!callDocCreated) {
                        synchronized(bufferedCandidates) { bufferedCandidates.add(candidate) }
                    } else {
                        writeLocalCandidate(candidate)
                    }
                }
            }

            peerConnection = factory.createPeerConnection(rtcConfig, observer)
                ?: error("Gagal menginisialisasi koneksi WebRTC.")
            peerConnection.addTrack(localAudioTrack, listOf("stream_$callId"))

            val cleanup = {
                if (!cleanedUp) {
                    cleanedUp = true
                    callReg?.remove()
                    calleeCandReg?.remove()
                    runCatching { peerConnection.close() }
                    runCatching { localAudioTrack.dispose() }
                    runCatching { audioSource.dispose() }
                    runCatching { restoreAudioMode(audioManager) }
                }
            }

            try {
                val offerConstraints = MediaConstraints().apply {
                    mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"))
                    mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", "false"))
                }
                val offerSdp = peerConnection.createOfferSuspend(offerConstraints)
                peerConnection.setLocalDescriptionSuspend(offerSdp)
                val sdpText = offerSdp.description
                require(sdpText.isNotBlank() && sdpText.length <= 20_000) {
                    "Data sinyal panggilan tidak valid."
                }

                val callerPhoto = callerProfile.photoUrl?.let {
                    ChatLogic.validateAvatarPhotoUrl(it).getOrNull()?.takeIf { u -> u.isNotEmpty() }
                }
                val safeCalleePhoto = calleePhotoUrl?.let {
                    ChatLogic.validateAvatarPhotoUrl(it).getOrNull()?.takeIf { u -> u.isNotEmpty() }
                }

                val payload = buildMap<String, Any> {
                    put("callerUid", uid)
                    put("callerName", callerProfile.name.trim().take(60).ifEmpty { "Penonton" })
                    if (callerPhoto != null) put("callerPhotoUrl", callerPhoto)
                    put("calleeUid", calleeUid)
                    put("calleeName", calleeName.trim().take(60).ifEmpty { "Teman" })
                    if (safeCalleePhoto != null) put("calleePhotoUrl", safeCalleePhoto)
                    put("chatId", chatId)
                    put("status", CallStatus.RINGING.wireValue)
                    put("offer", mapOf("type" to "offer", "sdp" to sdpText))
                    put("createdAt", FieldValue.serverTimestamp())
                    put("updatedAt", FieldValue.serverTimestamp())
                }
                db.collection("calls").document(callId).set(payload).await()
                callDocCreated = true

                val toFlush = synchronized(bufferedCandidates) {
                    bufferedCandidates.toList().also { bufferedCandidates.clear() }
                }
                toFlush.forEach { writeLocalCandidate(it) }

                callReg = db.collection("calls").document(callId)
                    .addSnapshotListener { snap, err ->
                        if (err != null || snap == null || !snap.exists() || cleanedUp) return@addSnapshotListener
                        val parsed = parseCallSession(snap) ?: return@addSnapshotListener
                        val answer = parsed.answer
                        if (answer != null && !appliedAnswer && !cleanedUp && peerConnection.remoteDescription == null) {
                            appliedAnswer = true
                            signalingScope.launch {
                                if (cleanedUp) return@launch
                                runCatching {
                                    peerConnection.setRemoteDescriptionSuspend(
                                        SessionDescription(SessionDescription.Type.ANSWER, answer.sdp)
                                    )
                                    val pending = synchronized(pendingRemoteCandidates) {
                                        pendingRemoteCandidates.toList().also { pendingRemoteCandidates.clear() }
                                    }
                                    if (!cleanedUp) {
                                        pending.forEach { cand ->
                                            runCatching { peerConnection.addIceCandidate(cand) }
                                        }
                                    }
                                }
                            }
                        }
                        onCallUpdated(parsed)
                    }

                calleeCandReg = db.collection("calls").document(callId)
                    .collection("calleeCandidates")
                    .whereEqualTo("callerUid", uid)
                    .addSnapshotListener { snap, err ->
                        if (err != null || snap == null || cleanedUp) return@addSnapshotListener
                        for (change in snap.documentChanges) {
                            if (change.type != DocumentChange.Type.ADDED) continue
                            if (!addedRemoteIds.add(change.document.id)) continue
                            val d = change.document
                            val candSdp = d.getString("candidate")?.takeIf { it.isNotBlank() } ?: continue
                            val sdpMid = d.getString("sdpMid")
                            val idx = (d.get("sdpMLineIndex") as? Number)?.toInt() ?: 0
                            val ice = IceCandidate(sdpMid, idx, candSdp)
                            if (!cleanedUp && peerConnection.remoteDescription != null) {
                                runCatching { peerConnection.addIceCandidate(ice) }
                            } else {
                                synchronized(pendingRemoteCandidates) { pendingRemoteCandidates.add(ice) }
                            }
                        }
                    }

                val initialCall = CallSession(
                    id = callId,
                    callerUid = uid,
                    callerName = callerProfile.name.trim().take(60).ifEmpty { "Penonton" },
                    callerPhotoUrl = callerPhoto,
                    calleeUid = calleeUid,
                    calleeName = calleeName.trim().take(60).ifEmpty { "Teman" },
                    calleePhotoUrl = safeCalleePhoto,
                    chatId = chatId,
                    status = CallStatus.RINGING,
                    offer = CallSdp("offer", sdpText),
                    createdAtMs = System.currentTimeMillis(),
                    updatedAtMs = System.currentTimeMillis()
                )

                val controller = object : VoiceCallController {
                    override val callId: String = callId
                    private var muted = false
                    private var speakerOn = false

                    override fun toggleMute(): Boolean {
                        muted = !muted
                        localAudioTrack.setEnabled(!muted)
                        return muted
                    }

                    override fun toggleSpeaker(): Boolean {
                        speakerOn = !speakerOn
                        configureCallAudioMode(audioManager, speaker = speakerOn)
                        return speakerOn
                    }

                    override suspend fun endCall(terminalStatus: CallStatus) {
                        runCatching {
                            db.collection("calls").document(callId).update(
                                mapOf(
                                    "status" to terminalStatus.wireValue,
                                    "updatedAt" to FieldValue.serverTimestamp()
                                )
                            ).await()
                        }
                        cleanup()
                    }

                    override fun cleanup() = cleanup.invoke()
                }

                Result.success(initialCall to controller)
            } catch (e: Exception) {
                cleanup()
                throw e
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, callPath)
            Result.failure(e)
        }
    }

    suspend fun answerVoiceCall(
        call: CallSession,
        onConnectionStateChange: (PeerConnection.PeerConnectionState) -> Unit,
        onCallUpdated: (CallSession) -> Unit
    ): Result<Pair<CallSession, VoiceCallController>> {
        val callId = call.id
        val callPath = "calls/$callId"
        return try {
            val uid = requireUserId()
            val factory = ensurePeerConnectionFactory()
            val audioManager = appContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            configureCallAudioMode(audioManager, speaker = false)

            var cleanedUp = false
            var answerWritten = false
            var candidateSeq = 0
            val bufferedCandidates = mutableListOf<IceCandidate>()
            val addedRemoteIds = mutableSetOf<String>()

            var callReg: ListenerRegistration? = null
            var callerCandReg: ListenerRegistration? = null
            var peerConnection: PeerConnection? = null

            val audioConstraints = MediaConstraints().apply {
                mandatory.add(MediaConstraints.KeyValuePair("googEchoCancellation", "true"))
                mandatory.add(MediaConstraints.KeyValuePair("googNoiseSuppression", "true"))
                mandatory.add(MediaConstraints.KeyValuePair("googAutoGainControl", "true"))
            }
            val audioSource: AudioSource = factory.createAudioSource(audioConstraints)
            val localAudioTrack: AudioTrack = factory.createAudioTrack("audio_local_$callId", audioSource)
            localAudioTrack.setEnabled(true)

            fun writeLocalCandidate(cand: IceCandidate) {
                if (cleanedUp || cand.sdp.isBlank()) return
                val candId = "a_${System.currentTimeMillis()}_${candidateSeq++}"
                signalingScope.launch {
                    runCatching {
                        db.collection("calls").document(callId)
                            .collection("calleeCandidates").document(candId)
                            .set(
                                buildMap<String, Any> {
                                    put("uid", uid)
                                    put("callerUid", call.callerUid)
                                    put("calleeUid", call.calleeUid)
                                    put("candidate", cand.sdp.take(2000))
                                    cand.sdpMid?.take(64)?.let { put("sdpMid", it) }
                                    put("sdpMLineIndex", cand.sdpMLineIndex.coerceIn(0, 32))
                                    put("createdAt", FieldValue.serverTimestamp())
                                }
                            ).await()
                    }
                }
            }

            val rtcConfig = PeerConnection.RTCConfiguration(
                listOf(
                    PeerConnection.IceServer.builder("stun:stun.l.google.com:19302").createIceServer(),
                    PeerConnection.IceServer.builder("stun:stun1.l.google.com:19302").createIceServer()
                )
            )

            val observer = object : PeerConnection.Observer {
                override fun onSignalingChange(newState: PeerConnection.SignalingState?) {}
                override fun onIceConnectionChange(newState: PeerConnection.IceConnectionState?) {}
                override fun onIceConnectionReceivingChange(receiving: Boolean) {}
                override fun onIceGatheringChange(newState: PeerConnection.IceGatheringState?) {}
                override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>?) {}
                override fun onAddStream(stream: MediaStream?) {}
                override fun onRemoveStream(stream: MediaStream?) {}
                override fun onDataChannel(dataChannel: DataChannel?) {}
                override fun onRenegotiationNeeded() {}
                override fun onAddTrack(receiver: RtpReceiver?, mediaStreams: Array<out MediaStream>?) {}

                override fun onConnectionChange(newState: PeerConnection.PeerConnectionState?) {
                    if (newState != null) onConnectionStateChange(newState)
                }

                override fun onIceCandidate(candidate: IceCandidate?) {
                    if (candidate == null || cleanedUp) return
                    if (!answerWritten) {
                        synchronized(bufferedCandidates) { bufferedCandidates.add(candidate) }
                    } else {
                        writeLocalCandidate(candidate)
                    }
                }
            }

            peerConnection = factory.createPeerConnection(rtcConfig, observer)
                ?: error("Gagal menginisialisasi koneksi WebRTC.")
            peerConnection.addTrack(localAudioTrack, listOf("stream_$callId"))

            val cleanup = {
                if (!cleanedUp) {
                    cleanedUp = true
                    callReg?.remove()
                    callerCandReg?.remove()
                    runCatching { peerConnection.close() }
                    runCatching { localAudioTrack.dispose() }
                    runCatching { audioSource.dispose() }
                    runCatching { restoreAudioMode(audioManager) }
                }
            }

            try {
                peerConnection.setRemoteDescriptionSuspend(
                    SessionDescription(SessionDescription.Type.OFFER, call.offer.sdp)
                )
                val answerSdp = peerConnection.createAnswerSuspend(MediaConstraints())
                peerConnection.setLocalDescriptionSuspend(answerSdp)
                val sdpText = answerSdp.description
                require(sdpText.isNotBlank() && sdpText.length <= 20_000) {
                    "Data jawaban panggilan tidak valid."
                }

                db.collection("calls").document(callId).update(
                    mapOf(
                        "answer" to mapOf("type" to "answer", "sdp" to sdpText),
                        "status" to CallStatus.ACTIVE.wireValue,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
                answerWritten = true

                val toFlush = synchronized(bufferedCandidates) {
                    bufferedCandidates.toList().also { bufferedCandidates.clear() }
                }
                toFlush.forEach { writeLocalCandidate(it) }

                callReg = db.collection("calls").document(callId)
                    .addSnapshotListener { snap, err ->
                        if (err != null || snap == null || !snap.exists() || cleanedUp) return@addSnapshotListener
                        parseCallSession(snap)?.let(onCallUpdated)
                    }

                callerCandReg = db.collection("calls").document(callId)
                    .collection("callerCandidates")
                    .whereEqualTo("calleeUid", uid)
                    .addSnapshotListener { snap, err ->
                        if (err != null || snap == null || cleanedUp) return@addSnapshotListener
                        for (change in snap.documentChanges) {
                            if (change.type != DocumentChange.Type.ADDED) continue
                            if (!addedRemoteIds.add(change.document.id)) continue
                            val d = change.document
                            val candSdp = d.getString("candidate")?.takeIf { it.isNotBlank() } ?: continue
                            val sdpMid = d.getString("sdpMid")
                            val idx = (d.get("sdpMLineIndex") as? Number)?.toInt() ?: 0
                            if (!cleanedUp) {
                                runCatching { peerConnection.addIceCandidate(IceCandidate(sdpMid, idx, candSdp)) }
                            }
                        }
                    }

                val activeCall = call.copy(
                    status = CallStatus.ACTIVE,
                    answer = CallSdp("answer", sdpText),
                    updatedAtMs = System.currentTimeMillis()
                )

                val controller = object : VoiceCallController {
                    override val callId: String = callId
                    private var muted = false
                    private var speakerOn = false

                    override fun toggleMute(): Boolean {
                        muted = !muted
                        localAudioTrack.setEnabled(!muted)
                        return muted
                    }

                    override fun toggleSpeaker(): Boolean {
                        speakerOn = !speakerOn
                        configureCallAudioMode(audioManager, speaker = speakerOn)
                        return speakerOn
                    }

                    override suspend fun endCall(terminalStatus: CallStatus) {
                        runCatching {
                            db.collection("calls").document(callId).update(
                                mapOf(
                                    "status" to terminalStatus.wireValue,
                                    "updatedAt" to FieldValue.serverTimestamp()
                                )
                            ).await()
                        }
                        cleanup()
                    }

                    override fun cleanup() = cleanup.invoke()
                }

                Result.success(activeCall to controller)
            } catch (e: Exception) {
                cleanup()
                throw e
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, callPath)
            Result.failure(e)
        }
    }

    @Suppress("DEPRECATION")
    private fun configureCallAudioMode(audioManager: AudioManager?, speaker: Boolean) {
        if (audioManager == null) return
        runCatching {
            audioManager.mode = AudioManager.MODE_IN_COMMUNICATION
            audioManager.isSpeakerphoneOn = speaker
        }
    }

    @Suppress("DEPRECATION")
    private fun restoreAudioMode(audioManager: AudioManager?) {
        if (audioManager == null) return
        runCatching {
            audioManager.isSpeakerphoneOn = false
            audioManager.mode = AudioManager.MODE_NORMAL
        }
    }

    private suspend fun PeerConnection.createOfferSuspend(constraints: MediaConstraints): SessionDescription =
        suspendCancellableCoroutine { cont ->
            createOffer(object : SdpObserver {
                override fun onCreateSuccess(sdp: SessionDescription?) {
                    if (sdp != null && cont.isActive) cont.resume(sdp)
                    else if (cont.isActive) cont.resumeWithException(IllegalStateException("Offer SDP kosong"))
                }

                override fun onCreateFailure(error: String?) {
                    if (cont.isActive) cont.resumeWithException(IllegalStateException(error ?: "Gagal membuat offer"))
                }

                override fun onSetSuccess() {}
                override fun onSetFailure(error: String?) {}
            }, constraints)
        }

    private suspend fun PeerConnection.createAnswerSuspend(constraints: MediaConstraints): SessionDescription =
        suspendCancellableCoroutine { cont ->
            createAnswer(object : SdpObserver {
                override fun onCreateSuccess(sdp: SessionDescription?) {
                    if (sdp != null && cont.isActive) cont.resume(sdp)
                    else if (cont.isActive) cont.resumeWithException(IllegalStateException("Answer SDP kosong"))
                }

                override fun onCreateFailure(error: String?) {
                    if (cont.isActive) cont.resumeWithException(IllegalStateException(error ?: "Gagal membuat answer"))
                }

                override fun onSetSuccess() {}
                override fun onSetFailure(error: String?) {}
            }, constraints)
        }

    private suspend fun PeerConnection.setLocalDescriptionSuspend(sdp: SessionDescription) =
        suspendCancellableCoroutine { cont ->
            setLocalDescription(object : SdpObserver {
                override fun onSetSuccess() {
                    if (cont.isActive) cont.resume(Unit)
                }

                override fun onSetFailure(error: String?) {
                    if (cont.isActive) cont.resumeWithException(IllegalStateException(error ?: "Gagal setLocalDescription"))
                }

                override fun onCreateSuccess(sdp: SessionDescription?) {}
                override fun onCreateFailure(error: String?) {}
            }, sdp)
        }

    private suspend fun PeerConnection.setRemoteDescriptionSuspend(sdp: SessionDescription) =
        suspendCancellableCoroutine { cont ->
            setRemoteDescription(object : SdpObserver {
                override fun onSetSuccess() {
                    if (cont.isActive) cont.resume(Unit)
                }

                override fun onSetFailure(error: String?) {
                    if (cont.isActive) cont.resumeWithException(IllegalStateException(error ?: "Gagal setRemoteDescription"))
                }

                override fun onCreateSuccess(sdp: SessionDescription?) {}
                override fun onCreateFailure(error: String?) {}
            }, sdp)
        }
}
