package expo.modules.letturanotifiche

import android.app.NotificationManager
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LetturaNotificheModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val component: ComponentName
    get() = ComponentName(context, LetturaNotificheService::class.java)

  override fun definition() = ModuleDefinition {
    Name("LetturaNotifiche")

    Function("haAccesso") {
      hasAccess()
    }

    Function("apriImpostazioni") {
      openSettings()
    }

    AsyncFunction("leggi") { pacchetti: List<String>, promise: Promise ->
      if (!hasAccess()) {
        promise.reject("ERR_ACCESSO", "Accesso alle notifiche non concesso.", null)
      } else {
        LetturaNotificheService.read(
          context,
          pacchetti.toSet(),
          onResult = { promise.resolve(it) },
          onError = { promise.reject("ERR_LETTURA", it, null) },
        )
      }
    }
  }

  private fun hasAccess(): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      return manager.isNotificationListenerAccessGranted(component)
    }
    val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners")
    return enabled?.split(":")?.any { ComponentName.unflattenFromString(it) == component } == true
  }

  private fun openSettings() {
    val list = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
    val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(
        Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
        component.flattenToString(),
      )
    } else {
      list
    }
    try {
      context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (e: ActivityNotFoundException) {
      context.startActivity(list.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  }
}
