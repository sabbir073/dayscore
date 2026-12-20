package app.dayscore.core.net

import kotlinx.serialization.json.JsonObject

/** A failed request. [offline] means the phone could not reach the server; [code] is the server's error code (FEATURE_OFF, PREMIUM_REQUIRED...). */
class ApiError(
    message: String,
    val status: Int? = null,
    val offline: Boolean = false,
    val code: String? = null,
    val body: JsonObject? = null,
) : Exception(message)
