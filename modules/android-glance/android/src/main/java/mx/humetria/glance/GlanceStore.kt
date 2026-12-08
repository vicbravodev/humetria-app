package mx.humetria.glance

import android.content.Context

/** The day as the app last saw it: state, title, detail, next step and the link a tap opens. Never hours worked. */
data class Glance(val state: String, val title: String, val detail: String, val next: String, val url: String) {
  val isOpen: Boolean get() = state == "working" || state == "on_break"
}

object GlanceStore {
  private const val FILE = "humetria_glance"

  fun save(context: Context, glance: Glance) {
    context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit()
      .putString("state", glance.state)
      .putString("title", glance.title)
      .putString("detail", glance.detail)
      .putString("next", glance.next)
      .putString("url", glance.url)
      .apply()
  }

  fun read(context: Context): Glance {
    val prefs = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
    return Glance(
      state = prefs.getString("state", "none") ?: "none",
      title = prefs.getString("title", null) ?: context.getString(R.string.humetria_open),
      detail = prefs.getString("detail", "") ?: "",
      next = prefs.getString("next", "") ?: "",
      url = prefs.getString("url", "humetria://") ?: "humetria://",
    )
  }
}
