package mx.humetria.glance

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.view.View
import android.widget.RemoteViews

/** «Mi día» on the home screen, drawn from what the app last saved; it changes only when the day does. */
class DayWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    draw(context, manager, ids)
  }

  companion object {
    fun redraw(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, DayWidgetProvider::class.java))
      if (ids.isNotEmpty()) draw(context, manager, ids)
    }

    private fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
      val glance = GlanceStore.read(context)
      val views = RemoteViews(context.packageName, R.layout.humetria_day_widget)
      views.setTextViewText(R.id.humetria_widget_title, glance.title)
      views.setTextViewText(R.id.humetria_widget_detail, glance.detail)
      views.setViewVisibility(R.id.humetria_widget_detail, if (glance.detail.isEmpty()) View.GONE else View.VISIBLE)
      views.setTextViewText(R.id.humetria_widget_next, if (glance.next.isEmpty()) "" else "Siguiente: ${glance.next}")
      views.setViewVisibility(R.id.humetria_widget_next, if (glance.next.isEmpty()) View.GONE else View.VISIBLE)
      views.setOnClickPendingIntent(R.id.humetria_widget_root, OpenLink.pending(context, glance.url, 1))
      manager.updateAppWidget(ids, views)
    }
  }
}
