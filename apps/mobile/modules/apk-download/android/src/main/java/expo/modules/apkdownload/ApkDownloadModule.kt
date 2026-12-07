package expo.modules.apkdownload

import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import android.os.Environment
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * Downloads app updates with Android's DownloadManager. The system service keeps downloading
 * when the person leaves the screen or closes the app, retries after network drops, and shows
 * progress in the notification shade. The file goes to the app's own external files folder,
 * which needs no storage permission.
 */
class ApkDownloadModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val manager: DownloadManager
    get() = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager

  override fun definition() = ModuleDefinition {
    Name("ApkDownload")

    Function("start") { url: String, fileName: String, title: String, description: String ->
      // Replace any earlier file of the same name (DownloadManager would otherwise add "-1").
      context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)?.let { File(it, fileName).delete() }
      val request = DownloadManager.Request(Uri.parse(url))
        .setTitle(title)
        .setDescription(description)
        .setMimeType("application/vnd.android.package-archive")
        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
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
  }
}
