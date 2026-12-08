package mx.humetria.glance

import android.os.Build
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** The day for the widget «Mi día», the tile «Marcar» and the Live Update: what lib/glance.ts gives, saved here and drawn at once. */
class AndroidGlanceModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AndroidGlance")

    Function("show") { glance: Map<String, Any?> ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      fun text(key: String): String = glance[key] as? String ?: ""
      GlanceStore.save(context, Glance(text("state"), text("title"), text("detail"), text("next"), text("url").ifEmpty { "humetria://" }))
      DayWidgetProvider.redraw(context)
      DayTileService.refresh(context)
    }

    Function("liveUpdates") { LiveDay.supported() }

    Function("showLive") { glance: Map<String, Any?> ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      if (Build.VERSION.SDK_INT >= 36) LiveDay.show(context, glance)
    }

    Function("hideLive") {
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      LiveDay.hide(context)
    }
  }
}
