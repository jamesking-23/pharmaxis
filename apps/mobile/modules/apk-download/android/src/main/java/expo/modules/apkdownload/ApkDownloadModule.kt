package expo.modules.apkdownload

import android.app.DownloadManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.os.Environment
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * Downloads app updates with Android's DownloadManager. The system service keeps downloading
 * when the person leaves the screen or closes the app, retries after network drops, and shows
 * progress in the notification shade. The file goes to the app's own external files folder,
 * which needs no storage permission.
 *
 * Also installs downloaded updates through Android's PackageInstaller session API. Once the app
 * itself is the installer of record (true after its first in-app install), Android 12+ lets it
 * install later updates of itself without asking (USER_ACTION_NOT_REQUIRED), so updates can be
 * applied quietly while the app is in the background. Android still checks the signature.
 */
class ApkDownloadModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val manager: DownloadManager
    get() = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager

  override fun definition() = ModuleDefinition {
    Name("ApkDownload")

    Function("start") { url: String, fileName: String, title: String, description: String, quiet: Boolean? ->
      // Replace any earlier file of the same name (DownloadManager would otherwise add "-1").
      context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)?.let { File(it, fileName).delete() }
      val request = DownloadManager.Request(Uri.parse(url))
        .setTitle(title)
        .setDescription(description)
        .setMimeType("application/vnd.android.package-archive")
        .setNotificationVisibility(
          if (quiet == true) DownloadManager.Request.VISIBILITY_HIDDEN
          else DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED
        )
        .setAllowedOverMetered(true)
        .setAllowedOverRoaming(true)
        .setDestinationInExternalFilesDir(context, Environment.DIRECTORY_DOWNLOADS, fileName)
      manager.enqueue(request).toString()
    }

    Function("status") { id: String ->
      val query = DownloadManager.Query().setFilterById(id.toLong())
      manager.query(query).use { c ->
        if (c == null || !c.moveToFirst()) {
          return@Function mapOf("status" to "missing", "downloaded" to 0.0, "total" to 0.0, "localUri" to null, "reason" to 0)
        }
        val status = when (c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))) {
          DownloadManager.STATUS_PENDING -> "pending"
          DownloadManager.STATUS_RUNNING -> "running"
          DownloadManager.STATUS_PAUSED -> "paused"
          DownloadManager.STATUS_SUCCESSFUL -> "successful"
          else -> "failed"
        }
        mapOf(
          "status" to status,
          "downloaded" to c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)).toDouble(),
          "total" to c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)).toDouble(),
          "localUri" to c.getString(c.getColumnIndexOrThrow(DownloadManager.COLUMN_LOCAL_URI)),
          "reason" to c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON)),
        )
      }
    }

    Function("cancel") { id: String ->
      manager.remove(id.toLong())
      Unit
    }

    /** True when Android will install an update of this app without asking the person. */
    Function("canInstallSilently") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return@Function false
      if (!context.packageManager.canRequestPackageInstalls()) return@Function false
      try {
        val source = context.packageManager.getInstallSourceInfo(context.packageName)
        source.installingPackageName == context.packageName
      } catch (e: Exception) {
        false
      }
    }

    /**
     * Installs the APK at `path`. `silent`: never show Android's confirmation; resolves
     * "needs-user" if Android would need to ask. Otherwise shows the confirmation screen.
     * Resolves "confirming", "needs-user" or "success" (the process is usually replaced first).
     */
    AsyncFunction("installSession") { path: String, silent: Boolean, promise: Promise ->
      val ctx = context
      val installer = ctx.packageManager.packageInstaller
      val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
      params.setAppPackageName(ctx.packageName)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        params.setRequireUserAction(
          if (silent) PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED
          else PackageInstaller.SessionParams.USER_ACTION_REQUIRED
        )
      }
      val file = java.io.File(path.removePrefix("file://"))
      if (!file.exists()) { promise.reject("ERR_NO_FILE", "The downloaded update is missing.", null); return@AsyncFunction }
      try {
        val sessionId = installer.createSession(params)
        installer.openSession(sessionId).use { session ->
          session.openWrite("base.apk", 0, file.length()).use { out ->
            file.inputStream().use { it.copyTo(out) }
            session.fsync(out)
          }
          val action = "${ctx.packageName}.UPDATE_INSTALL_STATUS.$sessionId"
          val receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context, intent: Intent) {
              val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
              when (status) {
                PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                  if (silent) {
                    try { installer.abandonSession(sessionId) } catch (_: Exception) {}
                    promise.resolve("needs-user")
                  } else {
                    @Suppress("DEPRECATION")
                    val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
                    if (confirm != null) {
                      confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                      c.startActivity(confirm)
                    }
                    promise.resolve("confirming")
                  }
                  // The final result arrives later as a second broadcast; it is not needed.
                  try { c.unregisterReceiver(this) } catch (_: Exception) {}
                }
                PackageInstaller.STATUS_SUCCESS -> {
                  try { c.unregisterReceiver(this) } catch (_: Exception) {}
                  promise.resolve("success")
                }
                else -> {
                  try { c.unregisterReceiver(this) } catch (_: Exception) {}
                  val message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "Android could not install the update."
                  promise.reject("ERR_INSTALL", message, null)
                }
              }
            }
          }
          val filter = IntentFilter(action)
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ctx.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
          } else {
            @Suppress("UnspecifiedRegisterReceiverFlag")
            ctx.registerReceiver(receiver, filter)
          }
          val flags = PendingIntent.FLAG_UPDATE_CURRENT or
            (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
          val pending = PendingIntent.getBroadcast(ctx, sessionId, Intent(action).setPackage(ctx.packageName), flags)
          session.commit(pending.intentSender)
        }
      } catch (e: Exception) {
        promise.reject("ERR_INSTALL", e.message ?: "Android could not start the installation.", e)
      }
    }
  }
}
