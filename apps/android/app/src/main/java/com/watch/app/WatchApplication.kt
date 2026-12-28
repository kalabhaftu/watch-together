package com.watch.app

import android.app.Application
import coil.ImageLoader
import coil.ImageLoaderFactory
import com.watch.app.core.network.EncryptedCookieJar
import com.watch.app.core.network.ServerConfigStore
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.network.WatchSseClient
import com.watch.app.core.offline.MessageOutboxStore
import com.watch.app.feature.account.AccountRepository
import com.watch.app.feature.auth.AuthRepository
import com.watch.app.feature.auth.SessionProfileStore
import com.watch.app.feature.chat.RoomChatRepository
import com.watch.app.feature.discover.DiscoverRepository
import com.watch.app.feature.home.HomeRepository
import com.watch.app.feature.library.MediaLibraryRepository
import com.watch.app.feature.notifications.NotificationsRepository
import com.watch.app.feature.notifications.push.PushSignOut
import com.watch.app.feature.notifications.push.WatchFirebase
import com.watch.app.feature.rooms.RoomQueueRepository
import com.watch.app.feature.rooms.QueueSuggestionsRepository
import com.watch.app.feature.rooms.RoomsRepository
import com.watch.app.feature.social.DirectMessagesRepository
import com.watch.app.feature.social.FriendsRepository

class WatchApplication : Application(), ImageLoaderFactory {
    lateinit var graph: AppGraph
        private set

    override fun onCreate() {
        super.onCreate()
        graph = AppGraph(this)
        WatchFirebase.initialize(this)
    }

    override fun newImageLoader(): ImageLoader {
        return ImageLoader.Builder(this)
            .okHttpClient(graph.httpClient.okHttp)
            .crossfade(true)
            .build()
    }
}

class AppGraph(app: Application) {
    val serverConfig = ServerConfigStore()
    val cookieJar = EncryptedCookieJar(app)
    val httpClient = WatchHttpClient(serverConfig, cookieJar)
    val sseClient = WatchSseClient(httpClient)
    val outboxStore = MessageOutboxStore(app)

    val pushSignOut = PushSignOut(app, httpClient)
    val authRepository = AuthRepository(httpClient, SessionProfileStore(app), pushSignOut)
    val homeRepository = HomeRepository(httpClient)
    val discoverRepository = DiscoverRepository(httpClient)
    val roomsRepository = RoomsRepository(httpClient)
    val roomQueueRepository = RoomQueueRepository(httpClient)
    val queueSuggestionsRepository = QueueSuggestionsRepository(httpClient)
    val roomChatRepository = RoomChatRepository(httpClient)
    val friendsRepository = FriendsRepository(httpClient)
    val directMessagesRepository = DirectMessagesRepository(httpClient, sseClient)
    val mediaLibraryRepository = MediaLibraryRepository(httpClient)
    val notificationsRepository = NotificationsRepository(httpClient)
    val accountRepository = AccountRepository(httpClient, outboxStore)
}
