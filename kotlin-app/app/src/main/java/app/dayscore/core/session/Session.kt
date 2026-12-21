package app.dayscore.core.session

import app.dayscore.core.net.ApiClient
import app.dayscore.core.net.ApiError
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put

sealed interface AuthState {
    data object Loading : AuthState
    data object SignedOut : AuthState
    data class NeedsEmailCode(val me: JsonObject) : AuthState
    data class NeedsOnboarding(val me: JsonObject) : AuthState
    data class SignedIn(val me: JsonObject) : AuthState
}

/** Who is signed in, and which door of the app they should see: welcome, email code, first-run questions or the app. */
class Session(private val api: ApiClient, val features: Features, private val locale: () -> String = { "bn" }) {
    private val _state = MutableStateFlow<AuthState>(AuthState.Loading)
    val state: StateFlow<AuthState> = _state

    /** True after the server refused the saved sign-in, so the welcome page can say why. */
    var expired = false
        private set

    /** The code a development server shows back after sign-up (null on a real server). */
    var devCode: String? = null
        private set

    private var me: JsonObject? = null

    init {
        api.onSignedOut = { expired = true; me = null; _state.value = AuthState.SignedOut }
    }

    private val device = mapOf("platform" to "android", "deviceName" to listOf<String?>(android.os.Build.MANUFACTURER, android.os.Build.MODEL).filterNot { it.isNullOrBlank() }.joinToString(" ").ifBlank { "Android phone" }.take(60))

    private fun body(vararg pairs: Pair<String, String>): JsonElement = buildJsonObject {
        pairs.forEach { (k, v) -> put(k, v) }
    }

    private fun bodyWithDevice(vararg pairs: Pair<String, String>) = body(*(pairs.toList() + device.toList()).toTypedArray())

    /** Runs once at start: picks up the saved session. Works offline from the last saved profile. */
    suspend fun restore() {
        if (!api.hasSession) {
            features.load(false)
            _state.value = AuthState.SignedOut
            return
        }
        try {
            val m = api.get("/me").jsonObject
            features.load(true)
            update(m)
        } catch (e: ApiError) {
            // Signed out by the server already moved the state. A server that is restarting: go on with the saved profile.
            // Nothing saved: try again from welcome.
            if (_state.value == AuthState.Loading) {
                val saved = if (api.hasSession) api.cached("/me") as? JsonObject else null
                if (saved != null) update(saved) else _state.value = AuthState.SignedOut
            }
        }
    }

    private fun update(m: JsonObject, onboarded: Boolean? = null) {
        me = m
        val done = onboarded ?: (((m["profile"] as? JsonObject)?.get("onboardingDone") as? JsonPrimitive)?.booleanOrNull == true)
        val unverified = (m["emailVerified"] as? JsonPrimitive)?.booleanOrNull == false
        _state.value = when {
            unverified && features["core.auth.emailVerify"] == "ON" -> AuthState.NeedsEmailCode(m)
            !done -> AuthState.NeedsOnboarding(m)
            else -> AuthState.SignedIn(m)
        }
    }

    private suspend fun signedIn(r: JsonObject, onboarded: Boolean?) {
        // Someone else on this phone: nothing saved or still unsent from the last person may reach them.
        val before = (api.cached("/me") as? JsonObject)?.str("id")
        val now = (r["user"] as? JsonObject)?.str("id")
        if (before != null && now != null && before != now) api.signOutLocal()
        api.setTokens(r.str("accessToken"), r.str("refreshToken"))
        expired = false
        features.load(true)
        val user = runCatching { api.get("/me").jsonObject }.getOrNull() ?: (r["user"] as? JsonObject) ?: JsonObject(emptyMap())
        update(user, if (user.containsKey("profile")) null else onboarded)
        runCatching { api.flush() }
    }

    suspend fun signIn(email: String, password: String) {
        val r = api.send("POST", "/auth/login", bodyWithDevice("email" to email.trim(), "password" to password), auth = false).jsonObject
        signedIn(r, r.bool("onboardingDone"))
    }

    suspend fun signUp(name: String, email: String, password: String) {
        val r = api.send("POST", "/auth/register", bodyWithDevice("name" to name.trim(), "email" to email.trim(), "password" to password, "locale" to locale()), auth = false).jsonObject
        devCode = r.str("devCode")
        signedIn(r, false)
    }

    /** Sends a phone code. Returns the development code when the server shows it. */
    suspend fun phoneStart(phone: String): String? =
        api.send("POST", "/auth/phone/start", body("phone" to phone, "locale" to locale()), auth = false).jsonObject.str("devCode")

    suspend fun phoneVerify(phone: String, code: String) {
        val r = api.send("POST", "/auth/phone/verify", bodyWithDevice("phone" to phone, "code" to code, "locale" to locale()), auth = false).jsonObject
        signedIn(r, r.bool("onboardingDone"))
    }

    /** Google gives the app an ID token; the server checks it. */
    suspend fun google(idToken: String) {
        val r = api.send("POST", "/auth/google", bodyWithDevice("idToken" to idToken, "locale" to locale()), auth = false).jsonObject
        signedIn(r, r.bool("onboardingDone"))
    }

    suspend fun sendEmailCode(): String? = api.post("/auth/email/send").jsonObject.str("devCode").also { devCode = it }

    suspend fun verifyEmail(code: String) {
        api.post("/auth/email/verify", body("code" to code))
        val m = me ?: return
        update(JsonObject(m + ("emailVerified" to JsonPrimitive(true))))
    }

    /** Sends a reset code to an email or phone. Returns the development code when the server shows it. */
    suspend fun forgot(to: String): String? =
        api.send("POST", "/auth/forgot", body("to" to to.trim(), "locale" to locale()), auth = false).jsonObject.str("devCode")

    suspend fun reset(to: String, code: String, password: String) {
        api.send("POST", "/auth/reset", body("to" to to.trim(), "code" to code, "password" to password), auth = false)
    }

    /** Reads the profile again, e.g. after onboarding or a settings change. */
    suspend fun refreshMe() { update(api.get("/me").jsonObject) }

    /** Saves profile fields; the server answers with the whole profile. */
    suspend fun patchMe(b: JsonObject) { update(api.patch("/me", b).jsonObject) }

    /**
     * One settings change at a time. The reminder calls also write settings on the server (they save an older copy back),
     * so they take this lock too; without it a choice made meanwhile, such as "do not follow my faith", was lost.
     */
    val settingsLock = kotlinx.coroutines.sync.Mutex()

    /** The server replaces the whole settings object, so this merges the new keys into the freshest saved ones first. */
    suspend fun saveSettings(vararg pairs: Pair<String, JsonElement>): Unit = settingsLock.withLock {
        runCatching { refreshMe() }
        val old = ((me?.get("profile") as? JsonObject)?.get("settings") as? JsonObject) ?: JsonObject(emptyMap())
        patchMe(JsonObject(mapOf("profile" to JsonObject(mapOf("settings" to JsonObject(old + pairs))))))
    }

    /** Marks first-run as done with what the server returned. */
    fun onboarded(m: JsonObject) = update(m, onboarded = true)

    val current: JsonObject? get() = me

    /** A name for something kept on this phone that belongs to one person, so the next person here does not see it. */
    fun own(key: String) = "$key.${me?.str("id") ?: "-"}"

    suspend fun signOut() {
        runCatching { api.post("/auth/logout") }
        api.signOutLocal()
        me = null
        expired = false
        _state.value = AuthState.SignedOut
    }
}

private fun JsonObject.str(k: String) = (this[k] as? JsonPrimitive)?.contentOrNull
private fun JsonObject.bool(k: String) = (this[k] as? JsonPrimitive)?.booleanOrNull
