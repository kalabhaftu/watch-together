package com.watch.app.core.network

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class ApiVersionRoutesTest {
    private fun client(respond: (String) -> Pair<Int, String>): OkHttpClient =
        OkHttpClient.Builder().addInterceptor { chain ->
            val request = chain.request()
            assertEquals("GET", request.method)
            val (status, body) = respond(request.url.encodedPath)
            Response.Builder().request(request).protocol(Protocol.HTTP_1_1)
                .code(status).message("Probe")
                .body(body.toResponseBody("application/json".toMediaType())).build()
        }.build()

    @Test
    fun prefersVersionedRoutesAndCachesSelection() = runBlocking {
        val paths = mutableListOf<String>()
        val routes = ApiVersionRoutes(client { path ->
            paths += path
            200 to """{"status":"ok"}"""
        }, Json)
        assertEquals("https://watch.example/v1", routes.baseUrl("https://watch.example"))
        assertEquals("https://watch.example/v1", routes.baseUrl("https://watch.example"))
        assertEquals(listOf("/v1/health/live"), paths)
    }

    @Test
    fun fallsBackOnlyAfterNotFoundAndHealthyLegacyProbe() = runBlocking {
        val paths = mutableListOf<String>()
        val routes = ApiVersionRoutes(client { path ->
            paths += path
            if (path.startsWith("/v1/")) 404 to "{}" else 200 to """{"status":"ok"}"""
        }, Json)
        assertEquals("https://watch.example", routes.baseUrl("https://watch.example"))
        assertEquals(listOf("/v1/health/live", "/health/live"), paths)
    }

    @Test
    fun doesNotDowngradeOnServerFailureOrInvalidResponse() {
        for (reply in listOf(503 to "{}", 200 to """{"status":"unavailable"}""")) {
            val paths = mutableListOf<String>()
            val routes = ApiVersionRoutes(client { path -> paths += path; reply }, Json)
            assertThrows(ApiException::class.java) {
                runBlocking { routes.baseUrl("https://watch.example") }
            }
            assertEquals(listOf("/v1/health/live"), paths)
        }
    }

    @Test
    fun validatesPathsWithoutChangingQueryValues() {
        assertEquals("/friends/search?q=a%2Fb", ApiVersionRoutes.publicPath("/friends/search?q=a%2Fb"))
        for (path in listOf("//internal", "/internal/secret", "/v1/rooms", "/rooms/../auth", "/rooms/%2e%2e/auth")) {
            assertThrows(IllegalArgumentException::class.java) { ApiVersionRoutes.publicPath(path) }
        }
    }
}
