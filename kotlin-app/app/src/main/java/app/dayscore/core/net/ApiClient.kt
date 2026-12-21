package app.dayscore.core.net

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import java.io.IOException

/** Reads change nothing; signing in, chatting and telling the server about our own alarms move no reminder either. */
internal fun movesReminders(method: String, path: String) =
    method != "GET" && listOf("/auth", "/loop/synced", "/companion", "/devices", "/notifications").none { path.startsWith(it) }

/**
 * Talks to the DayScore backend: the same endpoints and JSON the Flutter app uses.
 * Keeps the sign-in fresh (one refresh at a time), remembers the last answer of every read for offline use,
 * and keeps offline ticks in a queue that is sent in order when the connection returns.
 */
class ApiClient(
    private val base: String,
    private val tokens: TokenStore,
    private val cache: ReadCache,
    private val queue: WriteQueue,
    private val http: OkHttpClient,
    private val appVersion: String = "2.0.0",
) {
    val json = Json { ignoreUnknownKeys = true; explicitNulls = false }

    private val _offline = MutableStateFlow(false)
    val offline: StateFlow<Boolean> = _offline
    private val _pending = MutableStateFlow(queue.all().size)
    val pending: StateFlow<Int> = _pending

    /** Called once when the server refuses the saved sign-in. */
    var onSignedOut: (() -> Unit)? = null
    /** Called when the server says a feature was switched off, so the app reloads its feature map. */
    var onFeatureOff: (() -> Unit)? = null

    /** Called after a save that can move a reminder (a task, a medicine, a setting), so the phone sets its alarms again. */
    var onChanged: (() -> Unit)? = null

    private val refreshLock = Mutex()
    private var refreshing: CompletableDeferred<Boolean>? = null

    val hasSession get() = tokens.refresh != null

    fun setTokens(access: String?, refresh: String?) {
        tokens.access = access
        tokens.refresh = refresh
    }

    fun mediaUrl(key: String) = "$base/media/$key"

    private class Raw(val code: Int, val body: String)

    private suspend fun call(method: String, path: String, body: JsonElement?, auth: Boolean): Raw = withContext(Dispatchers.IO) {
        fun build(): Request {
            val rb = when {
                body != null -> json.encodeToString(JsonElement.serializer(), body).toRequestBody(JSON)
                method == "GET" || method == "DELETE" -> null
                else -> "{}".toRequestBody(JSON)
            }
            return Request.Builder().url(base + path).method(method, rb)
                .header("accept", "application/json")
                .header("x-platform", "android")
                .header("x-app-version", appVersion)
                .apply { if (auth) tokens.access?.let { header("authorization", "Bearer $it") } }
                .build()
        }
        fun exec(): Raw = http.newCall(build()).execute().use { r: Response -> Raw(r.code, r.body.string()) }
        if (auth && tokens.access == null && tokens.refresh != null) refresh()
        var r = exec()
        if (r.code == 401 && auth && tokens.refresh != null && refresh()) r = exec()
        r
    }

    /** One refresh at a time: requests that hit 401 together share the same refresh. */
    suspend fun refresh(): Boolean {
        val fresh = CompletableDeferred<Boolean>()
        val existing = refreshLock.withLock {
            val cur = refreshing
            if (cur == null) refreshing = fresh
            cur
        }
        if (existing != null) return existing.await()
        var ok = false
        try {
            ok = doRefresh()
        } finally {
            refreshLock.withLock { refreshing = null }
            fresh.complete(ok)
        }
        return ok
    }

    private suspend fun doRefresh(): Boolean = withContext(Dispatchers.IO) {
        val rt = tokens.refresh ?: return@withContext false
        val req = Request.Builder().url("$base/auth/refresh")
            .post(json.encodeToString(JsonElement.serializer(), buildJsonObject { put("refreshToken", rt) }).toRequestBody(JSON))
            .header("x-platform", "android").build()
        try {
            http.newCall(req).execute().use { r ->
                val text = r.body.string()
                val obj = runCatching { json.parseToJsonElement(text).jsonObject }.getOrNull()
                val access = obj?.get("accessToken")?.jsonPrimitive?.contentOrNull
                if (r.code < 300 && access != null) {
                    tokens.access = access
                    tokens.refresh = obj["refreshToken"]?.jsonPrimitive?.contentOrNull ?: rt
                    true
                } else if (r.code != 400 && r.code != 401 && r.code != 403) {
                    false // the server is busy or restarting: that is no reason to sign anyone out
                } else {
                    tokens.access = null
                    tokens.refresh = null
                    onSignedOut?.invoke()
                    false
                }
            }
        } catch (_: IOException) {
            false // offline: keep the session and try again later
        }
    }

    private fun unwrap(r: Raw): JsonElement {
        val data = if (r.body.isBlank()) JsonNull else runCatching { json.parseToJsonElement(r.body) }.getOrElse { JsonPrimitive(r.body) }
        if (r.code in 200..299) return data
        val obj = data as? JsonObject
        val code = (obj?.get("code") as? JsonPrimitive)?.contentOrNull
        if (code == "FEATURE_OFF") onFeatureOff?.invoke()
        val msg = when (val m = obj?.get("message")) {
            is JsonArray -> m.joinToString("\n") { (it as? JsonPrimitive)?.contentOrNull ?: it.toString() }
            is JsonPrimitive -> m.contentOrNull
            else -> null
        } ?: "Something went wrong"
        throw ApiError(msg, status = r.code, code = code)
    }

    /** Reads data. Falls back to the last saved answer when the phone is offline. */
    suspend fun get(path: String, auth: Boolean = true): JsonElement {
        try {
            val r = call("GET", path, null, auth)
            val data = unwrap(r)
            online()
            cache.put(path, r.body)
            return data
        } catch (e: IOException) {
            _offline.value = true
            cache.get(path)?.let { return json.parseToJsonElement(it) }
            throw ApiError(e.message ?: "No connection", offline = true)
        }
    }

    /** The last saved answer for [path], or null. */
    fun cached(path: String): JsonElement? = cache.get(path)?.let { runCatching { json.parseToJsonElement(it) }.getOrNull() }

    suspend fun send(method: String, path: String, body: JsonElement? = null, auth: Boolean = true): JsonElement {
        try {
            val data = unwrap(call(method, path, body, auth))
            online()
            if (movesReminders(method, path)) onChanged?.invoke()
            return data
        } catch (e: IOException) {
            _offline.value = true
            throw ApiError(e.message ?: "No connection", offline = true)
        }
    }

    suspend fun post(path: String, body: JsonElement? = null) = send("POST", path, body)
    suspend fun patch(path: String, body: JsonElement? = null) = send("PATCH", path, body)
    suspend fun put(path: String, body: JsonElement? = null) = send("PUT", path, body)
    suspend fun delete(path: String) = send("DELETE", path)

    /**
     * Posts [body] and reads a server-sent event stream: each `data: {...}` line is handed to [onEvent] as it arrives.
     * A non-2xx answer throws [ApiError] with the server's JSON kept in [ApiError.body].
     */
    suspend fun stream(path: String, body: JsonElement, onEvent: suspend (JsonObject) -> Unit) = withContext(Dispatchers.IO) {
        fun build() = Request.Builder().url(base + path)
            .post(json.encodeToString(JsonElement.serializer(), body).toRequestBody(JSON))
            .header("accept", "text/event-stream")
            .header("x-platform", "android")
            .header("x-app-version", appVersion)
            .apply { tokens.access?.let { header("authorization", "Bearer $it") } }
            .build()
        try {
            if (tokens.access == null && tokens.refresh != null) refresh()
            var resp = http.newCall(build()).execute()
            if (resp.code == 401 && tokens.refresh != null) {
                resp.close()
                if (refresh()) resp = http.newCall(build()).execute()
            }
            resp.use { r ->
                if (r.code !in 200..299) {
                    val text = r.body.string()
                    val obj = runCatching { json.parseToJsonElement(text) as? JsonObject }.getOrNull()
                    val msg = (obj?.get("message") as? JsonPrimitive)?.contentOrNull ?: "Something went wrong"
                    throw ApiError(msg, status = r.code, code = (obj?.get("code") as? JsonPrimitive)?.contentOrNull, body = obj)
                }
                online()
                val src = r.body.source()
                while (true) {
                    val line = src.readUtf8Line() ?: break
                    if (!line.startsWith("data:")) continue
                    val ev = runCatching { json.parseToJsonElement(line.removePrefix("data:").trim()) as? JsonObject }.getOrNull() ?: continue
                    onEvent(ev)
                }
            }
        } catch (e: IOException) {
            _offline.value = true
            throw ApiError(e.message ?: "No connection", offline = true)
        }
    }

    /** A tick made without internet is kept and sent later. Returns null when it was queued. */
    suspend fun sendOrQueue(method: String, path: String, body: JsonElement? = null): JsonElement? = try {
        send(method, path, body)
    } catch (e: ApiError) {
        if (!e.offline) throw e
        queue.add(json.encodeToString(JsonElement.serializer(), buildJsonObject {
            put("m", method); put("p", path); put("b", body ?: JsonNull)
        }))
        _pending.value = queue.all().size
        null
    }

    private val flushLock = Mutex()

    /** Sends the saved offline changes in order; stops at the first one that still cannot be sent. */
    suspend fun flush() = flushLock.withLock {
        while (true) {
            val item = queue.all().firstOrNull() ?: break
            val o = json.parseToJsonElement(item).jsonObject
            val b = o["b"].takeUnless { it == null || it is JsonNull }
            try {
                call(o["m"]!!.jsonPrimitive.content, o["p"]!!.jsonPrimitive.content, b, true)
            } catch (_: IOException) {
                _offline.value = true
                break
            }
            queue.dropFirst()
            _pending.value = queue.all().size
        }
    }

    private suspend fun online() {
        if (_offline.value) _offline.value = false
        if (queue.all().isNotEmpty() && !flushLock.isLocked) flush()
    }

    fun signOutLocal() {
        setTokens(null, null)
        cache.clear()
        queue.clear()
        _pending.value = 0
    }

    companion object {
        private val JSON = "application/json; charset=utf-8".toMediaType()
    }
}
