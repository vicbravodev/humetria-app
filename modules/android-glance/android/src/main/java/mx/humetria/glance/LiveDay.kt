package mx.humetria.glance

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.graphics.Color
import android.graphics.drawable.Icon
import android.os.Build
import androidx.annotation.RequiresApi
import java.time.Instant

/**
 * The open day as a Live Update (Android 16, API 36): the time worked in a chip on the status bar and the day on the locked
 * screen, as the Live Activity does on the iPhone. Android promotes it only if it is ongoing, has a title, is not colorized and
 * uses ProgressStyle (https://developer.android.com/develop/ui/views/notifications/live-update). A tap only opens Hoy.
 */
object LiveDay {
  private const val CHANNEL = "day-live"
  private const val TAG = "day-ongoing"
  private const val ID = 1
  private const val FULL = 1000

  /** Framework key behind `NotificationCompat.Builder.setRequestPromotedOngoing`. */
  private const val REQUEST_PROMOTED = "android.requestPromotedOngoing"

  fun supported(): Boolean = Build.VERSION.SDK_INT >= 36

  @RequiresApi(36)
  fun show(context: Context, glance: Map<String, Any?>) {
    fun text(key: String): String = glance[key] as? String ?: ""
    val manager = context.getSystemService(NotificationManager::class.java) ?: return
    ensureChannel(manager)
    val color = runCatching { Color.parseColor(text("band")) }.getOrDefault(Color.parseColor("#1F6F5C"))
    val share = ((glance["share"] as? Number)?.toDouble() ?: 0.0).coerceIn(0.0, 1.0)
    val next = text("next")
    val style = Notification.ProgressStyle()
      .setStyledByProgress(false)
      .setProgressSegments(listOf(Notification.ProgressStyle.Segment(FULL).setColor(color)))
      .setProgress((share * FULL).toInt())
      .setProgressTrackerIcon(Icon.createWithResource(context, R.drawable.humetria_tile))
    val builder = Notification.Builder(context, CHANNEL)
      .setSmallIcon(R.drawable.humetria_tile)
      .setContentTitle(text("title"))
      .setContentText(if (next.isEmpty()) text("detail") else "${text("detail")} · Siguiente: $next")
      .setSubText(text("company"))
      .setColor(color)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setCategory(Notification.CATEGORY_PROGRESS)
      .setContentIntent(OpenLink.pending(context, text("url").ifEmpty { "humetria://" }, ID))
      .setStyle(style)
    val from = text("timerFrom")
    if (from.isNotEmpty()) {
      // The chip counts the time worked (or, in the lunch, the lunch) by itself, without the app awake.
      builder.setWhen(Instant.parse(from).toEpochMilli()).setShowWhen(true).setUsesChronometer(true)
    }
    builder.extras.putBoolean(REQUEST_PROMOTED, true)
    manager.notify(TAG, ID, builder.build())
  }

  fun hide(context: Context) {
    context.getSystemService(NotificationManager::class.java)?.cancel(TAG, ID)
  }

  /** Silent, but not MIN: Android never promotes a notification of a MIN channel. */
  private fun ensureChannel(manager: NotificationManager) {
    if (manager.getNotificationChannel(CHANNEL) != null) return
    val channel = NotificationChannel(CHANNEL, "Mi jornada en vivo", NotificationManager.IMPORTANCE_DEFAULT).apply {
      description = "Su tiempo y su siguiente paso mientras trabaja"
      setSound(null, null)
      enableVibration(false)
      setShowBadge(false)
    }
    manager.createNotificationChannel(channel)
  }
}
