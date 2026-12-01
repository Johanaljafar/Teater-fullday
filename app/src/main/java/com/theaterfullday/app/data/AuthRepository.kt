package com.theaterfullday.app.data

import android.app.Activity
import android.content.Context
import android.util.Log
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential.Companion.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthRecentLoginRequiredException
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.theaterfullday.app.R
import com.theaterfullday.app.util.ChatLogic
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext

sealed interface GoogleSignInOutcome {
    data class Success(val user: FirebaseUser) : GoogleSignInOutcome
    data object Cancelled : GoogleSignInOutcome
    data class Error(val message: String) : GoogleSignInOutcome
}

class AuthRepository(
    private val context: Context,
    private val db: FirebaseFirestore
) {
    private val auth: FirebaseAuth = Firebase.auth
    private val credentialManager: CredentialManager = CredentialManager.create(context)

    fun observeAuthUser(): Flow<FirebaseUser?> = callbackFlow {
        trySend(auth.currentUser)
        val listener = FirebaseAuth.AuthStateListener { firebaseAuth ->
            trySend(firebaseAuth.currentUser)
        }
        auth.addAuthStateListener(listener)
        awaitClose { auth.removeAuthStateListener(listener) }
    }

    fun currentUser(): FirebaseUser? = auth.currentUser

    private tailrec fun Context.findActivity(): Activity? = when (this) {
        is Activity -> this
        is android.content.ContextWrapper -> baseContext?.findActivity()
        else -> null
    }

    suspend fun attemptAutoSignIn(activityContext: Context): Result<FirebaseUser?> {
        auth.currentUser?.let { return Result.success(it) }
        val activity = activityContext.findActivity() ?: return Result.success(null)
        val clientId = runCatching { context.getString(R.string.default_web_client_id) }
            .getOrNull()
            ?.takeIf { it.isNotBlank() }
            ?: return Result.success(null)

        val googleIdOption = GetGoogleIdOption.Builder()
            .setFilterByAuthorizedAccounts(true)
            .setServerClientId(clientId)
            .setAutoSelectEnabled(true)
            .build()

        val request = GetCredentialRequest.Builder()
            .addCredentialOption(googleIdOption)
            .build()

        return try {
            val response = credentialManager.getCredential(activity, request)
            val cred = response.credential
            if (cred is CustomCredential && cred.type == TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                val token = GoogleIdTokenCredential.createFrom(cred.data).idToken
                val authResult = auth.signInWithCredential(
                    GoogleAuthProvider.getCredential(token, null)
                ).await()
                Result.success(authResult.user)
            } else {
                Result.success(null)
            }
        } catch (_: NoCredentialException) {
            Result.success(null)
        } catch (_: GetCredentialCancellationException) {
            Result.success(null)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.d("Auth", "Silent auto sign-in unavailable: ${e.message}")
            Result.success(null)
        }
    }

    suspend fun signInWithGoogle(activityContext: Context): GoogleSignInOutcome {
        val clientId = try {
            context.getString(R.string.default_web_client_id)
        } catch (_: Exception) {
            return GoogleSignInOutcome.Error(
                "Konfigurasi Google Sign-In tidak ditemukan (default_web_client_id)."
            )
        }

        val signInOption = GetSignInWithGoogleOption.Builder(serverClientId = clientId).build()
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(signInOption)
            .build()

        return try {
            val credContext = activityContext.findActivity() ?: activityContext
            val cred = credentialManager.getCredential(credContext, request).credential
            if (cred is CustomCredential && cred.type == TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                val token = GoogleIdTokenCredential.createFrom(cred.data).idToken
                val result = auth.signInWithCredential(
                    GoogleAuthProvider.getCredential(token, null)
                ).await()
                val user = result.user
                    ?: return GoogleSignInOutcome.Error("Gagal memperoleh sesi akun Google.")
                GoogleSignInOutcome.Success(user)
            } else {
                GoogleSignInOutcome.Error("Tipe kredensial Google tidak dikenali.")
            }
        } catch (e: GetCredentialCancellationException) {
            Log.w("Auth", "Google Sign-In flow cancelled or dismissed: ${e.message}", e)
            GoogleSignInOutcome.Cancelled
        } catch (_: NoCredentialException) {
            GoogleSignInOutcome.Error(
                "Tidak ada akun Google yang tersedia di perangkat. Tambahkan akun Google di Pengaturan lalu coba lagi."
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e("Auth", "Google Sign-In failed", e)
            GoogleSignInOutcome.Error(
                e.localizedMessage?.takeIf { it.isNotBlank() }
                    ?: "Gagal masuk dengan Google. Pastikan koneksi internet & Google Play Services aktif."
            )
        }
    }

    suspend fun signOut(uid: String?) {
        withContext(NonCancellable) {
            if (!uid.isNullOrBlank()) {
                runCatching {
                    db.collection("users").document(uid).update(
                        mapOf(
                            "online" to false,
                            "lastSeen" to FieldValue.serverTimestamp()
                        )
                    ).await()
                }
                runCatching {
                    db.collection("chats").document(ChatLogic.PANGGUNG_UTAMA_ID)
                        .collection("presence").document(uid)
                        .update(
                            mapOf(
                                "online" to false,
                                "lastActiveAt" to FieldValue.serverTimestamp()
                            )
                        ).await()
                }
            }
            try {
                credentialManager.clearCredentialState(ClearCredentialStateRequest())
            } catch (e: Exception) {
                Log.w("Auth", "Failed to clear credential state: ${e.message}")
            } finally {
                auth.signOut()
            }
        }
    }

    suspend fun reauthenticateWithGoogle(activityContext: Context): GoogleSignInOutcome {
        val user = auth.currentUser
            ?: return GoogleSignInOutcome.Error("Sesi pengguna tidak aktif.")
        val clientId = try {
            context.getString(R.string.default_web_client_id)
        } catch (_: Exception) {
            return GoogleSignInOutcome.Error("Konfigurasi Google Sign-In tidak ditemukan.")
        }

        val signInOption = GetSignInWithGoogleOption.Builder(serverClientId = clientId).build()
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(signInOption)
            .build()

        return try {
            val credContext = activityContext.findActivity() ?: activityContext
            val cred = credentialManager.getCredential(credContext, request).credential
            if (cred is CustomCredential && cred.type == TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                val token = GoogleIdTokenCredential.createFrom(cred.data).idToken
                user.reauthenticate(GoogleAuthProvider.getCredential(token, null)).await()
                runCatching { user.reload().await() }
                GoogleSignInOutcome.Success(user)
            } else {
                GoogleSignInOutcome.Error("Tipe kredensial verifikasi tidak dikenali.")
            }
        } catch (e: GetCredentialCancellationException) {
            Log.w("Auth", "Reauth cancelled: ${e.message}", e)
            GoogleSignInOutcome.Cancelled
        } catch (_: NoCredentialException) {
            GoogleSignInOutcome.Error("Akun Google tidak tersedia untuk verifikasi ulang.")
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e("Auth", "Reauthentication failed", e)
            GoogleSignInOutcome.Error(e.localizedMessage ?: "Verifikasi ulang Google gagal.")
        }
    }

    suspend fun deleteAccountAndData(
        pin: String?,
        skipRecentLoginPrecheck: Boolean = false
    ): Result<Unit> {
        val user = auth.currentUser
            ?: return Result.failure(IllegalStateException("Pengguna belum masuk."))

        if (!skipRecentLoginPrecheck) {
            val lastSignInMs = user.metadata?.lastSignInTimestamp ?: 0L
            if (lastSignInMs <= 0L || System.currentTimeMillis() - lastSignInMs > 3 * 60 * 1000L) {
                return Result.failure(IllegalStateException("REQUIRES_RECENT_LOGIN"))
            }
        }

        val uid = user.uid
        return try {
            withContext(NonCancellable) {
                for (subCol in listOf("friends", "blocked")) {
                    val subPath = "users/$uid/$subCol"
                    try {
                        val snap = db.collection("users").document(uid)
                            .collection(subCol).get().await()
                        for (chunk in snap.documents.chunked(400)) {
                            val batch = db.batch()
                            chunk.forEach { batch.delete(it.reference) }
                            batch.commit().await()
                        }
                    } catch (e: Exception) {
                        handleFirestoreError(e, OperationType.DELETE, subPath)
                        throw e
                    }
                }

                for (field in listOf("fromUid", "toUid")) {
                    runCatching {
                        val snap = db.collection("friendRequests")
                            .whereEqualTo(field, uid).get().await()
                        for (chunk in snap.documents.chunked(400)) {
                            val batch = db.batch()
                            chunk.forEach { batch.delete(it.reference) }
                            batch.commit().await()
                        }
                    }
                }

                runCatching {
                    val statusSnap = db.collection("statusPosts")
                        .whereEqualTo("uid", uid).get().await()
                    for (chunk in statusSnap.documents.chunked(400)) {
                        val batch = db.batch()
                        chunk.forEach { batch.delete(it.reference) }
                        batch.commit().await()
                    }
                }

                runCatching {
                    db.collection("chats").document(ChatLogic.PANGGUNG_UTAMA_ID)
                        .collection("presence").document(uid).delete().await()
                }
                runCatching {
                    db.collection("users").document(uid)
                        .collection("private").document("info").delete().await()
                }
                if (!pin.isNullOrBlank() && ChatLogic.isValidPin(pin)) {
                    val cleanPin = ChatLogic.normalizePin(pin)
                    runCatching {
                        db.collection("pins").document(cleanPin).delete().await()
                    }
                }

                try {
                    db.collection("users").document(uid).delete().await()
                } catch (e: Exception) {
                    handleFirestoreError(e, OperationType.DELETE, "users/$uid")
                    throw e
                }

                try {
                    user.delete().await()
                } catch (_: FirebaseAuthRecentLoginRequiredException) {
                    throw IllegalStateException("REQUIRES_RECENT_LOGIN")
                }

                runCatching {
                    credentialManager.clearCredentialState(ClearCredentialStateRequest())
                }
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}
