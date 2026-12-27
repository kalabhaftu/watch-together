package com.watch.app.feature.shell

import com.watch.app.core.network.rememberAndroidNetworkSnapshot
import com.watch.app.core.design.WatchColors

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.NavigationRailItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.adaptive.currentWindowAdaptiveInfo
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.window.core.layout.WindowSizeClass
import com.watch.app.core.contracts.PublicUser
import com.watch.app.core.design.WatchAvatar
import com.watch.app.core.design.WatchBrandLockup
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchTokens
import kotlinx.coroutines.launch

private data class NavItem(
    val label: String,
    val icon: ImageVector,
    val route: WatchRoute,
    val badgeCount: Int = 0,
)

@Composable
fun WatchAppShell(
    currentRoute: WatchRoute,
    currentUser: PublicUser?,
    avatarUrl: String?,
    unreadNotifications: Int,
    onNavigate: (WatchRoute) -> Unit,
    content: @Composable (Modifier) -> Unit,
) {
    val isImmersiveRoute = currentRoute is WatchRoute.RoomDetail ||
        currentRoute is WatchRoute.GuestRoom || currentRoute is WatchRoute.PrivateMedia
    if (isImmersiveRoute) {
        content(Modifier.fillMaxSize())
        return
    }

    val adaptiveInfo = currentWindowAdaptiveInfo()
    val useRail = adaptiveInfo.windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_MEDIUM_LOWER_BOUND)
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    var showCommandSearch by remember { mutableStateOf(false) }

    val bottomTabs = listOf(
        NavItem("Home", WatchIcons.Home01, WatchRoute.Home),
        NavItem("Discover", WatchIcons.Compass, WatchRoute.Discover),
        NavItem("Rooms", WatchIcons.MeetingRoom, WatchRoute.Rooms()),
        NavItem("Messages", WatchIcons.Message01, WatchRoute.Messages()),
    )

    val drawerSections = listOf(
        "Browse" to listOf(
            NavItem("Home", WatchIcons.Home01, WatchRoute.Home),
            NavItem("Discover", WatchIcons.Compass, WatchRoute.Discover),
            NavItem("Rooms", WatchIcons.MeetingRoom, WatchRoute.Rooms()),
            NavItem("Queue suggestions", WatchIcons.Message01, WatchRoute.QueueSuggestions()),
            NavItem("Screenings", WatchIcons.TimeQuarter, WatchRoute.Screenings()),
        ),
        "Community" to listOf(
            NavItem("Friends", WatchIcons.UserGroup, WatchRoute.Friends),
            NavItem("Messages", WatchIcons.Message01, WatchRoute.Messages()),
            NavItem("Notifications", WatchIcons.Notification02, WatchRoute.Notifications, unreadNotifications),
        ),
        "Your library" to listOf(
            NavItem("Media library", WatchIcons.FolderVideo, WatchRoute.MediaLibrary),
            NavItem("Watchlist", WatchIcons.Bookmark01, WatchRoute.Watchlist),
            NavItem("History", WatchIcons.TimeQuarter, WatchRoute.WatchHistory),
            NavItem("Settings", WatchIcons.Settings01, WatchRoute.Account),
        ),
        "Info" to listOf(
            NavItem("Help", WatchIcons.InformationCircle, WatchRoute.Help),
            NavItem("Connection", WatchIcons.Wifi01, WatchRoute.Connection),
            NavItem("Terms", WatchIcons.InformationCircle, WatchRoute.Terms),
            NavItem("Privacy", WatchIcons.SecurityCheck, WatchRoute.Privacy),
        ),
    )

    ModalNavigationDrawer(
        drawerState = drawerState,
        scrimColor = Color.Black.copy(alpha = 0.72f),
        drawerContent = {
            ModalDrawerSheet(
                drawerContainerColor = WatchTokens.colorSurface,
                drawerContentColor = WatchTokens.colorTextPrimary,
                modifier = Modifier.width(300.dp),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxHeight()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 12.dp, vertical = 16.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        WatchBrandLockup(iconSize = 28.dp)
                        IconButton(onClick = { scope.launch { drawerState.close() } }) {
                            WatchIcon(WatchIcons.Cancel01, "Close navigation")
                        }
                    }

                    drawerSections.forEach { (sectionTitle, items) ->
                        Spacer(Modifier.height(14.dp))
                        Text(
                            text = sectionTitle,
                            style = MaterialTheme.typography.labelMedium,
                            color = WatchColors.textMuted,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp),
                        )
                        items.forEach { item ->
                            val selected = isRouteSelected(currentRoute, item.route)
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(if (selected) Color(0xFF222222) else Color.Transparent)
                                    .clickable {
                                        scope.launch { drawerState.close() }
                                        onNavigate(item.route)
                                    }
                                    .padding(horizontal = 12.dp, vertical = 11.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                WatchIcon(
                                    icon = item.icon,
                                    contentDescription = null,
                                    size = 20.dp,
                                    tint = if (selected) WatchTokens.colorTextPrimary else WatchColors.textSecondary,
                                )
                                Text(
                                    text = item.label,
                                    color = if (selected) WatchTokens.colorTextPrimary else WatchColors.textSecondary,
                                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                    modifier = Modifier.weight(1f),
                                )
                                if (item.badgeCount > 0) {
                                    Surface(
                                        shape = CircleShape,
                                        color = WatchTokens.colorAction,
                                    ) {
                                        Text(
                                            text = if (item.badgeCount > 99) "99+" else item.badgeCount.toString(),
                                            color = WatchTokens.colorActionText,
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold,
                                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        },
    ) {
        Scaffold(
            containerColor = WatchTokens.colorBackground,
            contentWindowInsets = WindowInsets(0, 0, 0, 0),
            topBar = {
                WatchTopBar(
                    showBrand = !useRail,
                    currentUser = currentUser,
                    avatarUrl = avatarUrl,
                    onOpenSearch = { showCommandSearch = true },
                    onOpenConnection = { onNavigate(WatchRoute.Connection) },
                    onOpenAccount = { onNavigate(WatchRoute.Account) },
                )
            },
            bottomBar = {
                if (!useRail) {
                    WatchBottomBar(
                        currentRoute = currentRoute,
                        items = bottomTabs,
                        onNavigate = onNavigate,
                        onOpenMenu = { scope.launch { drawerState.open() } },
                    )
                }
            },
        ) { innerPadding ->
            Row(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
                if (useRail) {
                    WatchNavRail(
                        currentRoute = currentRoute,
                        unreadNotifications = unreadNotifications,
                        onNavigate = onNavigate,
                        onOpenMenu = { scope.launch { drawerState.open() } },
                    )
                }
                content(Modifier.weight(1f).fillMaxHeight())
            }
        }
    }

    if (showCommandSearch) {
        CommandSearchSheet(
            onDismiss = { showCommandSearch = false },
            onNavigate = onNavigate,
        )
    }
}

@Composable
private fun WatchTopBar(
    showBrand: Boolean,
    currentUser: PublicUser?,
    avatarUrl: String?,
    onOpenSearch: () -> Unit,
    onOpenConnection: () -> Unit,
    onOpenAccount: () -> Unit,
) {
    val net = rememberAndroidNetworkSnapshot()
    val wifiIcon = when {
        !net.online -> WatchIcons.WifiOff01
        net.transport == "Wi-Fi" || net.transport == "Ethernet" -> WatchIcons.WifiHigh
        else -> WatchIcons.WifiMediumSignal
    }

    Surface(color = WatchTokens.colorBackground) {
        Row(
            modifier = Modifier
                .fillMaxWidth()

                .height(60.dp)
                .padding(horizontal = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            if (showBrand) {
                WatchBrandLockup(iconSize = 26.dp)
            } else {
                Spacer(Modifier.width(1.dp))
            }
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                IconButton(onClick = onOpenSearch) {
                    WatchIcon(WatchIcons.Search01, "Search Watch", size = 20.dp)
                }
                IconButton(onClick = onOpenConnection) {
                    WatchIcon(
                        icon = wifiIcon,
                        contentDescription = "Connection status: ${net.transport}",
                        size = 20.dp,
                        tint = if (net.online) WatchTokens.colorSuccess else WatchTokens.colorError,
                    )
                }
                IconButton(onClick = onOpenAccount) {
                    WatchAvatar(
                        displayName = currentUser?.profile?.displayName ?: "Account",
                        photoUrl = avatarUrl,
                        size = 30.dp,
                    )
                }
            }
        }
    }
}

@Composable
private fun WatchBottomBar(
    currentRoute: WatchRoute,
    items: List<NavItem>,
    onNavigate: (WatchRoute) -> Unit,
    onOpenMenu: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(WatchTokens.colorSurface)
            .navigationBarsPadding(),
    ) {
        HorizontalDivider(color = WatchTokens.colorBorder, thickness = 1.dp)
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
        ) {
            items.forEach { item ->
                val selected = isRouteSelected(currentRoute, item.route)
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(8.dp))
                        .clickable { onNavigate(item.route) }
                        .padding(vertical = 8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    WatchIcon(
                        icon = item.icon,
                        contentDescription = item.label,
                        size = 21.dp,
                        tint = if (selected) WatchTokens.colorTextPrimary else WatchColors.textSecondary,
                    )
                    Text(
                        text = item.label,
                        fontSize = 11.sp,
                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                        color = if (selected) WatchTokens.colorTextPrimary else WatchColors.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            Column(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(8.dp))
                    .clickable(onClick = onOpenMenu)
                    .padding(vertical = 8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                WatchIcon(
                    icon = WatchIcons.Menu01,
                    contentDescription = "Menu",
                    size = 21.dp,
                    tint = WatchColors.textSecondary,
                )
                Text(
                    text = "Menu",
                    fontSize = 11.sp,
                    color = WatchColors.textSecondary,
                    maxLines = 1,
                )
            }
        }
    }
}

@Composable
private fun WatchNavRail(
    currentRoute: WatchRoute,
    unreadNotifications: Int,
    onNavigate: (WatchRoute) -> Unit,
    onOpenMenu: () -> Unit,
) {
    val railItems = listOf(
        NavItem("Home", WatchIcons.Home01, WatchRoute.Home),
        NavItem("Discover", WatchIcons.Compass, WatchRoute.Discover),
        NavItem("Rooms", WatchIcons.MeetingRoom, WatchRoute.Rooms()),
        NavItem("Friends", WatchIcons.UserGroup, WatchRoute.Friends),
        NavItem("Messages", WatchIcons.Message01, WatchRoute.Messages()),
        NavItem("Alerts", WatchIcons.Notification02, WatchRoute.Notifications, unreadNotifications),
        NavItem("Library", WatchIcons.FolderVideo, WatchRoute.MediaLibrary),
    )

    Row(modifier = Modifier.fillMaxHeight()) {
        NavigationRail(
            containerColor = WatchTokens.colorSurface,
            contentColor = WatchTokens.colorTextPrimary,
            header = {
                IconButton(onClick = onOpenMenu, modifier = Modifier.padding(top = 8.dp)) {
                    WatchIcon(WatchIcons.WatchMark, "Open menu", size = 26.dp)
                }
            },
        ) {
            railItems.forEach { item ->
                val selected = isRouteSelected(currentRoute, item.route)
                NavigationRailItem(
                    selected = selected,
                    onClick = { onNavigate(item.route) },
                    icon = { WatchIcon(item.icon, item.label, size = 20.dp) },
                    label = { Text(item.label, maxLines = 1, fontSize = 11.sp) },
                    colors = NavigationRailItemDefaults.colors(
                        selectedIconColor = WatchTokens.colorTextPrimary,
                        selectedTextColor = WatchTokens.colorTextPrimary,
                        indicatorColor = Color(0xFF222222),
                        unselectedIconColor = WatchColors.textSecondary,
                        unselectedTextColor = WatchColors.textSecondary,
                    ),
                )
            }
        }
        Box(modifier = Modifier.width(1.dp).fillMaxHeight().background(WatchTokens.colorBorder))
    }
}

private fun isRouteSelected(current: WatchRoute, candidate: WatchRoute): Boolean = when {
    current is WatchRoute.Home && candidate is WatchRoute.Home -> true
    current is WatchRoute.Discover && candidate is WatchRoute.Discover -> true
    current is WatchRoute.Rooms && candidate is WatchRoute.Rooms -> true
    current is WatchRoute.Messages && candidate is WatchRoute.Messages -> true
    current is WatchRoute.Friends && candidate is WatchRoute.Friends -> true
    current is WatchRoute.Notifications && candidate is WatchRoute.Notifications -> true
    current is WatchRoute.MediaLibrary && candidate is WatchRoute.MediaLibrary -> true
    current is WatchRoute.MediaProcessing && candidate is WatchRoute.MediaLibrary -> true
    current is WatchRoute.Watchlist && candidate is WatchRoute.Watchlist -> true
    current is WatchRoute.WatchHistory && candidate is WatchRoute.WatchHistory -> true
    current is WatchRoute.Account && candidate is WatchRoute.Account -> true
    else -> false
}
