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
/** A part that is built in a later wave. */
@Serializable data class Soon(val title: String)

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
        l.startsWith("/faith") -> nav.navigate(FaithSpace)
        else -> nav.navigate(Soon(l.trim('/').substringBefore('/').replace('-', ' ').replaceFirstChar { it.uppercase() }))
    }
}
