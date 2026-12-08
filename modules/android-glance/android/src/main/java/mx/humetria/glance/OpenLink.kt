package mx.humetria.glance

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri

/** Opens the app at the glance's link (`humetria://mark?type=…`), as a tap on the iPhone widget does. */
object OpenLink {
  fun intent(context: Context, url: String): Intent =
    Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
      setPackage(context.packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }

  fun pending(context: Context, url: String, request: Int): PendingIntent =
    PendingIntent.getActivity(context, request, intent(context, url), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
}
