package app.dayscore.core

import android.content.Context
import app.dayscore.ui.theme.ThemeMode
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/** Choices kept on this phone: language and light/dark look. */
class Prefs(context: Context) {
    private val sp = context.getSharedPreferences("prefs", Context.MODE_PRIVATE)

    private val _lang = MutableStateFlow(sp.getString("lang", "bn") ?: "bn")
    val lang: StateFlow<String> = _lang
    fun setLang(v: String) { sp.edit().putString("lang", v).apply(); _lang.value = v }

    private val _theme = MutableStateFlow(runCatching { ThemeMode.valueOf(sp.getString("theme", "System")!!) }.getOrDefault(ThemeMode.System))
    val theme: StateFlow<ThemeMode> = _theme
    fun setTheme(v: ThemeMode) { sp.edit().putString("theme", v.name).apply(); _theme.value = v }

    /** Larger text everywhere ("Easier to use"). */
    private val _big = MutableStateFlow(sp.getBoolean("f.bigText", false))
    val bigText: StateFlow<Boolean> = _big
    fun setBigText(v: Boolean) { setFlag("bigText", v); _big.value = v }

    /** A shorter Home: the score, what is next and today's tasks. */
    private val _easy = MutableStateFlow(sp.getBoolean("f.easyHome", false))
    val easyHome: StateFlow<Boolean> = _easy
    fun setEasyHome(v: Boolean) { setFlag("easyHome", v); _easy.value = v }

    /** App lock: a hash of the 4-digit PIN kept only on this phone, or null when the lock is off. */
    var pinHash: String?
        get() = sp.getString("s.pin", null)
        set(v) { sp.edit().putString("s.pin", v).apply() }

    /** Small yes/no marks, such as a card the person closed. */
    fun flag(key: String) = sp.getBoolean("f.$key", false)
    fun setFlag(key: String, v: Boolean = true) { sp.edit().putBoolean("f.$key", v).apply() }
    fun num(key: String, def: Int = 0) = sp.getInt("n.$key", def)
    fun setNum(key: String, v: Int) { sp.edit().putInt("n.$key", v).apply() }
    fun text(key: String): String? = sp.getString("s.$key", null)
    fun setText(key: String, v: String?) { sp.edit().putString("s.$key", v).apply() }
}
