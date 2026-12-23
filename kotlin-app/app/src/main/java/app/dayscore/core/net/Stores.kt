package app.dayscore.core.net

import android.content.Context
import java.io.File

/** Where the sign-in tokens live. Only the refresh token is kept on disk; the access token stays in memory. */
interface TokenStore {
    var access: String?
    var refresh: String?
}

class MemoryTokenStore(override var access: String? = null, override var refresh: String? = null) : TokenStore

class PrefsTokenStore(context: Context) : TokenStore {
    private val prefs = context.getSharedPreferences("session", Context.MODE_PRIVATE)
    override var access: String? = null
    override var refresh: String?
        get() = prefs.getString("refresh", null)
        set(v) { prefs.edit().apply { if (v == null) remove("refresh") else putString("refresh", v) }.apply() }
}

/** The last answer of every read, so screens still open without internet. */
interface ReadCache {
    fun get(path: String): String?
    fun put(path: String, json: String)
    fun clear()
}

class MemoryReadCache : ReadCache {
    private val m = HashMap<String, String>()
    @Synchronized override fun get(path: String) = m[path]
    @Synchronized override fun put(path: String, json: String) { m[path] = json }
    @Synchronized override fun clear() = m.clear()
}

class FileReadCache(private val dir: File) : ReadCache {
    init { dir.mkdirs() }
    private fun f(path: String) = File(dir, path.hashCode().toUInt().toString(16) + ".json")
    override fun get(path: String) = f(path).takeIf { it.exists() }?.readText()
    override fun put(path: String, json: String) { runCatching { f(path).writeText(json) } }
    override fun clear() { dir.listFiles()?.forEach { it.delete() } }
}

/** Changes made without internet (ticks, water, medicine taken), sent in order when the connection returns. */
interface WriteQueue {
    fun all(): List<String>
    fun add(item: String)
    fun dropFirst()
    fun clear()
}

class MemoryWriteQueue : WriteQueue {
    private val q = ArrayList<String>()
    @Synchronized override fun all() = q.toList()
    @Synchronized override fun add(item: String) { q.add(item) }
    @Synchronized override fun dropFirst() { if (q.isNotEmpty()) q.removeAt(0) }
    @Synchronized override fun clear() = q.clear()
}

class FileWriteQueue(private val file: File) : WriteQueue {
    @Synchronized override fun all(): List<String> = if (file.exists()) file.readLines().filter { it.isNotBlank() } else emptyList()
    @Synchronized override fun add(item: String) { file.appendText(item.replace("\n", " ") + "\n") }
    @Synchronized override fun dropFirst() { val rest = all().drop(1); file.writeText(rest.joinToString("") { it + "\n" }) }
    @Synchronized override fun clear() { file.delete() }
}
