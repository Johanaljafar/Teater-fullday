package com.theaterfullday.app

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.VerticalDivider
import androidx.compose.material3.windowsizeclass.ExperimentalMaterial3WindowSizeClassApi
import androidx.compose.material3.windowsizeclass.WindowSizeClass
import androidx.compose.material3.windowsizeclass.WindowWidthSizeClass
import androidx.compose.material3.windowsizeclass.calculateWindowSizeClass
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.google.firebase.firestore.FirebaseFirestore
import com.theaterfullday.app.data.AuthRepository
import com.theaterfullday.app.data.CallRepository
import com.theaterfullday.app.data.ChatRepository
import com.theaterfullday.app.data.SoundPreferencesRepository
import com.theaterfullday.app.model.ActiveChatTarget
import com.theaterfullday.app.model.CallSession
import com.theaterfullday.app.model.FriendContact
import com.theaterfullday.app.model.MainSection
import com.theaterfullday.app.ui.components.ActiveCallDialog
import com.theaterfullday.app.ui.components.AddFriendDialog
import com.theaterfullday.app.ui.components.IncomingCallBanner
import com.theaterfullday.app.ui.screens.AuthScreen
import com.theaterfullday.app.ui.screens.ChatRoomScreen
import com.theaterfullday.app.ui.screens.HomeSidebarPane
import com.theaterfullday.app.ui.screens.ProfileScreen
import com.theaterfullday.app.ui.screens.StatusFeedScreen
import com.theaterfullday.app.ui.theme.StageBorder
import com.theaterfullday.app.ui.theme.StageIndigo
import com.theaterfullday.app.ui.theme.StageObsidian
import com.theaterfullday.app.ui.theme.TheaterFulldayTheme
import com.theaterfullday.app.util.ChatLogic
import com.theaterfullday.app.viewmodel.AuthSessionState
import com.theaterfullday.app.viewmodel.AuthViewModel
import com.theaterfullday.app.viewmodel.TheaterViewModel
import com.theaterfullday.app.viewmodel.UiState

class MainActivity : ComponentActivity() {
    @OptIn(ExperimentalMaterial3WindowSizeClassApi::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        val appContext = applicationContext
        val db = FirebaseFirestore.getInstance(getString(R.string.firestore_database_id))
        val authRepository = AuthRepository(appContext, db)
        val chatRepository = ChatRepository(db)
        val callRepository = CallRepository(appContext, db)
        val soundPrefsRepository = SoundPreferencesRepository(appContext)

        setContent {
            val windowSizeClass = calculateWindowSizeClass(this)
            val authViewModel: AuthViewModel = viewModel(
                factory = AuthViewModel.Factory(authRepository, chatRepository)
            )
            LaunchedEffect(Unit) {
                authViewModel.attemptAutoSignInIfNeeded(this@MainActivity)
            }
            val authState by authViewModel.uiState.collectAsStateWithLifecycle()

            TheaterFulldayTheme {
                when (val session = authState.session) {
                    AuthSessionState.Loading -> {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .background(StageObsidian),
                            contentAlignment = Alignment.Center
                        ) {
                            CircularProgressIndicator(color = StageIndigo)
                        }
                    }

                    AuthSessionState.Unauthenticated -> {
                        AuthScreen(
                            isSigningIn = authState.isSigningIn,
                            errorMessage = authState.errorMessage,
                            onGoogleSignInClick = authViewModel::onGoogleSignInClick,
                            onDismissError = authViewModel::clearError
                        )
                    }

                    is AuthSessionState.Authenticated -> {
                        key(session.user.uid) {
                            val theaterViewModel: TheaterViewModel = viewModel(
                                key = session.user.uid,
                                factory = TheaterViewModel.Factory(
                                    uid = session.user.uid,
                                    email = session.user.email.orEmpty(),
                                    appContext = appContext,
                                    authRepository = authRepository,
                                    chatRepository = chatRepository,
                                    callRepository = callRepository,
                                    soundPreferencesRepository = soundPrefsRepository
                                )
                            )
                            MainTheaterHost(
                                viewModel = theaterViewModel,
                                windowSizeClass = windowSizeClass,
                                profileSetupError = authState.errorMessage,
                                isEnsuringProfile = authState.isEnsuringProfile,
                                onRetryProfileSetup = authViewModel::retryEnsureProfile
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MainTheaterHost(
    viewModel: TheaterViewModel,
    windowSizeClass: WindowSizeClass,
    profileSetupError: String?,
    isEnsuringProfile: Boolean,
    onRetryProfileSetup: () -> Unit
) {
    val context = LocalContext.current
    val snackbarHostState = remember { SnackbarHostState() }

    val profileState by viewModel.profileState.collectAsStateWithLifecycle()
    val friendsState by viewModel.friendsState.collectAsStateWithLifecycle()
    val incomingRequestsState by viewModel.incomingRequestsState.collectAsStateWithLifecycle()
    val outgoingRequestsState by viewModel.outgoingRequestsState.collectAsStateWithLifecycle()
    val blockedUsersState by viewModel.blockedUsersState.collectAsStateWithLifecycle()
    val stagePresenceState by viewModel.stagePresenceState.collectAsStateWithLifecycle()
    val statusPostsState by viewModel.statusPostsState.collectAsStateWithLifecycle()
    val incomingCalls by viewModel.incomingCalls.collectAsStateWithLifecycle()
    val soundSettings by viewModel.soundSettings.collectAsStateWithLifecycle()
    val activeSection by viewModel.activeSection.collectAsStateWithLifecycle()
    val activeChat by viewModel.activeChat.collectAsStateWithLifecycle()
    val messagesState by viewModel.messagesState.collectAsStateWithLifecycle()
    val isPeerTyping by viewModel.isPeerTyping.collectAsStateWithLifecycle()
    val activeCall by viewModel.activeCall.collectAsStateWithLifecycle()
    val callBannerMessage by viewModel.callBannerMessage.collectAsStateWithLifecycle()
    val uploadProgress by viewModel.uploadProgressPercent.collectAsStateWithLifecycle()
    val isRecordingVoiceNote by viewModel.isRecordingVoiceNote.collectAsStateWithLifecycle()
    val voiceRecordingSeconds by viewModel.voiceRecordingSeconds.collectAsStateWithLifecycle()
    val playingAudioMessageId by viewModel.playingAudioMessageId.collectAsStateWithLifecycle()
    val toastMessage by viewModel.toastMessage.collectAsStateWithLifecycle()

    var showAddFriendDialog by remember { mutableStateOf(false) }
    var pendingCallFriend by remember { mutableStateOf<FriendContact?>(null) }
    var pendingIncomingCall by remember { mutableStateOf<CallSession?>(null) }

    val audioCallPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        val outgoing = pendingCallFriend
        val incoming = pendingIncomingCall
        pendingCallFriend = null
        pendingIncomingCall = null
        if (granted) {
            if (outgoing != null) viewModel.startVoiceCall(outgoing)
            else if (incoming != null) viewModel.answerIncomingCall(incoming)
        }
    }

    fun requestStartVoiceCall(friend: FriendContact) {
        val granted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        if (granted) {
            viewModel.startVoiceCall(friend)
        } else {
            pendingIncomingCall = null
            pendingCallFriend = friend
            audioCallPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    fun requestAnswerIncomingCall(call: CallSession) {
        val granted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        if (granted) {
            viewModel.answerIncomingCall(call)
        } else {
            pendingCallFriend = null
            pendingIncomingCall = call
            audioCallPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        viewModel.onAppForegroundChanged(true)
    }

    LifecycleEventEffect(Lifecycle.Event.ON_STOP) {
        viewModel.onAppForegroundChanged(false)
    }

    LaunchedEffect(toastMessage) {
        val msg = toastMessage ?: return@LaunchedEffect
        snackbarHostState.showSnackbar(msg)
        viewModel.clearToast()
    }

    val profile = (profileState as? UiState.Success)?.data
    val friends = (friendsState as? UiState.Success)?.data.orEmpty()
    val incomingRequests = (incomingRequestsState as? UiState.Success)?.data.orEmpty()
    val outgoingRequests = (outgoingRequestsState as? UiState.Success)?.data.orEmpty()
    val blockedUsers = (blockedUsersState as? UiState.Success)?.data.orEmpty()
    val blockedUids = remember(blockedUsers) { blockedUsers.map { it.uid }.toSet() }
    val friendUids = remember(friends) { friends.map { it.uid }.toSet() }
    val rawStageAttendees = (stagePresenceState as? UiState.Success)?.data.orEmpty()
    val activeStageAttendees = remember(rawStageAttendees, viewModel.uid, blockedUids, friendUids) {
        ChatLogic.filterActiveStageAttendees(
            attendees = rawStageAttendees,
            viewerUid = viewModel.uid,
            blockedUids = blockedUids,
            friendUids = friendUids
        )
    }

    val currentDirectFriend = remember(activeChat, friends) {
        val direct = activeChat as? ActiveChatTarget.Direct ?: return@remember null
        friends.firstOrNull { it.uid == direct.friendUid }
    }

    val isTwoPane = windowSizeClass.widthSizeClass != WindowWidthSizeClass.Compact

    Scaffold(
        containerColor = StageObsidian,
        snackbarHost = { SnackbarHost(hostState = snackbarHostState) }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(bottom = innerPadding.calculateBottomPadding())
        ) {
            Column(modifier = Modifier.fillMaxSize()) {
                if (!profileSetupError.isNullOrBlank() && profile == null) {
                    Surface(
                        color = MaterialTheme.colorScheme.errorContainer,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .statusBarsPadding()
                                .padding(horizontal = 16.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = profileSetupError,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onErrorContainer,
                                modifier = Modifier.weight(1f)
                            )
                            TextButton(
                                onClick = onRetryProfileSetup,
                                enabled = !isEnsuringProfile
                            ) {
                                Text(
                                    text = if (isEnsuringProfile) "Memuat..." else "Coba Lagi",
                                    color = MaterialTheme.colorScheme.onErrorContainer
                                )
                            }
                        }
                    }
                }
                val ringingCall = incomingCalls.firstOrNull()
                if (ringingCall != null && activeCall == null) {
                    IncomingCallBanner(
                        call = ringingCall,
                        onAccept = { requestAnswerIncomingCall(ringingCall) },
                        onDecline = { viewModel.declineIncomingCall(ringingCall.id) }
                    )
                }

                if (isTwoPane) {
                    Row(modifier = Modifier.fillMaxSize()) {
                        HomeSidebarPane(
                            profile = profile,
                            friends = friends,
                            incomingRequests = incomingRequests,
                            outgoingRequests = outgoingRequests,
                            activeChat = activeChat,
                            activeSection = if (activeSection == MainSection.HOME) MainSection.CHAT else activeSection,
                            stageAttendeeCount = activeStageAttendees.size,
                            onOpenAddFriend = { showAddFriendDialog = true },
                            onOpenPanggungUtama = { viewModel.openPanggungUtama(navigateToChat = true) },
                            onOpenDirectChat = { friend ->
                                viewModel.openDirectChat(friend, navigateToChat = true)
                            },
                            onOpenStatusFeed = { viewModel.selectSection(MainSection.STATUS) },
                            onOpenProfile = { viewModel.selectSection(MainSection.PROFILE) },
                            onStartVoiceCall = ::requestStartVoiceCall,
                            onAcceptRequest = viewModel::acceptFriendRequest,
                            onDeclineOrCancelRequest = viewModel::declineOrCancelFriendRequest,
                            onRemoveFriend = viewModel::removeFriend,
                            modifier = Modifier
                                .width(340.dp)
                                .fillMaxHeight()
                        )
                        VerticalDivider(color = StageBorder)
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxHeight()
                        ) {
                            when (activeSection) {
                                MainSection.STATUS -> {
                                    StatusFeedScreen(
                                        viewerUid = viewModel.uid,
                                        postsState = statusPostsState,
                                        blockedUids = blockedUids,
                                        onBackMobile = null,
                                        onCreatePost = viewModel::createStatusPost,
                                        onDeletePost = viewModel::deleteStatusPost
                                    )
                                }

                                MainSection.PROFILE -> {
                                    ProfileScreen(
                                        email = viewModel.email,
                                        profile = profile,
                                        soundSettings = soundSettings,
                                        blockedUsers = blockedUsers,
                                        onBackMobile = null,
                                        onUpdatePhoto = viewModel::updateProfilePhoto,
                                        onRemovePhoto = viewModel::removeProfilePhoto,
                                        onSaveProfile = viewModel::saveProfile,
                                        onUpdateSoundSettings = viewModel::updateSoundSettings,
                                        onPreviewSound = viewModel::previewSound,
                                        onUnblockUser = viewModel::unblockUser,
                                        onDeleteAccount = viewModel::deleteAccount,
                                        onReauthenticateAndDelete = viewModel::reauthenticateAndDelete,
                                        onSignOut = viewModel::signOut
                                    )
                                }

                                MainSection.HOME, MainSection.CHAT -> {
                                    ChatRoomScreen(
                                        viewerUid = viewModel.uid,
                                        activeChat = activeChat,
                                        friend = currentDirectFriend,
                                        messagesState = messagesState,
                                        blockedUids = blockedUids,
                                        stageAttendees = activeStageAttendees,
                                        friendUids = friendUids,
                                        isPeerTyping = isPeerTyping,
                                        callBannerMessage = callBannerMessage,
                                        uploadProgressPercent = uploadProgress,
                                        isRecordingVoiceNote = isRecordingVoiceNote,
                                        voiceRecordingSeconds = voiceRecordingSeconds,
                                        playingAudioMessageId = playingAudioMessageId,
                                        onBackMobile = null,
                                        onDismissCallBanner = viewModel::dismissCallBanner,
                                        onStartVoiceCall = ::requestStartVoiceCall,
                                        onTextChanged = viewModel::onComposerTextChanged,
                                        onSendText = viewModel::sendTextMessage,
                                        onSendImage = viewModel::sendPickedImage,
                                        onSendFile = viewModel::sendPickedFile,
                                        onOpenAttachment = viewModel::openAttachment,
                                        onStartVoiceRecord = viewModel::startVoiceNoteRecording,
                                        onCancelVoiceRecord = viewModel::cancelVoiceNoteRecording,
                                        onStopAndSendVoiceRecord = viewModel::stopAndSendVoiceNote,
                                        onToggleAudioPlayback = viewModel::toggleAudioMessagePlayback,
                                        onReportMessage = viewModel::reportMessage,
                                        onBlockUser = viewModel::blockUser
                                    )
                                }
                            }
                        }
                    }
                } else {
                    when (activeSection) {
                        MainSection.HOME -> {
                            HomeSidebarPane(
                                profile = profile,
                                friends = friends,
                                incomingRequests = incomingRequests,
                                outgoingRequests = outgoingRequests,
                                activeChat = activeChat,
                                activeSection = activeSection,
                                stageAttendeeCount = activeStageAttendees.size,
                                onOpenAddFriend = { showAddFriendDialog = true },
                                onOpenPanggungUtama = { viewModel.openPanggungUtama(navigateToChat = true) },
                                onOpenDirectChat = { friend ->
                                    viewModel.openDirectChat(friend, navigateToChat = true)
                                },
                                onOpenStatusFeed = { viewModel.selectSection(MainSection.STATUS) },
                                onOpenProfile = { viewModel.selectSection(MainSection.PROFILE) },
                                onStartVoiceCall = ::requestStartVoiceCall,
                                onAcceptRequest = viewModel::acceptFriendRequest,
                                onDeclineOrCancelRequest = viewModel::declineOrCancelFriendRequest,
                                onRemoveFriend = viewModel::removeFriend
                            )
                        }

                        MainSection.CHAT -> {
                            ChatRoomScreen(
                                viewerUid = viewModel.uid,
                                activeChat = activeChat,
                                friend = currentDirectFriend,
                                messagesState = messagesState,
                                blockedUids = blockedUids,
                                stageAttendees = activeStageAttendees,
                                friendUids = friendUids,
                                isPeerTyping = isPeerTyping,
                                callBannerMessage = callBannerMessage,
                                uploadProgressPercent = uploadProgress,
                                isRecordingVoiceNote = isRecordingVoiceNote,
                                voiceRecordingSeconds = voiceRecordingSeconds,
                                playingAudioMessageId = playingAudioMessageId,
                                onBackMobile = viewModel::navigateBackToHome,
                                onDismissCallBanner = viewModel::dismissCallBanner,
                                onStartVoiceCall = ::requestStartVoiceCall,
                                onTextChanged = viewModel::onComposerTextChanged,
                                onSendText = viewModel::sendTextMessage,
                                onSendImage = viewModel::sendPickedImage,
                                onSendFile = viewModel::sendPickedFile,
                                onOpenAttachment = viewModel::openAttachment,
                                onStartVoiceRecord = viewModel::startVoiceNoteRecording,
                                onCancelVoiceRecord = viewModel::cancelVoiceNoteRecording,
                                onStopAndSendVoiceRecord = viewModel::stopAndSendVoiceNote,
                                onToggleAudioPlayback = viewModel::toggleAudioMessagePlayback,
                                onReportMessage = viewModel::reportMessage,
                                onBlockUser = viewModel::blockUser
                            )
                        }

                        MainSection.STATUS -> {
                            StatusFeedScreen(
                                viewerUid = viewModel.uid,
                                postsState = statusPostsState,
                                blockedUids = blockedUids,
                                onBackMobile = viewModel::navigateBackToHome,
                                onCreatePost = viewModel::createStatusPost,
                                onDeletePost = viewModel::deleteStatusPost
                            )
                        }

                        MainSection.PROFILE -> {
                            ProfileScreen(
                                email = viewModel.email,
                                profile = profile,
                                soundSettings = soundSettings,
                                blockedUsers = blockedUsers,
                                onBackMobile = viewModel::navigateBackToHome,
                                onUpdatePhoto = viewModel::updateProfilePhoto,
                                onRemovePhoto = viewModel::removeProfilePhoto,
                                onSaveProfile = viewModel::saveProfile,
                                onUpdateSoundSettings = viewModel::updateSoundSettings,
                                onPreviewSound = viewModel::previewSound,
                                onUnblockUser = viewModel::unblockUser,
                                onDeleteAccount = viewModel::deleteAccount,
                                onReauthenticateAndDelete = viewModel::reauthenticateAndDelete,
                                onSignOut = viewModel::signOut
                            )
                        }
                    }
                }
            }

            if (showAddFriendDialog) {
                AddFriendDialog(
                    onDismiss = { showAddFriendDialog = false },
                    onSubmitPin = viewModel::sendFriendRequestByPin
                )
            }

            activeCall?.let { callState ->
                ActiveCallDialog(
                    callState = callState,
                    onToggleMute = viewModel::toggleCallMute,
                    onToggleSpeaker = viewModel::toggleCallSpeaker,
                    onHangup = viewModel::hangupActiveCall
                )
            }
        }
    }
}
