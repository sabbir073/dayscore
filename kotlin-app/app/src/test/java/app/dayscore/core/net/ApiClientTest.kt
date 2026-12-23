package app.dayscore.core.net

import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import mockwebserver3.Dispatcher
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import okhttp3.OkHttpClient
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import java.util.concurrent.atomic.AtomicInteger

class ApiClientTest {
    private lateinit var server: MockWebServer
    private val tokens = MemoryTokenStore("old", "r1")
    private val cache = MemoryReadCache()
    private val queue = MemoryWriteQueue()
    private lateinit var api: ApiClient

    private fun ok(body: String, code: Int = 200) = MockResponse.Builder().code(code).body(body).build()

    @Before fun setUp() {
        server = MockWebServer().apply { start() }
        api = ApiClient(server.url("/v1").toString().trimEnd('/'), tokens, cache, queue, OkHttpClient())
    }

    @After fun tearDown() { runCatching { server.close() } }

    @Test fun `a saved task asks for new alarms, a read or our own sync note does not`() = runBlocking {
        var n = 0
        api.onChanged = { n++ }
        repeat(3) { server.enqueue(ok("{}")) }
        api.get("/today"); assertEquals(0, n)
        api.post("/loop/synced"); assertEquals(0, n)
        api.post("/tasks"); assertEquals(1, n)
    }

    @Test fun `get returns body and caches it`() = runBlocking {
        server.enqueue(ok("""{"name":"Mahi"}"""))
        val r = api.get("/me")
        assertEquals("Mahi", r.jsonObject["name"]!!.jsonPrimitive.content)
        assertEquals("""{"name":"Mahi"}""", cache.get("/me"))
        val req = server.takeRequest()
        assertEquals("Bearer old", req.headers["authorization"])
        assertEquals("android", req.headers["x-platform"])
    }

    @Test fun `get offline returns cached`() = runBlocking {
        cache.put("/me", """{"name":"Saved"}""")
        server.close()
        val r = api.get("/me")
        assertEquals("Saved", r.jsonObject["name"]!!.jsonPrimitive.content)
        assertTrue(api.offline.value)
    }

    @Test fun `get offline with no cache throws offline ApiError`() = runBlocking {
        server.close()
        try { api.get("/me"); fail() } catch (e: ApiError) { assertTrue(e.offline) }
    }

    @Test fun `401 refreshes once then retries`() = runBlocking {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse = when {
                request.url.encodedPath == "/v1/auth/refresh" -> ok("""{"accessToken":"new","refreshToken":"r2"}""")
                request.headers["authorization"] == "Bearer new" -> ok("""{"ok":true}""")
                else -> ok("""{"message":"Unauthorized"}""", 401)
            }
        }
        val r = api.get("/me")
        assertEquals("true", r.jsonObject["ok"]!!.jsonPrimitive.content)
        assertEquals("new", tokens.access)
        assertEquals("r2", tokens.refresh)
        assertEquals(3, server.requestCount)
    }

    @Test fun `concurrent 401s refresh once`() = runBlocking {
        val refreshes = AtomicInteger()
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse = when {
                request.url.encodedPath == "/v1/auth/refresh" -> { refreshes.incrementAndGet(); Thread.sleep(200); ok("""{"accessToken":"new"}""") }
                request.headers["authorization"] == "Bearer new" -> ok("{}")
                else -> ok("{}", 401)
            }
        }
        (1..5).map { async { api.get("/x$it") } }.awaitAll()
        assertEquals(1, refreshes.get())
    }

    @Test fun `failed refresh clears tokens and calls onSignedOut`() = runBlocking {
        var signedOut = 0
        api.onSignedOut = { signedOut++ }
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse = ok("""{"message":"Unauthorized"}""", 401)
        }
        try { api.get("/me"); fail() } catch (e: ApiError) { assertEquals(401, e.status) }
        assertNull(tokens.access)
        assertNull(tokens.refresh)
        assertEquals(1, signedOut)
    }

    @Test fun `error message list joined by newline`() = runBlocking {
        server.enqueue(ok("""{"message":["email must be an email","password too short"]}""", 400))
        try { api.post("/auth/register"); fail() } catch (e: ApiError) {
            assertEquals("email must be an email\npassword too short", e.message)
            assertEquals(400, e.status)
        }
    }

    @Test fun `feature off calls onFeatureOff`() = runBlocking {
        var n = 0
        api.onFeatureOff = { n++ }
        server.enqueue(ok("""{"message":"Off","code":"FEATURE_OFF"}""", 403))
        try { api.get("/trips"); fail() } catch (e: ApiError) { assertEquals("FEATURE_OFF", e.code) }
        assertEquals(1, n)
    }

    @Test fun `sendOrQueue offline queues and flush sends in order`() = runBlocking {
        val port = server.port
        server.close()
        assertNull(api.sendOrQueue("POST", "/tasks/1/done", buildJsonObject { put("v", 1) }))
        assertNull(api.sendOrQueue("POST", "/tasks/2/done"))
        assertEquals(2, api.pending.value)
        assertTrue(api.offline.value)

        server = MockWebServer().apply { start(port) }
        server.enqueue(ok("{}")); server.enqueue(ok("{}"))
        api.flush()
        assertEquals("/v1/tasks/1/done", server.takeRequest().url.encodedPath)
        assertEquals("/v1/tasks/2/done", server.takeRequest().url.encodedPath)
        assertEquals(0, api.pending.value)
    }
}
