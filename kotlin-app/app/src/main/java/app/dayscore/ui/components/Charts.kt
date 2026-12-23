package app.dayscore.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.dayscore.ui.theme.Theme
import app.dayscore.ui.theme.num

/** The score ring of Figma 16: brand arc over an empty track, number in the middle. */
@Composable
fun ScoreRing(score: Int, size: Dp = 160.dp, stroke: Dp = 18.dp, label: String) {
    val c = Theme.c
    Box(Modifier.size(size).semantics { contentDescription = label }, contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(size)) {
            val w = stroke.toPx(); val inset = w / 2
            val arc = Size(this.size.width - w, this.size.height - w)
            drawArc(c.track, 0f, 360f, false, Offset(inset, inset), arc, style = Stroke(w))
            drawArc(c.brand, -90f, 360f * score.coerceIn(0, 100) / 100f, false, Offset(inset, inset), arc, style = Stroke(w, cap = StrokeCap.Round))
        }
        Tx(num(score), Theme.type.score.copy(fontSize = Theme.type.score.fontSize * (size.value / 160f)))
    }
}

/** Rounded bars, one per day; null days show as an empty bar. */
@Composable
fun Bars(values: List<Int?>, labels: List<String>, color: Color = Theme.c.brand, height: Dp = 96.dp, max: Int = 100) {
    val c = Theme.c
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        values.forEachIndexed { i, v ->
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Box(Modifier.size(28.dp, height), contentAlignment = Alignment.BottomCenter) {
                    val f = ((v ?: 0).toFloat() / max).coerceIn(0.08f, 1f)
                    Box(Modifier.fillMaxWidth().fillMaxHeight(f).clip(RoundedCornerShape(10.dp)).background(if (v == null) c.track else color))
                }
                Gap(6.dp)
                Tx(labels.getOrElse(i) { "" }, Theme.type.caption, color = c.text2)
            }
        }
    }
}

/** A thin progress bar. */
@Composable
fun Progress(f: Float, color: Color = Theme.c.brand, modifier: Modifier = Modifier, h: Dp = 8.dp) =
    Box(modifier.fillMaxWidth().height(h).clip(CircleShape).background(Theme.c.track)) {
        Box(Modifier.fillMaxWidth(f.coerceIn(0f, 1f)).fillMaxHeight().clip(CircleShape).background(color))
    }

/** A soft area line chart (score trend). */
@Composable
fun AreaChart(points: List<Int>, modifier: Modifier = Modifier, color: Color = Theme.c.brand) {
    Canvas(modifier.fillMaxWidth().height(110.dp)) {
        if (points.size < 2) return@Canvas
        val mx = (points.maxOrNull() ?: 100).coerceAtLeast(1).toFloat()
        val dx = size.width / (points.size - 1)
        val line = Path(); val area = Path()
        points.forEachIndexed { i, p ->
            val x = i * dx; val y = size.height * (1 - p / mx * .85f)
            if (i == 0) { line.moveTo(x, y); area.moveTo(x, size.height); area.lineTo(x, y) } else { line.lineTo(x, y); area.lineTo(x, y) }
        }
        area.lineTo(size.width, size.height); area.close()
        drawPath(area, Brush.verticalGradient(listOf(color.copy(alpha = .25f), color.copy(alpha = .03f))))
        drawPath(line, color, style = Stroke(3.dp.toPx(), cap = StrokeCap.Round))
    }
}
