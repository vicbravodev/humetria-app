package mx.humetria.glance

import android.annotation.SuppressLint
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/** «Marcar» in quick settings: says the state and opens the next step, which the app asks to confirm with the finger. */
class DayTileService : TileService() {
  override fun onStartListening() {
    super.onStartListening()
    val tile = qsTile ?: return
    val glance = GlanceStore.read(this)
    tile.label = if (glance.next.isEmpty()) "Humetría" else glance.next
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) tile.subtitle = glance.title
    tile.state = if (glance.isOpen) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
    tile.updateTile()
  }

  @SuppressLint("StartActivityAndCollapseDeprecated")
  @Suppress("DEPRECATION")
  override fun onClick() {
    super.onClick()
    val url = GlanceStore.read(this).url
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startActivityAndCollapse(OpenLink.pending(this, url, 2))
    } else {
      startActivityAndCollapse(OpenLink.intent(this, url))
    }
  }

  companion object {
    fun refresh(context: Context) {
      TileService.requestListeningState(context, ComponentName(context, DayTileService::class.java))
    }
  }
}
