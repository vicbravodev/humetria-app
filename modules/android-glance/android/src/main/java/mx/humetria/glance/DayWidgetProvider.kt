package mx.humetria.glance

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.view.View
import android.widget.RemoteViews

/** «Mi día» on the home screen, drawn from what the app last saved; it changes only when the day does. */
class DayWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    draw(context, manager, ids)
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
    draw(context, manager, intArrayOf(id))
  }

  companion object {
    fun redraw(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, DayWidgetProvider::class.java))
      if (ids.isNotEmpty()) draw(context, manager, ids)
    }

    private fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
      val glance = GlanceStore.read(context)
      ids.forEach { id -> manager.updateAppWidget(id, views(context, manager, id, glance)) }
    }

    /** One row high: the state and the next step. Two or more: the state large, its detail and a wide button. */
    private fun views(context: Context, manager: AppWidgetManager, id: Int, glance: Glance): RemoteViews {
      val row = fill(context, R.layout.humetria_day_widget, glance, false)
      val tall = fill(context, R.layout.humetria_day_widget_tall, glance, true)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        return RemoteViews(mapOf(SizeF(110f, 40f) to row, SizeF(110f, 100f) to tall))
      }
      val height = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110)
      return if (height < 100) row else tall
    }

    private fun badge(state: String): Int = when (state) {
      "working" -> R.drawable.humetria_widget_working
      "on_break" -> R.drawable.humetria_widget_break
      "finished" -> R.drawable.humetria_widget_finished
      else -> R.drawable.humetria_widget_waiting
    }

    private fun fill(context: Context, layout: Int, glance: Glance, tall: Boolean): RemoteViews {
      val views = RemoteViews(context.packageName, layout)
      views.setTextViewText(R.id.humetria_widget_title, glance.title)
      views.setImageViewResource(R.id.humetria_widget_badge, badge(glance.state))
      if (tall) {
        views.setTextViewText(R.id.humetria_widget_detail, glance.detail)
        views.setViewVisibility(R.id.humetria_widget_detail, if (glance.detail.isEmpty()) View.GONE else View.VISIBLE)
      }
      val next = when {
        glance.next.isEmpty() -> ""
        tall -> glance.next
        else -> "Siguiente: ${glance.next}"
      }
      views.setTextViewText(R.id.humetria_widget_next, next)
      views.setViewVisibility(R.id.humetria_widget_next, if (next.isEmpty()) View.GONE else View.VISIBLE)
      if (tall) views.setViewVisibility(R.id.humetria_widget_hint, if (next.isEmpty()) View.VISIBLE else View.GONE)
      views.setOnClickPendingIntent(R.id.humetria_widget_root, OpenLink.pending(context, glance.url, 1))
      return views
    }
  }
}
