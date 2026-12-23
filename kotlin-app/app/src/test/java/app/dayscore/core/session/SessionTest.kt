package app.dayscore.core.session

import app.dayscore.core.net.ApiClient
import app.dayscore.core.net.ApiError
import app.dayscore.core.net.MemoryReadCache
import app.dayscore.core.net.MemoryTokenStore
import app.dayscore.core.net.MemoryWriteQueue
import kotlinx.coroutines.runBlocking
import mockwebserver3.Dispatcher
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import okhttp3.OkHttpClient
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class SessionTest {
    private val server = MockWebServer().apply { start() }
    private val tokens = MemoryTokenStore()
    private val cache = MemoryReadCache()
    private val queue = MemoryWriteQueue()
    private val api = ApiClient(server.url("/v1").toString().trimEnd('/'), tokens, cache, queue, OkHttpClient())
    private val session = Session(api, Features(api))

    private fun ok(body: String, code: Int = 200) = MockResponse.Builder().code(code).body(body).build()

    private fun routes(me: String, features: String = """{"features":{},"version":"1"}""") {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse = when (request.url.encodedPath) {
                "/v1/me" -> ok(me)
                "/v1/features" -> ok(features)
                "/v1/auth/login" -> if (request.body?.utf8()?.contains("\"password\":\"right\"") == true)
                    ok("""{"accessToken":"a1","refreshToken":"r1","user":{"id":"u"},"onboardingDone":true}""")
                else ok("""{"message":"Wrong email or password"}""", 401)
                else -> ok("{}")
            }
        }
    }

    @After fun tearDown() { runCatching { server.close() } }

    @Test fun `restore with no token is SignedOut`() = runBlocking {
        routes("{}")
        session.restore()
        assertEquals(AuthState.SignedOut, session.state.value)
    }

    @Test fun `restore with token and onboarded me is SignedIn`() = runBlocking {
        tokens.access = "a"; tokens.refresh = "r"
        routes("""{"name":"Mahi","emailVerified":true,"profile":{"onboardingDone":true}}""")
        session.restore()
        assertTrue(session.state.value is AuthState.SignedIn)
    }

    @Test fun `restore not onboarded is NeedsOnboarding`() = runBlocking {
        tokens.access = "a"; tokens.refresh = "r"
        routes("""{"name":"Mahi","profile":{"onboardingDone":false}}""")
        session.restore()
        assertTrue(session.state.value is AuthState.NeedsOnboarding)
    }

    @Test fun `unverified email with gate on is NeedsEmailCode`() = runBlocking {
        tokens.access = "a"; tokens.refresh = "r"
        routes("""{"emailVerified":false,"profile":{"onboardingDone":true}}""", """{"features":{"core.auth.emailVerify":"ON"}}""")
        session.restore()
        assertTrue(session.state.value is AuthState.NeedsEmailCode)
    }

    @Test fun `unverified email with gate off goes in`() = runBlocking {
        tokens.access = "a"; tokens.refresh = "r"
        routes("""{"emailVerified":false,"profile":{"onboardingDone":true}}""", """{"features":{"core.auth.emailVerify":"OFF"}}""")
        session.restore()
        assertTrue(session.state.value is AuthState.SignedIn)
    }

    @Test fun `offline restore uses the saved profile`() = runBlocking {
        tokens.access = "a"; tokens.refresh = "r"
        cache.put("/me", """{"profile":{"onboardingDone":true}}""")
        server.close()
        session.restore()
        assertTrue(session.state.value is AuthState.SignedIn)
    }

    @Test fun `signIn stores tokens and sends the device`() = runBlocking {
        routes("""{"profile":{"onboardingDone":true}}""")
        session.signIn(" a@b.c ", "right")
        assertEquals("a1", tokens.access)
        assertEquals("r1", tokens.refresh)
        assertTrue(session.state.value is AuthState.SignedIn)
        val login = generateSequence { server.takeRequest() }.first { it.url.encodedPath == "/v1/auth/login" }
        val b = login.body!!.utf8()
        assertTrue(b.contains("\"email\":\"a@b.c\"") && b.contains("\"platform\":\"android\""))
    }

    @Test fun `wrong password shows the server message`() = runBlocking {
        routes("{}")
        try { session.signIn("a@b.c", "wrong"); fail() } catch (e: ApiError) { assertEquals("Wrong email or password", e.message) }
        assertEquals(null, tokens.access)
    }

    @Test fun `a restarting server does not sign anyone out`() = runBlocking {
        tokens.access = "a"; tokens.refresh = "r"
        cache.put("/me", """{"id":"u","profile":{"onboardingDone":true}}""")
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse =
                if (request.url.encodedPath == "/v1/auth/refresh") ok("bad gateway", 502) else ok("""{"message":"Unauthorized"}""", 401)
        }
        session.restore()
        assertTrue(session.state.value is AuthState.SignedIn)
        assertEquals("r", tokens.refresh)
    }

    @Test fun `the next person does not get the last person's saved data`() = runBlocking {
        cache.put("/me", """{"id":"someone-else"}""")
        cache.put("/home", """{"name":"Private"}""")
        routes("""{"id":"u","profile":{"onboardingDone":true}}""")
        session.signIn("a@b.c", "right")
        assertEquals(null, cache.get("/home"))
    }

    @Test fun `signing in again as the same person keeps saved data`() = runBlocking {
        cache.put("/me", """{"id":"u"}""")
        cache.put("/home", """{"name":"Mine"}""")
        routes("""{"id":"u","profile":{"onboardingDone":true}}""")
        session.signIn("a@b.c", "right")
        assertEquals("""{"name":"Mine"}""", cache.get("/home"))
    }

    @Test fun `signOut clears everything`() = runBlocking {
        tokens.access = "a"; tokens.refresh = "r"
        routes("""{"profile":{"onboardingDone":true}}""")
        session.restore()
        session.signOut()
        assertEquals(AuthState.SignedOut, session.state.value)
        assertEquals(null, tokens.refresh)
    }
}
