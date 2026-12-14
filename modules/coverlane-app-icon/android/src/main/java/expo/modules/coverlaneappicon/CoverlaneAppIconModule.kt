package expo.modules.coverlaneappicon

import android.content.ComponentName
import android.content.pm.PackageManager
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class CoverlaneAppIconModule : Module() {
  private val names = listOf("CoverlaneDefault", "CoverlaneSky", "CoverlaneCream", "CoverlaneCoral", "CoverlaneRose", "CoverlaneLavender")
  private val context get() = requireNotNull(appContext.reactContext)
  private fun component(name: String) = ComponentName(context.packageName, "${context.packageName}.$name")
  private fun current(): String? = names.firstOrNull { name ->
    val state = context.packageManager.getComponentEnabledSetting(component(name))
    state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED ||
      (state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && name == "CoverlaneDefault")
  }?.takeUnless { it == "CoverlaneDefault" }

  override fun definition() = ModuleDefinition {
    Name("CoverlaneAppIcon")
    AsyncFunction("getState") {
      mapOf("name" to current(), "supported" to true)
    }
    AsyncFunction("setIcon") { name: String? ->
      val selected = name ?: "CoverlaneDefault"
      require(selected in names) { "Unknown Coverlane icon." }
      val manager = context.packageManager
      val enabled = PackageManager.COMPONENT_ENABLED_STATE_ENABLED
      val disabled = PackageManager.COMPONENT_ENABLED_STATE_DISABLED
      val flags = PackageManager.DONT_KILL_APP
      if (Build.VERSION.SDK_INT >= 33) {
        // One atomic operation avoids a moment with no launcher entry.
        manager.setComponentEnabledSettings(names.map {
          PackageManager.ComponentEnabledSetting(component(it), if (it == selected) enabled else disabled, flags)
        })
      } else {
        manager.setComponentEnabledSetting(component(selected), enabled, flags)
        names.filter { it != selected }.forEach { manager.setComponentEnabledSetting(component(it), disabled, flags) }
      }
      name
    }
  }
}
