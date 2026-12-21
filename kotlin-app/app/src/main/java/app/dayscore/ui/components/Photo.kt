package app.dayscore.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import app.dayscore.BuildConfig
import app.dayscore.R
import app.dayscore.ui.theme.Theme
import coil3.compose.AsyncImage

/** The server sends either a full address or a short picture key ("place-sajek"); keys live under /media. */
fun mediaUrl(v: String): String = when {
    v.startsWith("http") -> v
    v.startsWith("/") -> BuildConfig.API_BASE + v
    else -> BuildConfig.API_BASE + "/media/" + v
}

/** A server picture on a soft tinted ground, so a slow or missing picture never shows as an empty white box. */
@Composable
fun Photo(src: String, modifier: Modifier = Modifier) =
    Box(modifier.background(Theme.c.brandSoft), contentAlignment = Alignment.Center) {
        Ic(R.drawable.ic_map_pin, tint = Theme.c.brand, size = 28.dp)
        AsyncImage(mediaUrl(src), null, Modifier.matchParentSize(), contentScale = ContentScale.Crop)
    }
