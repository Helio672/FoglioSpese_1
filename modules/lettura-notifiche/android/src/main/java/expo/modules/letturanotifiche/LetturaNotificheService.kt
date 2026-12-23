package expo.modules.letturanotifiche

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Legge la tendina solo su richiesta. Android collega il servizio da solo quando
 * l'accesso è concesso (e dopo un riavvio): se nessuno ha chiesto una lettura,
 * si scollega subito. Non reagisce alle notifiche in arrivo e non salva nulla.
 */
class LetturaNotificheService : NotificationListenerService() {
  override fun onListenerConnected() {
    instance = this
    if (pending.isEmpty()) release() else deliver(this)
  }

  override fun onListenerDisconnected() {
    if (instance === this) instance = null
  }

  override fun onDestroy() {
    if (instance === this) instance = null
    super.onDestroy()
  }

  private fun release() {
    instance = null
    requestUnbind()
  }

  private class Request(
    val packages: Set<String>,
    val onResult: (List<Map<String, Any?>>) -> Unit,
    val onError: (String) -> Unit,
  )

  companion object {
    private const val TIMEOUT_MS = 8000L

    private val main = Handler(Looper.getMainLooper())

    // Toccati solo dal thread principale, come le callback del servizio.
    private var instance: LetturaNotificheService? = null
    private val pending = mutableListOf<Request>()

    fun read(
      context: Context,
      packages: Set<String>,
      onResult: (List<Map<String, Any?>>) -> Unit,
      onError: (String) -> Unit,
    ) {
      val appContext = context.applicationContext
      main.post {
        val request = Request(packages, onResult, onError)
        pending.add(request)
        val service = instance
        if (service != null) {
          deliver(service)
          return@post
        }
        requestRebind(ComponentName(appContext, LetturaNotificheService::class.java))
        main.postDelayed({
          if (pending.remove(request)) {
            request.onError("Android non ha collegato la lettura delle notifiche.")
          }
        }, TIMEOUT_MS)
      }
    }

    private fun deliver(service: LetturaNotificheService) {
      val requests = pending.toList()
      pending.clear()
      try {
        val active = service.activeNotifications.orEmpty()
        for (request in requests) {
          // Il filtro è qui: le notifiche delle altre app non arrivano mai a JavaScript.
          request.onResult(
            active
              .filter { it.packageName in request.packages && !isGroupSummary(it) }
              .map { toMap(it) },
          )
        }
      } catch (e: SecurityException) {
        requests.forEach { it.onError("Android ha negato la lettura delle notifiche.") }
      } finally {
        service.release()
      }
    }

    private fun isGroupSummary(sbn: StatusBarNotification): Boolean =
      sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0

    private fun toMap(sbn: StatusBarNotification): Map<String, Any?> {
      val extras = sbn.notification.extras
      return mapOf(
        "pacchetto" to sbn.packageName,
        "titolo" to extras.getCharSequence(Notification.EXTRA_TITLE)?.toString(),
        "testo" to extras.getCharSequence(Notification.EXTRA_TEXT)?.toString(),
        "testoEsteso" to extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString(),
        "righe" to extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)?.map { it.toString() },
        "ricevutaIl" to sbn.postTime.toDouble(),
      )
    }
  }
}
