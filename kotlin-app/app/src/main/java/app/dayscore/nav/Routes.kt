package app.dayscore.nav

import androidx.compose.runtime.staticCompositionLocalOf
import androidx.navigation.NavHostController
import kotlinx.serialization.Serializable

/** Screens opened on top of the five tabs. */
@Serializable data object Main
@Serializable data object FaithSpace
@Serializable data object FaithOptIn
@Serializable data class TaskEdit(val id: String? = null)
@Serializable data object ManageTasks
@Serializable data class TaskDetail(val id: String)
@Serializable data object Notifications
@Serializable data object Search
@Serializable data object MoodLog
@Serializable data class Area(val name: String)
@Serializable data class ResEdit(val name: String, val id: String? = null)
@Serializable data object MedicineAdd
@Serializable data class VisitEdit(val id: String? = null)
@Serializable data class Player(val slug: String)
@Serializable data class FaithTool(val key: String)
@Serializable data class QuranRead(val n: Int, val ayah: Int = 1)
@Serializable data object StreakInfo
@Serializable data object WeeklyReview
@Serializable data object Goals
@Serializable data object History
@Serializable data object ScoreHelp
/** A part that is built in a later wave. */
@Serializable data class Settings(val key: String)
@Serializable data class Soon(val title: String)

/** Asks the main screen to switch tab (a link to /me or /settings opens Profile). */
object TabRequest { val next = kotlinx.coroutines.flow.MutableStateFlow<Int?>(null) }

val LocalNav = staticCompositionLocalOf<NavHostController> { error("No nav") }

/**
 * Opens a server link (the Flutter app's route names, used in notifications, search and Home tiles)
 * at the matching screen of this app. Parts not built yet open a plain "coming" page.
 */
fun openLink(nav: NavHostController, link: String?, id: String? = null, kind: String? = null) {
    val l = link ?: return
    when {
        kind == "TASK" && id != null -> nav.navigate(TaskDetail(id))
        l == "/home" || l == "/" -> nav.popBackStack(Main, inclusive = false)
        l.startsWith("/tasks/manage") || l == "/tasks" -> nav.navigate(ManageTasks)
        l == "/notifications" || l == "/inbox" -> nav.navigate(Notifications)
        l == "/mood" -> nav.navigate(MoodLog)
        l == "/streak" -> nav.navigate(StreakInfo)
        l.startsWith("/review") -> nav.navigate(WeeklyReview)
        l == "/goals" -> nav.navigate(Goals)
        l == "/profile/edit" -> nav.navigate(Settings("edit"))
        l == "/areas" || l == "/modules" -> nav.navigate(Settings("areas"))
        l == "/notification-settings" -> nav.navigate(Settings("notify"))
        l == "/settings/appearance" -> nav.navigate(Settings("look"))
        l == "/privacy" || l == "/devices" || l.startsWith("/privacy") -> nav.navigate(Settings("privacy"))
        l == "/premium" || l == "/subscription" || l == "/paywall" -> nav.navigate(Settings("premium"))
        l == "/help" -> nav.navigate(Settings("help"))
        l == "/about" -> nav.navigate(Settings("about"))
        l == "/settings" || l == "/me" || l == "/profile" -> { TabRequest.next.value = 4; nav.popBackStack(Main, inclusive = false) }
        l == "/history" || l == "/calendar" -> nav.navigate(History)
        l == "/quran" || l == "/dua-book" || l == "/duas" || l == "/hadith" || l == "/dhikr" || l == "/qada" || l == "/festivals" || l == "/reading-plans" || l == "/prayer-settings" || l == "/verse" ->
            nav.navigate(FaithTool(when (l) { "/quran" -> "quran"; "/dua-book", "/duas" -> "duas"; "/hadith" -> "hadith"; "/dhikr" -> "tasbih"; "/qada" -> "qada"; "/festivals" -> "days"; "/reading-plans" -> "plans"; "/prayer-settings" -> "prayer-settings"; else -> "message" }))
        l.startsWith("/quran/") -> nav.navigate(QuranRead(l.removePrefix("/quran/").substringBefore('/').toIntOrNull() ?: 1))
        l == "/faith/learn" -> nav.navigate(FaithTool("learn"))
        l.startsWith("/faith") -> nav.navigate(FaithSpace)
        l.startsWith("/play/") -> nav.navigate(Player(l.removePrefix("/play/")))
        l.startsWith("/health/medicines/new") -> nav.navigate(MedicineAdd)
        l == "/finance" || l == "/money" || l.startsWith("/finance/transactions") || l == "/finance/add" -> nav.navigate(Area("Money"))
        l == "/health" || l.startsWith("/health/medicines") || l == "/meds" || l.startsWith("/health/visits") || l == "/visits" -> nav.navigate(Area("Health"))
        l in listOf("/todos", "/todo", "/notes", "/note", "/reminders", "/shopping") -> nav.navigate(Area("Lists"))
        l in listOf("/mind", "/focus", "/study", "/sleep") -> nav.navigate(Area("Mind"))
        l in listOf("/food", "/water", "/food/log", "/meal-plan") -> nav.navigate(Area("Food"))
        l in listOf("/fitness", "/workouts", "/steps") -> nav.navigate(Area("Fitness"))
        l == "/trips" || l == "/tours" -> nav.navigate(Area("Trips"))
        l == "/chores" || l == "/bazar" -> nav.navigate(Area("Family"))
        else -> nav.navigate(Soon(l.trim('/').substringBefore('/').replace('-', ' ').replaceFirstChar { it.uppercase() }))
    }
}
