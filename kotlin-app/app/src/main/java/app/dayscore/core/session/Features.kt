package app.dayscore.core.session

import app.dayscore.core.net.ApiClient
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject

/**
 * The admin's Control Center switches (ON, OFF, SOON, RO, LOCKED), read from GET /features like the Flutter app.
 * Unknown keys count as ON so nothing flickers away before the first load.
 */
class Features(private val api: ApiClient) {
    private val _map = MutableStateFlow<Map<String, String>>(emptyMap())
    val map: StateFlow<Map<String, String>> = _map
    var version: String? = null
        private set

    operator fun get(key: String): String = _map.value[key] ?: "ON"
    fun on(key: String) = get(key).let { it == "ON" || it == "RO" }

    /** Returns true when the admin changed settings since the last load. */
    suspend fun load(signedIn: Boolean): Boolean = try {
        val r = api.get("/features", auth = signedIn).jsonObject
        val m = (r["features"] as? JsonObject)?.mapValues { (it.value as? JsonPrimitive)?.contentOrNull ?: it.value.toString() } ?: emptyMap()
        val v = (r["version"] as? JsonPrimitive)?.contentOrNull
        val changed = version != null && v != version
        version = v
        if (m != _map.value) _map.value = m
        changed
    } catch (_: Exception) {
        false // keep the last map; the next load tries again
    }
}
