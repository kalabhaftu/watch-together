package com.watch.app.feature.notifications.push

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class WatchMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        PushWork.enqueueRegistration(applicationContext)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        // Push contains no account content. Fetch only through the current authenticated session.
        if (message.data["type"] == "notification") PushWork.enqueueRefresh(applicationContext)
    }
}
