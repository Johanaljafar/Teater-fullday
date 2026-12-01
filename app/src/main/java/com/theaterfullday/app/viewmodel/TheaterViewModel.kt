package com.theaterfullday.app.viewmodel

import android.content.Context
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.google.firebase.firestore.FirebaseFirestoreException
import com.theaterfullday.app.data.AuthRepository
import com.theaterfullday.app.data.CallRepository
import com.theaterfullday.app.data.ChatRepository
import com.theaterfullday.app.data.GoogleSignInOutcome
import com.theaterfullday.app.data.SoundPreferencesRepository
import com.theaterfullday.app.data.VoiceCallController
import com.theaterfullday.app.data.friendlyFirestoreMessage
import com.theaterfullday.app.model.ActiveChatTarget
import com.theaterfullday.app.model.BlockedUser
import com.theaterfullday.app.model.CallSession
import com.theaterfullday.app.model.CallStatus
import com.theaterfullday.app.model.ChatMessage
import com.theaterfullday.app.model.FriendContact
import com.theaterfullday.app.model.FriendRequest
import com.theaterfullday.app.model.MainSection
import com.theaterfullday.app.model.ReportReason
import com.theaterfullday.app.model.SendFriendRequestResult
import com.theaterfullday.app.model.StageAttendee
import com.theaterfullday.app.model.StatusPost
import com.theaterfullday.app.model.UserProfile
import com.theaterfullday.app.util.AudioNoteManager
import com.theaterfullday.app.util.ChatLogic
import com.theaterfullday.app.util.ImageCompressor
import com.theaterfullday.app.util.StageSoundId
import com.theaterfullday.app.util.StageSoundPlayer
import com.theaterfullday.app.util.StageSoundSettings
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import org.webrtc.PeerConnection

sealed interface UiState<out T> {
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String) : UiState<Nothing>
}

enum class CallDirection {
    OUTGOING,
    INCOMING
}

data class ActiveCallUiState(
    val session: CallSession,
    val direction: CallDirection,
    val connectionState: String = "connecting",
    val isMuted: Boolean = false,
    val isSpeakerOn: Boolean = false,
    val durationSec: Int = 0
)

@OptIn(ExperimentalCoroutinesApi::class)
class TheaterViewModel(
    val uid: String,
    val email: String,
    private val appContext: Context,
    private val authRepository: AuthRepository,
    private val chatRepository: ChatRepository,
    private val callRepository: CallRepository,
    private val soundPreferencesRepository: SoundPreferencesRepository
) : ViewModel() {

    private val audioNoteManager = AudioNoteManager(appContext)
    private var activeCallController: VoiceCallController? = null
    private var callTimerJob: Job? = null
    private var callRingTimeoutJob: Job? = null
    private var presenceHeartbeatJob: Job? = null
    private var typingTimeoutJob: Job? = null
    private var voiceRecordTickerJob: Job? = null

    private var knownMessagesInitializedForChatId: String? = null
    private val knownMessageIds = mutableSetOf<String>()

    private fun <T> Flow<T>.toUiStateFlow(
        fallbackError: String
    ): StateFlow<UiState<T>> =
        this.map<T, UiState<T>> { UiState.Success(it) }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                val root = firestoreError ?: error
                emit(UiState.Error(friendlyFirestoreMessage(root, fallbackError)))
            }
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(5000L),
                initialValue = UiState.Loading
            )

    val profileState: StateFlow<UiState<UserProfile?>> =
        chatRepository.observeMyProfile(uid)
            .toUiStateFlow("Gagal memuat profil Anda.")

    val friendsState: StateFlow<UiState<List<FriendContact>>> =
        chatRepository.observeFriends(uid)
            .toUiStateFlow("Gagal memuat daftar teman.")

    val incomingRequestsState: StateFlow<UiState<List<FriendRequest>>> =
        chatRepository.observeIncomingFriendRequests(uid)
            .toUiStateFlow("Gagal memuat permintaan masuk.")

    val outgoingRequestsState: StateFlow<UiState<List<FriendRequest>>> =
        chatRepository.observeOutgoingFriendRequests(uid)
            .toUiStateFlow("Gagal memuat permintaan keluar.")

    val blockedUsersState: StateFlow<UiState<List<BlockedUser>>> =
        chatRepository.observeBlockedUsers(uid)
            .toUiStateFlow("Gagal memuat daftar blokir.")

    val stagePresenceState: StateFlow<UiState<List<StageAttendee>>> =
        chatRepository.observeStagePresence()
            .toUiStateFlow("Gagal memuat daftar hadir panggung.")

    val statusPostsState: StateFlow<UiState<List<StatusPost>>> =
        chatRepository.observeStatusPosts()
            .toUiStateFlow("Gagal memuat linimasa status.")

    val incomingCalls: StateFlow<List<CallSession>> =
        callRepository.observeIncomingCalls()
            .catch { error ->
                val fe = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (fe == null && error is CancellationException) throw error
                emit(emptyList())
            }
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(5000L),
                initialValue = emptyList()
            )

    val soundSettings: StateFlow<StageSoundSettings> =
        soundPreferencesRepository.soundSettings
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(5000L),
                initialValue = StageSoundSettings()
            )

    private val _activeSection = MutableStateFlow(MainSection.HOME)
    val activeSection: StateFlow<MainSection> = _activeSection.asStateFlow()

    private val _activeChat = MutableStateFlow<ActiveChatTarget>(ActiveChatTarget.PanggungUtama)
    val activeChat: StateFlow<ActiveChatTarget> = _activeChat.asStateFlow()

    val messagesState: StateFlow<UiState<List<ChatMessage>>> =
        _activeChat
            .flatMapLatest { target ->
                chatRepository.observeMessages(target.chatId)
                    .map<List<ChatMessage>, UiState<List<ChatMessage>>> { UiState.Success(it) }
                    .catch { error ->
                        val fe = generateSequence(error) { it.cause }
                            .filterIsInstance<FirebaseFirestoreException>()
                            .firstOrNull()
                        if (fe == null && error is CancellationException) throw error
                        emit(
                            UiState.Error(
                                friendlyFirestoreMessage(
                                    fe ?: error,
                                    "Gagal memuat pesan obrolan."
                                )
                            )
                        )
                    }
            }
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(5000L),
                initialValue = UiState.Loading
            )

    val isPeerTyping: StateFlow<Boolean> =
        _activeChat
            .flatMapLatest { target ->
                when (target) {
                    is ActiveChatTarget.PanggungUtama -> kotlinx.coroutines.flow.flowOf(false)
                    is ActiveChatTarget.Direct -> {
                        chatRepository.observePeerTyping(target.chatId, target.friendUid)
                            .map { status ->
                                status != null && status.isTyping &&
                                    (System.currentTimeMillis() - status.updatedAtMs) <= ChatLogic.TYPING_EXPIRY_MS
                            }
                    }
                }
            }
            .catch { error ->
                val fe = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (fe == null && error is CancellationException) throw error
                emit(false)
            }
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(5000L),
                initialValue = false
            )

    private val _activeCall = MutableStateFlow<ActiveCallUiState?>(null)
    val activeCall: StateFlow<ActiveCallUiState?> = _activeCall.asStateFlow()

    private val _callBannerMessage = MutableStateFlow<String?>(null)
    val callBannerMessage: StateFlow<String?> = _callBannerMessage.asStateFlow()

    private val _uploadProgressPercent = MutableStateFlow<Int?>(null)
    val uploadProgressPercent: StateFlow<Int?> = _uploadProgressPercent.asStateFlow()

    private val _isRecordingVoiceNote = MutableStateFlow(false)
    val isRecordingVoiceNote: StateFlow<Boolean> = _isRecordingVoiceNote.asStateFlow()

    private val _voiceRecordingSeconds = MutableStateFlow(0)
    val voiceRecordingSeconds: StateFlow<Int> = _voiceRecordingSeconds.asStateFlow()

    private val _playingAudioMessageId = MutableStateFlow<String?>(null)
    val playingAudioMessageId: StateFlow<String?> = _playingAudioMessageId.asStateFlow()

    private val _toastMessage = MutableStateFlow<String?>(null)
    val toastMessage: StateFlow<String?> = _toastMessage.asStateFlow()

    init {
        viewModelScope.launch {
            profileState
                .first { it is UiState.Success && it.data != null }
            chatRepository.updateOnlineState(true)
        }
        startPresenceLoop()
        observeNewMessageSoundAndReadReceipts()
    }

    private fun startPresenceLoop() {
        presenceHeartbeatJob?.cancel()
        presenceHeartbeatJob = viewModelScope.launch {
            while (true) {
                val prof = (profileState.value as? UiState.Success)?.data
                val inStage = _activeChat.value is ActiveChatTarget.PanggungUtama &&
                    _activeSection.value == MainSection.CHAT
                if (prof != null && inStage) {
                    chatRepository.setStagePresence(prof, online = true)
                }
                delay(25_000L)
            }
        }
    }

    private fun observeNewMessageSoundAndReadReceipts() {
        viewModelScope.launch {
            messagesState.collect { state ->
                val msgs = (state as? UiState.Success)?.data ?: return@collect
                val currentChat = _activeChat.value
                if (knownMessagesInitializedForChatId != currentChat.chatId) {
                    knownMessagesInitializedForChatId = currentChat.chatId
                    knownMessageIds.clear()
                    msgs.forEach { knownMessageIds.add(it.id) }
                } else {
                    val hasNewOther = msgs.any { it.id !in knownMessageIds && it.uid != uid }
                    msgs.forEach { knownMessageIds.add(it.id) }
                    if (hasNewOther && soundSettings.value.enabled) {
                        StageSoundPlayer.play(soundSettings.value.soundId)
                    }
                }

                if (!currentChat.isGroup && _activeSection.value == MainSection.CHAT) {
                    val unreadIds = ChatLogic.getUnreadRecipientMessageIds(msgs, uid, isGroup = false)
                    if (unreadIds.isNotEmpty()) {
                        chatRepository.markPrivateMessagesAsRead(currentChat.chatId, unreadIds)
                    }
                }
            }
        }
    }

    fun selectSection(section: MainSection) {
        val previous = _activeSection.value
        _activeSection.value = section
        updateStagePresenceForCurrentLocation(previous != section)
    }

    fun openPanggungUtama(navigateToChat: Boolean = true) {
        val previousChat = _activeChat.value
        if (previousChat is ActiveChatTarget.Direct) {
            clearTypingNow(previousChat.chatId)
        }
        _activeChat.value = ActiveChatTarget.PanggungUtama
        if (navigateToChat) _activeSection.value = MainSection.CHAT
        updateStagePresenceForCurrentLocation(true)
    }

    fun openDirectChat(friend: FriendContact, navigateToChat: Boolean = true) {
        val previousChat = _activeChat.value
        if (previousChat is ActiveChatTarget.Direct && previousChat.friendUid != friend.uid) {
            clearTypingNow(previousChat.chatId)
        }
        val chatId = ChatLogic.getPrivateChatId(uid, friend.uid)
        _activeChat.value = ActiveChatTarget.Direct(
            chatId = chatId,
            title = friend.name,
            friendUid = friend.uid
        )
        if (navigateToChat) _activeSection.value = MainSection.CHAT
        updateStagePresenceForCurrentLocation(true)
    }

    fun navigateBackToHome() {
        if (_isRecordingVoiceNote.value) {
            cancelVoiceNoteRecording()
        }
        val current = _activeChat.value
        if (current is ActiveChatTarget.Direct) {
            clearTypingNow(current.chatId)
        }
        _activeSection.value = MainSection.HOME
        updateStagePresenceForCurrentLocation(true)
    }

    fun onAppForegroundChanged(inForeground: Boolean) {
        viewModelScope.launch {
            val prof = (profileState.value as? UiState.Success)?.data
            if (prof != null) {
                chatRepository.updateOnlineState(inForeground)
                val onStage = inForeground &&
                    _activeChat.value is ActiveChatTarget.PanggungUtama &&
                    _activeSection.value == MainSection.CHAT
                chatRepository.setStagePresence(prof, online = onStage)
            }
            if (!inForeground) {
                val cur = _activeChat.value
                if (cur is ActiveChatTarget.Direct) {
                    chatRepository.setTypingStatus(cur.chatId, false)
                }
            }
        }
    }

    private fun updateStagePresenceForCurrentLocation(force: Boolean) {
        if (!force) return
        val prof = (profileState.value as? UiState.Success)?.data ?: return
        val onStage = _activeChat.value is ActiveChatTarget.PanggungUtama &&
            _activeSection.value == MainSection.CHAT
        viewModelScope.launch {
            chatRepository.setStagePresence(prof, online = onStage)
        }
    }

    fun onComposerTextChanged(text: String) {
        val target = _activeChat.value
        if (target !is ActiveChatTarget.Direct) return
        typingTimeoutJob?.cancel()
        if (text.isBlank()) {
            clearTypingNow(target.chatId)
            return
        }
        viewModelScope.launch {
            chatRepository.setTypingStatus(target.chatId, true)
        }
        typingTimeoutJob = viewModelScope.launch {
            delay(2_200L)
            chatRepository.setTypingStatus(target.chatId, false)
        }
    }

    private fun clearTypingNow(chatId: String) {
        typingTimeoutJob?.cancel()
        viewModelScope.launch {
            chatRepository.setTypingStatus(chatId, false)
        }
    }

    suspend fun sendTextMessage(text: String): Result<Unit> {
        val senderName = (profileState.value as? UiState.Success)?.data?.name ?: "Penonton"
        val chatId = _activeChat.value.chatId
        val res = chatRepository.sendTextMessage(chatId, senderName, text)
        if (_activeChat.value is ActiveChatTarget.Direct) {
            clearTypingNow(chatId)
        }
        return res
    }

    suspend fun sendPickedImage(uri: Uri): Result<Unit> {
        val senderName = (profileState.value as? UiState.Success)?.data?.name ?: "Penonton"
        val chatId = _activeChat.value.chatId
        val compressed = ImageCompressor.compressChatImageToDataUrl(appContext, uri)
            .getOrElse { return Result.failure(it) }
        return chatRepository.sendImageMessage(chatId, senderName, compressed)
    }

    suspend fun sendPickedFile(uri: Uri): Result<Unit> {
        val senderName = (profileState.value as? UiState.Success)?.data?.name ?: "Penonton"
        val chatId = _activeChat.value.chatId
        val picked = ImageCompressor.readAttachmentFromUri(appContext, uri)
            .getOrElse { return Result.failure(it) }
        _uploadProgressPercent.value = 5
        val res = chatRepository.uploadChatFileAndSend(chatId, senderName, picked) { pct ->
            _uploadProgressPercent.value = pct
        }
        _uploadProgressPercent.value = null
        return res
    }

    suspend fun openAttachment(message: ChatMessage): Result<Unit> {
        val chatId = _activeChat.value.chatId
        val bytes = chatRepository.downloadChatFileBytes(chatId, message)
            .getOrElse { return Result.failure(it) }
        return ImageCompressor.openOrShareBytes(
            context = appContext,
            fileName = message.fileName ?: "lampiran",
            mimeType = message.fileMime ?: "application/octet-stream",
            bytes = bytes
        )
    }

    fun startVoiceNoteRecording() {
        audioNoteManager.stopPlayback()
        _playingAudioMessageId.value = null
        audioNoteManager.startRecording()
            .onSuccess {
                _isRecordingVoiceNote.value = true
                _voiceRecordingSeconds.value = 0
                voiceRecordTickerJob?.cancel()
                voiceRecordTickerJob = viewModelScope.launch {
                    while (_isRecordingVoiceNote.value) {
                        delay(1_000L)
                        val next = _voiceRecordingSeconds.value + 1
                        _voiceRecordingSeconds.value = next
                        if (next >= 90) {
                            stopAndSendVoiceNote()
                            break
                        }
                    }
                }
            }
            .onFailure { err ->
                _toastMessage.value = err.localizedMessage ?: "Gagal memulai rekaman suara."
            }
    }

    fun cancelVoiceNoteRecording() {
        voiceRecordTickerJob?.cancel()
        audioNoteManager.cancelRecording()
        _isRecordingVoiceNote.value = false
        _voiceRecordingSeconds.value = 0
    }

    fun stopAndSendVoiceNote() {
        voiceRecordTickerJob?.cancel()
        _isRecordingVoiceNote.value = false
        val senderName = (profileState.value as? UiState.Success)?.data?.name ?: "Penonton"
        val chatId = _activeChat.value.chatId
        viewModelScope.launch {
            val recorded = audioNoteManager.stopRecordingAndEncode()
                .getOrElse { err ->
                    _voiceRecordingSeconds.value = 0
                    _toastMessage.value = err.localizedMessage ?: "Gagal menyimpan pesan suara."
                    return@launch
                }
            _voiceRecordingSeconds.value = 0
            chatRepository.sendAudioMessage(
                chatId = chatId,
                senderName = senderName,
                audioDataUrl = recorded.dataUrl,
                durationSec = recorded.durationSec
            ).onFailure { err ->
                _toastMessage.value = friendlyFirestoreMessage(err, "Gagal mengirim pesan suara.")
            }
        }
    }

    fun toggleAudioMessagePlayback(message: ChatMessage) {
        val audioUrl = message.audioData ?: return
        audioNoteManager.togglePlayback(message.id, audioUrl) { playingId ->
            _playingAudioMessageId.value = playingId
        }
    }

    suspend fun sendFriendRequestByPin(rawPin: String): Result<SendFriendRequestResult> {
        val profile = (profileState.value as? UiState.Success)?.data
            ?: return Result.failure(IllegalStateException("Profil Anda belum termuat."))
        return chatRepository.sendFriendRequestByPin(profile, rawPin)
    }

    suspend fun acceptFriendRequest(fromUid: String): Result<Unit> =
        chatRepository.acceptFriendRequest(fromUid)

    suspend fun declineOrCancelFriendRequest(requestId: String): Result<Unit> =
        chatRepository.declineOrCancelFriendRequest(requestId)

    suspend fun removeFriend(friendUid: String): Result<Unit> {
        val current = _activeChat.value
        val res = chatRepository.removeFriend(friendUid)
        if (res.isSuccess && current is ActiveChatTarget.Direct && current.friendUid == friendUid) {
            openPanggungUtama(navigateToChat = false)
        }
        return res
    }

    suspend fun saveProfile(status: String, name: String?): Result<Unit> =
        chatRepository.updateUserStatus(status, name)

    suspend fun updateProfilePhoto(uri: Uri): Result<Unit> {
        val dataUrl = ImageCompressor.compressAvatarToDataUrl(appContext, uri)
            .getOrElse { return Result.failure(it) }
        return chatRepository.updateUserPhoto(dataUrl)
    }

    suspend fun removeProfilePhoto(): Result<Unit> =
        chatRepository.updateUserPhoto("")

    suspend fun blockUser(targetUid: String, targetName: String): Result<Unit> =
        chatRepository.blockUser(targetUid, targetName)

    suspend fun unblockUser(targetUid: String): Result<Unit> =
        chatRepository.unblockUser(targetUid)

    suspend fun reportMessage(
        message: ChatMessage,
        reason: ReportReason,
        details: String
    ): Result<Unit> =
        chatRepository.reportChatMessage(
            reportedUid = message.uid,
            chatId = _activeChat.value.chatId,
            messageId = message.id,
            reason = reason,
            details = details
        )

    suspend fun createStatusPost(text: String, videoUrlInput: String): Result<Unit> {
        val author = (profileState.value as? UiState.Success)?.data
            ?: return Result.failure(IllegalStateException("Profil Anda belum termuat."))
        return chatRepository.createStatusPost(author, text, videoUrlInput)
    }

    suspend fun deleteStatusPost(postId: String): Result<Unit> =
        chatRepository.deleteStatusPost(postId)

    fun updateSoundSettings(settings: StageSoundSettings) {
        viewModelScope.launch {
            soundPreferencesRepository.updateSoundSettings(settings)
        }
    }

    fun previewSound(soundId: StageSoundId) {
        viewModelScope.launch {
            StageSoundPlayer.play(soundId)
        }
    }

    fun startVoiceCall(friend: FriendContact) {
        val myProfile = (profileState.value as? UiState.Success)?.data ?: return
        if (_activeCall.value != null) return
        val chatId = ChatLogic.getPrivateChatId(uid, friend.uid)
        _callBannerMessage.value = null

        viewModelScope.launch {
            callRepository.startVoiceCall(
                callerProfile = myProfile,
                calleeUid = friend.uid,
                calleeName = friend.name,
                calleePhotoUrl = friend.photoUrl,
                chatId = chatId,
                onConnectionStateChange = { state ->
                    val label = when (state) {
                        PeerConnection.PeerConnectionState.CONNECTED -> "connected"
                        PeerConnection.PeerConnectionState.FAILED -> "failed"
                        PeerConnection.PeerConnectionState.DISCONNECTED -> "disconnected"
                        else -> "connecting"
                    }
                    _activeCall.update { it?.copy(connectionState = label) }
                },
                onCallUpdated = { updated ->
                    handleRemoteCallUpdate(updated)
                }
            ).onSuccess { (session, controller) ->
                activeCallController = controller
                _activeCall.value = ActiveCallUiState(
                    session = session,
                    direction = CallDirection.OUTGOING,
                    connectionState = "connecting"
                )
                startOutgoingRingTimeout(session.id)
            }.onFailure { err ->
                _toastMessage.value = friendlyFirestoreMessage(err, "Gagal memulai panggilan suara.")
            }
        }
    }

    fun answerIncomingCall(call: CallSession) {
        if (_activeCall.value != null) return
        _callBannerMessage.value = null
        viewModelScope.launch {
            callRepository.answerVoiceCall(
                call = call,
                onConnectionStateChange = { state ->
                    val label = when (state) {
                        PeerConnection.PeerConnectionState.CONNECTED -> "connected"
                        PeerConnection.PeerConnectionState.FAILED -> "failed"
                        PeerConnection.PeerConnectionState.DISCONNECTED -> "disconnected"
                        else -> "connecting"
                    }
                    _activeCall.update { it?.copy(connectionState = label) }
                },
                onCallUpdated = { updated ->
                    handleRemoteCallUpdate(updated)
                }
            ).onSuccess { (session, controller) ->
                activeCallController = controller
                _activeCall.value = ActiveCallUiState(
                    session = session,
                    direction = CallDirection.INCOMING,
                    connectionState = "connecting"
                )
                startCallDurationTicker()
            }.onFailure { err ->
                _toastMessage.value = friendlyFirestoreMessage(err, "Gagal menjawab panggilan suara.")
            }
        }
    }

    fun declineIncomingCall(callId: String) {
        viewModelScope.launch {
            callRepository.declineOrMissCall(callId, CallStatus.DECLINED)
        }
    }

    fun toggleCallMute() {
        val muted = activeCallController?.toggleMute() ?: return
        _activeCall.update { it?.copy(isMuted = muted) }
    }

    fun toggleCallSpeaker() {
        val speaker = activeCallController?.toggleSpeaker() ?: return
        _activeCall.update { it?.copy(isSpeakerOn = speaker) }
    }

    fun hangupActiveCall() {
        val current = _activeCall.value ?: return
        val controller = activeCallController
        activeCallController = null
        callRingTimeoutJob?.cancel()
        callTimerJob?.cancel()
        val terminalStatus = if (current.session.status == CallStatus.RINGING &&
            current.direction == CallDirection.OUTGOING
        ) {
            CallStatus.MISSED
        } else {
            CallStatus.ENDED
        }
        _activeCall.value = null
        viewModelScope.launch {
            controller?.endCall(terminalStatus)
        }
    }

    private fun startOutgoingRingTimeout(callId: String) {
        callRingTimeoutJob?.cancel()
        callRingTimeoutJob = viewModelScope.launch {
            delay(45_000L)
            val current = _activeCall.value
            if (current != null && current.session.id == callId &&
                current.session.status == CallStatus.RINGING
            ) {
                hangupActiveCall()
                _callBannerMessage.value = "Panggilan tidak dijawab."
            }
        }
    }

    private fun startCallDurationTicker() {
        if (callTimerJob?.isActive == true) return
        callTimerJob = viewModelScope.launch {
            while (_activeCall.value?.session?.status == CallStatus.ACTIVE) {
                delay(1_000L)
                _activeCall.update { state ->
                    state?.copy(durationSec = state.durationSec + 1)
                }
            }
        }
    }

    private fun handleRemoteCallUpdate(updated: CallSession) {
        val current = _activeCall.value ?: return
        if (current.session.id != updated.id) return
        if (updated.status == CallStatus.ACTIVE && current.session.status != CallStatus.ACTIVE) {
            callRingTimeoutJob?.cancel()
            _activeCall.update { it?.copy(session = updated) }
            startCallDurationTicker()
        } else if (updated.status in setOf(CallStatus.ENDED, CallStatus.DECLINED, CallStatus.MISSED)) {
            callRingTimeoutJob?.cancel()
            callTimerJob?.cancel()
            activeCallController?.cleanup()
            activeCallController = null
            _activeCall.value = null
            _callBannerMessage.value = when (updated.status) {
                CallStatus.DECLINED -> "Panggilan ditolak."
                CallStatus.MISSED -> "Panggilan tidak terjawab."
                else -> "Panggilan diakhiri."
            }
        } else {
            _activeCall.update { it?.copy(session = updated) }
        }
    }

    fun dismissCallBanner() {
        _callBannerMessage.value = null
    }

    fun clearToast() {
        _toastMessage.value = null
    }

    suspend fun deleteAccount(): Result<Unit> {
        val pin = (profileState.value as? UiState.Success)?.data?.pin
        return authRepository.deleteAccountAndData(pin)
    }

    suspend fun reauthenticateAndDelete(activityContext: Context): Result<Unit> {
        val pin = (profileState.value as? UiState.Success)?.data?.pin
        return when (val reauth = authRepository.reauthenticateWithGoogle(activityContext)) {
            is GoogleSignInOutcome.Success ->
                authRepository.deleteAccountAndData(pin, skipRecentLoginPrecheck = true)
            is GoogleSignInOutcome.Cancelled ->
                Result.failure(IllegalStateException("Verifikasi ulang Google dibatalkan."))
            is GoogleSignInOutcome.Error ->
                Result.failure(IllegalStateException(reauth.message))
        }
    }

    fun signOut() {
        viewModelScope.launch {
            activeCallController?.cleanup()
            activeCallController = null
            authRepository.signOut(uid)
        }
    }

    override fun onCleared() {
        super.onCleared()
        presenceHeartbeatJob?.cancel()
        typingTimeoutJob?.cancel()
        callTimerJob?.cancel()
        callRingTimeoutJob?.cancel()
        voiceRecordTickerJob?.cancel()
        activeCallController?.cleanup()
        audioNoteManager.release()
    }

    class Factory(
        private val uid: String,
        private val email: String,
        private val appContext: Context,
        private val authRepository: AuthRepository,
        private val chatRepository: ChatRepository,
        private val callRepository: CallRepository,
        private val soundPreferencesRepository: SoundPreferencesRepository
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            TheaterViewModel(
                uid = uid,
                email = email,
                appContext = appContext,
                authRepository = authRepository,
                chatRepository = chatRepository,
                callRepository = callRepository,
                soundPreferencesRepository = soundPreferencesRepository
            ) as T
    }
}
