package app.dayscore.core.net

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull

/** Small readers for the server's JSON, the same loose way the Flutter app reads its maps. */
val JsonElement?.obj: JsonObject get() = this as? JsonObject ?: JsonObject(emptyMap())
val JsonElement?.arr: List<JsonElement> get() = (this as? JsonArray) ?: emptyList()
val JsonElement?.objs: List<JsonObject> get() = arr.mapNotNull { it as? JsonObject }

fun JsonElement?.str(k: String): String? = ((this as? JsonObject)?.get(k) as? JsonPrimitive)?.takeUnless { it is JsonNull }?.contentOrNull
fun JsonElement?.int(k: String): Int? = ((this as? JsonObject)?.get(k) as? JsonPrimitive)?.let { it.intOrNull ?: it.doubleOrNull?.toInt() }
fun JsonElement?.dbl(k: String): Double? = ((this as? JsonObject)?.get(k) as? JsonPrimitive)?.doubleOrNull
fun JsonElement?.bool(k: String): Boolean? = ((this as? JsonObject)?.get(k) as? JsonPrimitive)?.booleanOrNull
operator fun JsonElement?.get(k: String): JsonElement? = (this as? JsonObject)?.get(k)?.takeUnless { it is JsonNull }

/** A bilingual value {en, bn}, the same wrapped as {text: {en, bn}}, or a plain string, in the chosen language. */
fun JsonElement?.loc(lang: String): String = when (this) {
    is JsonPrimitive -> contentOrNull ?: ""
    is JsonObject -> str(lang) ?: str("en") ?: str("bn") ?: this["text"].loc(lang)
    else -> ""
}

/** Builds a request body from pairs; nulls are left out. */
fun body(vararg pairs: Pair<String, Any?>): JsonObject = buildJsonObject {
    for ((k, v) in pairs) when (v) {
        null -> {}
        is JsonElement -> put(k, v)
        is String -> put(k, JsonPrimitive(v))
        is Number -> put(k, JsonPrimitive(v))
        is Boolean -> put(k, JsonPrimitive(v))
        is List<*> -> put(k, JsonArray(v.map { if (it is JsonElement) it else JsonPrimitive(it?.toString()) }))
        else -> put(k, JsonPrimitive(v.toString()))
    }
}

/** Puts [value] at [key] in a copy of this object. */
fun JsonObject.with(key: String, value: JsonElement): JsonObject = JsonObject(this + (key to value))
