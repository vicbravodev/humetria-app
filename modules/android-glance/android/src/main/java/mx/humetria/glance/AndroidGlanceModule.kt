package mx.humetria.glance

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** The day for the widget «Mi día» and the tile «Marcar»: what lib/glance.ts gives, saved here and drawn at once. */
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
  }
}
