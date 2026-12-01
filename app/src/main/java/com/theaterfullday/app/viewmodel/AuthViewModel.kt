package com.theaterfullday.app.viewmodel

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.google.firebase.auth.FirebaseUser
import com.theaterfullday.app.data.AuthRepository
import com.theaterfullday.app.data.ChatRepository
import com.theaterfullday.app.data.GoogleSignInOutcome
import com.theaterfullday.app.data.friendlyFirestoreMessage
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

sealed interface AuthSessionState {
    data object Loading : AuthSessionState
    data object Unauthenticated : AuthSessionState
    data class Authenticated(val user: FirebaseUser) : AuthSessionState
}

data class AuthUiState(
    val session: AuthSessionState = AuthSessionState.Loading,
    val isSigningIn: Boolean = false,
    val errorMessage: String? = null,
    val isEnsuringProfile: Boolean = false
)

class AuthViewModel(
    private val authRepository: AuthRepository,
    private val chatRepository: ChatRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow(AuthUiState())
    val uiState: StateFlow<AuthUiState> = _uiState.asStateFlow()

    private var autoSignInAttempted = false

    init {
        viewModelScope.launch {
            authRepository.observeAuthUser().collectLatest { user ->
                if (user == null) {
                    _uiState.update {
                        it.copy(
                            session = AuthSessionState.Unauthenticated,
                            isEnsuringProfile = false
                        )
                    }
                } else {
                    _uiState.update {
                        it.copy(
                            session = AuthSessionState.Authenticated(user),
                            isEnsuringProfile = true,
                            errorMessage = null
                        )
                    }
                    chatRepository.ensureUserProfileAndPin(user)
                        .onFailure { err ->
                            _uiState.update {
                                it.copy(
                                    errorMessage = friendlyFirestoreMessage(
                                        err,
                                        "Gagal menyiapkan profil akun Anda."
                                    )
                                )
                            }
                        }
                    _uiState.update { it.copy(isEnsuringProfile = false) }
                }
            }
        }
    }

    fun attemptAutoSignInIfNeeded(activityContext: Context) {
        if (autoSignInAttempted || authRepository.currentUser() != null) return
        autoSignInAttempted = true
        viewModelScope.launch {
            authRepository.attemptAutoSignIn(activityContext)
        }
    }

    fun onGoogleSignInClick(activityContext: Context) {
        if (_uiState.value.isSigningIn) return
        viewModelScope.launch {
            _uiState.update { it.copy(isSigningIn = true, errorMessage = null) }
            when (val outcome = authRepository.signInWithGoogle(activityContext)) {
                is GoogleSignInOutcome.Success -> {
                    _uiState.update { it.copy(isSigningIn = false, errorMessage = null) }
                }
                is GoogleSignInOutcome.Cancelled -> {
                    _uiState.update { it.copy(isSigningIn = false) }
                }
                is GoogleSignInOutcome.Error -> {
                    _uiState.update {
                        it.copy(isSigningIn = false, errorMessage = outcome.message)
                    }
                }
            }
        }
    }

    fun retryEnsureProfile() {
        val user = authRepository.currentUser() ?: return
        if (_uiState.value.isEnsuringProfile) return
        viewModelScope.launch {
            _uiState.update { it.copy(isEnsuringProfile = true, errorMessage = null) }
            chatRepository.ensureUserProfileAndPin(user)
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            errorMessage = friendlyFirestoreMessage(
                                err,
                                "Gagal menyiapkan profil akun Anda."
                            )
                        )
                    }
                }
            _uiState.update { it.copy(isEnsuringProfile = false) }
        }
    }

    fun clearError() {
        _uiState.update { it.copy(errorMessage = null) }
    }

    fun signOut() {
        val uid = authRepository.currentUser()?.uid
        viewModelScope.launch {
            authRepository.signOut(uid)
        }
    }

    class Factory(
        private val authRepository: AuthRepository,
        private val chatRepository: ChatRepository
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T =
            AuthViewModel(authRepository, chatRepository) as T
    }
}
