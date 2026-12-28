package com.watch.app.core.offline

/** Temporary failures can be retried after verifying the same account again. */
internal fun isTransientOutboxFailure(status: Int?): Boolean =
    status == null || status in setOf(408, 425, 429) || status >= 500

/** A send can race session expiry. The worker rechecks identity before retrying. */
internal fun isRetryableOutboxSendFailure(status: Int?): Boolean =
    status == 401 || isTransientOutboxFailure(status)
