package app.dayscore.core.util

import app.dayscore.core.net.ApiError
import org.junit.Assert.assertEquals
import org.junit.Test

class ErrorsTest {
    @Test fun knownUnknownAndAlreadyBangla() {
        assertEquals("আপনি এখনো কোনো পরিবারে নেই।", userMessage(ApiError("You are not in a family yet", 404), "bn"))
        assertEquals("এটি আর পাওয়া যাচ্ছে না।", userMessage(ApiError("Dish not found", 404), "bn"))
        assertEquals("আগেই বাংলা", userMessage(ApiError("আগেই বাংলা", 400), "bn"))
        assertEquals("Dish not found", userMessage(ApiError("Dish not found", 404), "en"))
    }
}
