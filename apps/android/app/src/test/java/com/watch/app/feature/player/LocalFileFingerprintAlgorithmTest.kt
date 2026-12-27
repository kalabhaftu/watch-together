package com.watch.app.feature.player

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class LocalFileFingerprintAlgorithmTest {
    @Test fun matchesSharedContractVectors() {
        val vectors = mapOf(
            3 to "ac608320e6739a65ed6ff5b86979ea04e6c018a02c166c6d005f932571d95afe",
            524_288 to "fc036bf8c3a27307884791fa11387cde2c500c116f3dc4732391ae9c4549d34d",
            524_289 to "a2ea132293939e2298ca3e2c4067cbd2a3ecccfa815be451a90c7365912acf42",
            1_048_576 to "14953dfcef66466055292cb0bd4420198d43708a30c2c23fc9a5bc30918c2a10",
        )
        for ((size, expected) in vectors) {
            val bytes = ByteArray(size) { (it % 251).toByte() }
            val actual = LocalFileFingerprintAlgorithm.digest(size.toLong()) { offset, length, digest ->
                digest.update(bytes, offset.toInt(), length)
            }
            assertEquals("size=$size", expected, actual)
        }
    }

    @Test fun rejectsEmptyFiles() {
        assertThrows(IllegalArgumentException::class.java) {
            LocalFileFingerprintAlgorithm.digest(0) { _, _, _ -> error("Unexpected read") }
        }
    }
}
