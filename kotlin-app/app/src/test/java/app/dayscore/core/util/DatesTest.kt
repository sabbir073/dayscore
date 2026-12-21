package app.dayscore.core.util

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate

class DatesTest {
    @Test fun clockSaysThePartOfTheDay() {
        assertEquals("সকাল ৬:৩০", clock("06:30", "bn"))
        assertEquals("দুপুর ২:৩০", clock("14:30", "bn"))
        assertEquals("রাত ১১:০০", clock("23:00", "bn"))
        assertEquals("রাত ১২:০৫", clock("00:05", "bn"))
        assertEquals("2:30 pm", clock("14:30", "en"))
        assertEquals("", clock(null, "bn"))
    }

    @Test fun yearlyDaysMoveToTheNextTime() {
        val today = LocalDate.of(2026, 12, 21)
        assertEquals("2027-12-16", nextYearly("2026-12-16", today))
        assertEquals("2027-02-21", nextYearly("2027-02-21", today))
        assertEquals("2026-12-21", nextYearly("1990-12-21", today))
    }

    @Test fun banglaDigitsBecomeNumbers() = assertEquals("01712 345", latinDigits("০১৭১২ ৩৪৫"))

    @Test fun monthNames() {
        assertEquals("অক্টোবর", monthName("2026-10", "bn"))
        assertEquals("Oct", monthShort("2026-10", "en"))
        assertEquals("", monthName(null, "bn"))
    }
}
