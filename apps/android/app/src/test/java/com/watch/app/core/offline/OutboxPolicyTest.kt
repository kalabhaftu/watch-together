package com.watch.app.core.offline

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class OutboxPolicyTest {
    private fun entry(id: String, account: String = "A", scope: String = "room") =
        OutboxMessageEntry(id, account, "room", scope, "Hello", createdAtMs = 1)

    @Test fun scopesAndReplacesByClientId() {
        val entries = listOf(entry("1"), entry("2", "B"), entry("3", scope = "other"))
        assertEquals(listOf(entries[0]), OutboxPolicy.forScope(entries, "a", "room", "ROOM"))
        val replacement = entries[0].copy(content = "Updated")
        assertEquals(listOf(entries[1], entries[2], replacement), OutboxPolicy.enqueue(entries, replacement))
    }

    @Test fun enforcesScopeAndAccountLimitsIndependently() {
        val scopeFull = (1..20).map { entry(it.toString()) }
        assertThrows(IllegalStateException::class.java) { OutboxPolicy.enqueue(scopeFull, entry("new")) }
        assertEquals(21, OutboxPolicy.enqueue(scopeFull, entry("new", "B")).size)
        assertEquals(20, OutboxPolicy.enqueue(scopeFull, entry("1")).size)
        val accountFull = (1..100).map { entry(it.toString(), scope = it.toString()) }
        assertThrows(IllegalStateException::class.java) { OutboxPolicy.enqueue(accountFull, entry("new", scope = "other")) }
    }
}
