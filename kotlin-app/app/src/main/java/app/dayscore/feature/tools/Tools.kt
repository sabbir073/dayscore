package app.dayscore.feature.tools

import androidx.compose.runtime.Composable
import app.dayscore.feature.misc.SoonScreen

/** Opens a deeper tool by key; unknown keys show the plain "coming" page. */
@Composable
fun ToolScreen(key: String) {
    val (name, arg) = key.substringBefore(':') to key.substringAfter(':', "")
    when (name) {
        "programs" -> ProgramsScreen()
        "program" -> ProgramDetailScreen(arg)
        "gym" -> GymScreen()
        "diet" -> DietScreen()
        "trip" -> TripScreen(arg)
        "place" -> PlaceScreen(arg)
        "money-report" -> MoneyReportScreen()
        "family" -> FamilyScreen()
        "family-money" -> FamilyMoneyScreen()
        "kids" -> KidsScreen()
        "kid" -> KidScreen(arg)
        "sick" -> SickCareScreen()
        "cycle" -> CycleScreen()
        "pregnancy" -> PregnancyScreen()
        else -> SoonScreen(name)
    }
}
