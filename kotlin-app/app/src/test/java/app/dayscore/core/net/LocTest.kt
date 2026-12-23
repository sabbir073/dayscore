package app.dayscore.core.net

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Test

class LocTest {
    private fun j(s: String) = Json.parseToJsonElement(s)

    @Test fun readsPlainAndWrappedText() {
        assertEquals("হাঁটুন", j("""{"en":"Walk","bn":"হাঁটুন"}""").loc("bn"))
        assertEquals("হাঁটুন", j("""{"text":{"en":"Walk","bn":"হাঁটুন"}}""").loc("bn"))
        assertEquals("Walk", j(""""Walk"""").loc("bn"))
        assertEquals("", j("{}").loc("bn"))
    }
}
