package com.watch.app.core.network

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import java.io.IOException
import java.util.concurrent.TimeUnit

class ApiException(
    val status: Int?,
    val code: String?,
    override val message: String,
) : IOException(message)

@Serializable
private data class ApiErrorEnvelope(
    val message: String? = null,
    val code: String? = null,
    val error: String? = null,
)

class WatchHttpClient(
    val serverConfig: ServerConfigStore,
    val cookieJar: EncryptedCookieJar,
) {
    val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        explicitNulls = false
    }

    val okHttp: OkHttpClient = OkHttpClient.Builder()
        .cookieJar(cookieJar)
        .connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .followRedirects(false)
        .followSslRedirects(false)
        .build()

    val streamingOkHttp: OkHttpClient = okHttp.newBuilder()
        .readTimeout(0, TimeUnit.SECONDS)
        .build()

    val mediaOkHttp: OkHttpClient = createMediaHttpClient(okHttp, serverConfig, cookieJar)

    private val apiRoutes = ApiVersionRoutes(okHttp, json)

    suspend fun baseOrigin(): String = serverConfig.currentOrigin()

    suspend fun url(path: String): String {
        val normalized = ApiVersionRoutes.publicPath(path)
        return apiRoutes.baseUrl(baseOrigin()) + normalized
    }

    suspend inline fun <reified Res> get(path: String): Res = request("GET", path, null)

    suspend inline fun <reified Req, reified Res> postJson(path: String, body: Req): Res =
        request("POST", path, json.encodeToString(body).toRequestBody(JSON_MEDIA_TYPE))

    suspend inline fun <reified Res> postEmpty(path: String): Res =
        request("POST", path, ByteArray(0).toRequestBody(null))

    suspend inline fun <reified Req, reified Res> putJson(path: String, body: Req): Res =
        request("PUT", path, json.encodeToString(body).toRequestBody(JSON_MEDIA_TYPE))

    suspend inline fun <reified Req, reified Res> patchJson(path: String, body: Req): Res =
        request("PATCH", path, json.encodeToString(body).toRequestBody(JSON_MEDIA_TYPE))

    suspend inline fun <reified Res> delete(path: String): Res =
        request("DELETE", path, null)

    suspend inline fun <reified Req, reified Res> deleteJson(path: String, body: Req): Res =
        request("DELETE", path, json.encodeToString(body).toRequestBody(JSON_MEDIA_TYPE))

    suspend fun deleteJsonNoContent(path: String, bodyJson: String) {
        executeRaw("DELETE", path, bodyJson.toRequestBody(JSON_MEDIA_TYPE)) { response ->
            if (!response.isSuccessful) throw toApiException(response)
        }
    }

    suspend inline fun <reified Res> uploadBytes(
        method: String,
        path: String,
        bytes: ByteArray,
        extraHeaders: Map<String, String> = emptyMap(),
    ): Res {
        val body = bytes.toRequestBody(OCTET_STREAM_MEDIA_TYPE)
        return executeRaw(method, path, body, extraHeaders) { response ->
            if (!response.isSuccessful) throw toApiException(response)
            val text = response.body?.string().orEmpty()
            if (Res::class == Unit::class) {
                @Suppress("UNCHECKED_CAST")
                return@executeRaw Unit as Res
            }
            json.decodeFromString<Res>(text)
        }
    }

    suspend fun downloadBytes(path: String): ByteArray {
        return executeRaw("GET", path, null) { response ->
            if (!response.isSuccessful) throw toApiException(response)
            response.body?.bytes() ?: ByteArray(0)
        }
    }

    suspend fun deleteNoContent(path: String) {
        executeRaw("DELETE", path, null) { response ->
            if (!response.isSuccessful) throw toApiException(response)
        }
    }

    suspend fun postNoContent(path: String) {
        executeRaw("POST", path, ByteArray(0).toRequestBody(null)) { response ->
            if (!response.isSuccessful) throw toApiException(response)
        }
    }

    suspend inline fun <reified Res> request(method: String, path: String, body: RequestBody?): Res {
        return executeRaw(method, path, body) { response ->
            if (!response.isSuccessful) throw toApiException(response)
            val text = response.body?.string().orEmpty()
            if (Res::class == Unit::class) {
                @Suppress("UNCHECKED_CAST")
                return@executeRaw Unit as Res
            }
            if (Res::class == String::class) {
                @Suppress("UNCHECKED_CAST")
                return@executeRaw text as Res
            }
            if (text.isBlank()) {
                throw ApiException(response.code, "empty_response", "The server returned an empty response.")
            }
            json.decodeFromString<Res>(text)
        }
    }

    suspend fun <T> executeRaw(
        method: String,
        path: String,
        body: RequestBody?,
        extraHeaders: Map<String, String> = emptyMap(),
        readTimeoutSeconds: Long? = null,
        handler: (Response) -> T,
    ): T = withContext(Dispatchers.IO) {
        val target = url(path)
        val builder = Request.Builder()
            .url(target)
            .method(method, body)
            .header("Accept", "application/json")
        for ((k, v) in extraHeaders) builder.header(k, v)
        try {
            val client = if (readTimeoutSeconds == null) okHttp else {
                require(readTimeoutSeconds in 1..120)
                okHttp.newBuilder().readTimeout(readTimeoutSeconds, TimeUnit.SECONDS).build()
            }
            client.newCall(builder.build()).execute().use(handler)
        } catch (e: ApiException) {
            throw e
        } catch (e: IOException) {
            throw ApiException(null, "network_error", e.message ?: "Unable to reach the Watch server.")
        }
    }

    fun toApiException(response: Response): ApiException {
        val raw = runCatching { response.body?.string() }.getOrNull().orEmpty()
        val parsed = runCatching { json.decodeFromString<ApiErrorEnvelope>(raw) }.getOrNull()
        val msg = parsed?.message?.takeIf { it.isNotBlank() }
            ?: parsed?.error?.takeIf { it.isNotBlank() }
            ?: when (response.code) {
                401 -> "Please sign in to continue."
                403 -> "You do not have permission for this action."
                404 -> "The requested item was not found."
                409 -> "This item changed or conflicted with another update."
                413 -> "The payload exceeded the server size limit."
                429 -> "Too many requests. Please try again in a moment."
                else -> "Request failed (${response.code})."
            }
        return ApiException(response.code, parsed?.code, msg)
    }

    companion object {
        val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()
        val OCTET_STREAM_MEDIA_TYPE = "application/octet-stream".toMediaType()
    }
}
