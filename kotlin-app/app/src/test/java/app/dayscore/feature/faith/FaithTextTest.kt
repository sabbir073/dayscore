package app.dayscore.feature.faith

import org.junit.Assert.assertEquals
import org.junit.Test

class FaithTextTest {
    @Test fun sourcesReadInBangla() {
        assertEquals("কুরআন ২:১৫২", faithRef("Qur’an 2:152", "bn"))
        assertEquals("কুরআন ২১:৮৭; জামে তিরমিযি ৩৫০৫", faithRef("Quran 21:87; Sunan at-Tirmidhi 3505", "bn"))
        assertEquals("সহিহ বুখারি ৭৫৭", faithRef("Sahih al-Bukhari 757 (the Prophet’s teaching of the prayer)", "bn"))
        assertEquals("মথি ৭:১২", faithRef("Matthew 7:12", "bn"))
        assertEquals("Matthew 7:12", faithRef("Matthew 7:12", "en"))
    }
}
