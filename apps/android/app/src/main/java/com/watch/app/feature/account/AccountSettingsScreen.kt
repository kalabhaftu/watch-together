package com.watch.app.feature.account

import com.watch.app.core.design.WatchColors

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import coil.annotation.ExperimentalCoilApi
import coil.imageLoader
import coil.memory.MemoryCache
import com.watch.app.BuildConfig
import com.watch.app.core.contracts.AccountSession
import com.watch.app.core.contracts.AccountSettings
import com.watch.app.core.contracts.PublicUser
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.ServerConfigStore
import com.watch.app.feature.tours.TourReplaySettings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@OptIn(ExperimentalCoilApi::class)
@Composable
fun AccountSettingsScreen(
    user: PublicUser,
    initialSettings: AccountSettings?,
    repository: AccountRepository,
    serverConfig: ServerConfigStore,
    onViewerUpdated: () -> Unit,
    onSignedOut: () -> Unit,
    onOpenHelp: () -> Unit,
    onOpenDiagnostics: () -> Unit,
    onReplayHome: () -> Unit,
    onReplayRoom: (String?) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var displayName by remember(user.id, user.profile.displayName) { mutableStateOf(user.profile.displayName) }
    var username by remember(user.id, user.profile.username) { mutableStateOf(user.profile.username) }
    var settings by remember(user.id) { mutableStateOf(initialSettings ?: AccountSettings()) }
    var customStatus by remember(user.id, initialSettings?.customStatus) {
        mutableStateOf(initialSettings?.customStatus.orEmpty())
    }
    var sessions by remember { mutableStateOf<List<AccountSession>>(emptyList()) }
    var photoUrl by remember { mutableStateOf<String?>(null) }
    var photoRevision by remember { mutableIntStateOf(0) }
    var pendingExportJson by remember { mutableStateOf<String?>(null) }
    var currentOrigin by remember { mutableStateOf(BuildConfig.DEFAULT_API_ORIGIN) }

    var busy by remember { mutableStateOf(false) }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    var showGuestUpgrade by remember { mutableStateOf(false) }
    var confirmClearGuest by remember { mutableStateOf(false) }
    var showEmailChange by remember { mutableStateOf(false) }
    var showDeleteAccount by remember { mutableStateOf(false) }
    var showServerDialog by remember { mutableStateOf(false) }

    LaunchedEffect(user.id) {
        currentOrigin = serverConfig.currentOrigin()
        photoUrl = repository.profilePhotoUrl(user.id)
        runCatching { repository.getSettings() }.onSuccess { loaded ->
            settings = loaded
            customStatus = loaded.customStatus.orEmpty()
        }
        if (!user.isGuest) {
            runCatching { repository.listSessions() }.onSuccess { sessions = it.sessions }
        }
    }

    fun clearPhotoCache() {
        val url = photoUrl ?: return
        context.imageLoader.memoryCache?.remove(MemoryCache.Key(url))
        context.imageLoader.diskCache?.remove(url)
        photoRevision += 1
    }

    fun runAction(successMessage: String? = null, block: suspend () -> Unit) {
        scope.launch {
            busy = true
            try {
                block()
                if (successMessage != null) {
                    banner = successMessage
                    bannerError = false
                }
            } catch (e: ApiException) {
                banner = e.message
                bannerError = true
            } catch (t: Throwable) {
                banner = t.message ?: "Action failed."
                bannerError = true
            } finally {
                busy = false
            }
        }
    }

    val photoPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        runAction("Profile photo updated.") {
            repository.uploadProfilePhoto(context, uri)
            clearPhotoCache()
            onViewerUpdated()
        }
    }

    val exportDocumentLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("application/json"),
    ) { targetUri: Uri? ->
        val jsonContent = pendingExportJson
        pendingExportJson = null
        if (targetUri == null || jsonContent == null) return@rememberLauncherForActivityResult
        runAction("Account export saved.") {
            withContext(Dispatchers.IO) {
                context.contentResolver.openOutputStream(targetUri)?.use { out ->
                    out.write(jsonContent.toByteArray(Charsets.UTF_8))
                    out.flush()
                } ?: throw IllegalStateException("Unable to write export file.")
            }
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        item { Text("Account settings", style = MaterialTheme.typography.headlineLarge) }

        if (banner != null) {
            item { WatchBanner(message = banner!!, isError = bannerError) }
        }

        if (user.isGuest) {
            item {
                GuestAccountBanner(
                    onUpgrade = { showGuestUpgrade = true },
                    onClear = { confirmClearGuest = true },
                )
            }
        }

        item {
            ProfileSettingsCard(
                user = user,
                photoUrl = photoUrl,
                photoRevision = photoRevision,
                displayName = displayName,
                username = username,
                busy = busy,
                onDisplayNameChange = { displayName = it },
                onUsernameChange = { username = it },
                onPickPhoto = { photoPicker.launch(arrayOf("image/*")) },
                onRemovePhoto = {
                    runAction("Profile photo removed.") {
                        repository.removeProfilePhoto()
                        clearPhotoCache()
                        onViewerUpdated()
                    }
                },
                onSaveProfile = {
                    runAction("Profile updated.") {
                        repository.updateProfile(username = username, displayName = displayName)
                        onViewerUpdated()
                    }
                },
            )
        }

        item {
            PresenceSettingsCard(
                settings = settings,
                customStatus = customStatus,
                busy = busy,
                onTogglePresence = { next ->
                    runAction { settings = repository.updateSettings(showPresenceToFriends = next) }
                },
                onCustomStatusChange = { customStatus = it },
                onSaveStatus = {
                    runAction("Status updated.") {
                        settings = repository.updateSettings(customStatus = customStatus)
                        customStatus = settings.customStatus.orEmpty()
                    }
                },
                onClearStatus = {
                    runAction("Status cleared.") {
                        settings = repository.updateSettings(clearCustomStatus = true)
                        customStatus = ""
                    }
                },
            )
        }

        item { TourReplaySettings(user.id, onReplayHome, onReplayRoom) }

        item {
            PlaybackSettingsCard(
                settings = settings,
                busy = busy,
                onSelectDataSaver = { mode ->
                    runAction { settings = repository.updateSettings(dataSaverMode = mode) }
                },
                onSelectYouTubeMode = { mode ->
                    runAction { settings = repository.updateSettings(youtubeControlsMode = mode) }
                },
            )
        }

        if (!user.isGuest) {
            item {
                SecuritySessionsCard(
                    email = user.email,
                    sessions = sessions,
                    onChangeEmail = { showEmailChange = true },
                    onRevokeSession = { id ->
                        runAction {
                            repository.revokeSession(id)
                            sessions = sessions.filterNot { it.id == id }
                        }
                    },
                    onRevokeOthers = {
                        runAction("Other sessions signed out.") {
                            repository.revokeOtherSessions()
                            sessions = sessions.filter { it.isCurrent }
                        }
                    },
                )
            }
        }

        item {
            AccountDataCard(
                isGuest = user.isGuest,
                busy = busy,
                onExportJson = {
                    runAction {
                        pendingExportJson = repository.exportAccountJson()
                        exportDocumentLauncher.launch("watch-account-export-v6.json")
                    }
                },
                onSignOut = onSignedOut,
                onDeleteAccount = { showDeleteAccount = true },
            )
        }

        item {
            SupportToolsCard(
                currentOrigin = currentOrigin,
                onOpenServerDialog = { showServerDialog = true },
                onOpenHelp = onOpenHelp,
                onOpenDiagnostics = onOpenDiagnostics,
            )
        }
    }

    if (showGuestUpgrade) {
        GuestUpgradeDialog(
            busy = busy,
            onDismiss = { showGuestUpgrade = false },
            onUpgrade = { email, password ->
                runAction("Account upgraded. Check your inbox to verify your email.") {
                    repository.upgradeGuest(email, password)
                    showGuestUpgrade = false
                    onViewerUpdated()
                }
            },
        )
    }

    if (confirmClearGuest) {
        AlertDialog(
            onDismissRequest = { confirmClearGuest = false },
            containerColor = WatchTokens.colorSurface,
            title = { Text("Clear guest account?") },
            text = { Text("This permanently deletes your temporary guest session and local outbox.") },
            confirmButton = {
                WatchDangerButton(
                    text = "Clear guest",
                    busy = busy,
                    onClick = {
                        runAction {
                            repository.clearGuest(user.id)
                            confirmClearGuest = false
                            onSignedOut()
                        }
                    },
                )
            },
            dismissButton = {
                TextButton(onClick = { confirmClearGuest = false }) {
                    Text("Cancel", color = WatchColors.textSecondary)
                }
            },
        )
    }

    if (showEmailChange) {
        EmailChangeDialog(
            busy = busy,
            onDismiss = { showEmailChange = false },
            onRequestChange = { newEmail, currentPwd ->
                runAction {
                    val res = repository.requestEmailChange(newEmail, currentPwd)
                    banner = res.message.ifBlank { "Confirmation sent if the address is available." }
                    bannerError = false
                }
            },
            onConfirmToken = { token ->
                runAction("Email address updated.") {
                    repository.confirmEmailChange(token)
                    showEmailChange = false
                    onSignedOut()
                }
            },
        )
    }

    if (showDeleteAccount) {
        DeleteAccountDialog(
            busy = busy,
            onDismiss = { showDeleteAccount = false },
            onDelete = { currentPassword ->
                runAction {
                    repository.deleteAccount(user.id, currentPassword)
                    showDeleteAccount = false
                    onSignedOut()
                }
            },
        )
    }

    if (showServerDialog) {
        DebugServerUrlDialog(
            currentOrigin = currentOrigin,
            onDismiss = { showServerDialog = false },
            onSave = { raw ->
                scope.launch {
                    serverConfig.setOrigin(raw).onSuccess { saved ->
                        currentOrigin = saved
                        showServerDialog = false
                        banner = "Server URL set to $saved"
                        bannerError = false
                        onViewerUpdated()
                    }.onFailure { err ->
                        banner = err.message ?: "Invalid server URL."
                        bannerError = true
                    }
                }
            },
            onReset = {
                scope.launch {
                    currentOrigin = serverConfig.resetToDefault()
                    showServerDialog = false
                    banner = "Server URL reset to $currentOrigin"
                    bannerError = false
                    onViewerUpdated()
                }
            },
        )
    }
}
