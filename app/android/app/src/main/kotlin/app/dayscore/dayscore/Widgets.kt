package app.dayscore.dayscore

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.SharedPreferences
import android.net.Uri
import android.widget.RemoteViews
import es.antonborri.home_widget.HomeWidgetLaunchIntent
import es.antonborri.home_widget.HomeWidgetProvider

/** Phase 4 6.10: today's score on the home screen. The app writes "score", "done", "total" and "label" through home_widget. */
class ScoreWidget : HomeWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray, widgetData: SharedPreferences) {
        for (id in appWidgetIds) {
            val v = RemoteViews(context.packageName, R.layout.widget_score)
            v.setTextViewText(R.id.big, widgetData.getString("score", "–"))
            v.setTextViewText(R.id.label, widgetData.getString("scoreLabel", "Today's score"))
            v.setTextViewText(R.id.sub, widgetData.getString("tasksLine", ""))
            v.setProgressBar(R.id.bar, 100, widgetData.getInt("scorePct", 0), false)
            v.setOnClickPendingIntent(R.id.root, HomeWidgetLaunchIntent.getActivity(context, MainActivity::class.java, Uri.parse("dayscore://home")))
            appWidgetManager.updateAppWidget(id, v)
        }
    }
}

/** Phase 4 6.10: today's steps on the home screen. */
class StepsWidget : HomeWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray, widgetData: SharedPreferences) {
        for (id in appWidgetIds) {
            val v = RemoteViews(context.packageName, R.layout.widget_score)
            v.setTextViewText(R.id.big, widgetData.getString("steps", "–"))
            v.setTextViewText(R.id.label, widgetData.getString("stepsLabel", "Steps today"))
            v.setTextViewText(R.id.sub, widgetData.getString("stepsGoalLine", ""))
            v.setProgressBar(R.id.bar, 100, widgetData.getInt("stepsPct", 0), false)
            v.setOnClickPendingIntent(R.id.root, HomeWidgetLaunchIntent.getActivity(context, MainActivity::class.java, Uri.parse("dayscore://steps")))
            appWidgetManager.updateAppWidget(id, v)
        }
    }
}
