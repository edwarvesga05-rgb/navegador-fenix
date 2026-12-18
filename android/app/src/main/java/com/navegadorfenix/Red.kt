package com.navegadorfenix

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.webkit.CookieManager
import android.webkit.URLUtil
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.concurrent.thread

object Red {
  /** Petición GET por la VPN si está activa. Sigue redirecciones recalculando las cookies de cada sitio. */
  fun abrir(url: String, ua: String? = null, referer: String? = null, cookies: CookieManager? = null): HttpURLConnection {
    var u = URL(url)
    repeat(10) {
      if (u.protocol != "http" && u.protocol != "https") throw Exception("Dirección no válida")
      val c = u.openConnection(Vpn.proxyPropio()) as HttpURLConnection
      c.instanceFollowRedirects = false; c.connectTimeout = 20000; c.readTimeout = 60000
      ua?.let { c.setRequestProperty("User-Agent", it) }; referer?.let { c.setRequestProperty("Referer", it) }
      cookies?.getCookie(u.toString())?.let { c.setRequestProperty("Cookie", it) }
      val r = c.responseCode
      if (r in 301..308 && r != 304) { val d = URL(u, c.getHeaderField("Location") ?: throw Exception("Redirección vacía")); c.disconnect(); if (u.protocol == "https" && d.protocol == "http") throw Exception("Redirección insegura"); u = d }
      else if (r == 200) return c else { c.disconnect(); throw Exception("El servidor respondió $r") }
    }
    throw Exception("Demasiadas redirecciones")
  }
}

/** Descargas propias: el gestor de Android no pasaría por la VPN. */
object Descargas {
  class D(val id: Int, var nombre: String, val url: String, val privada: Boolean) { @Volatile var estado = "progreso"; @Volatile var recibido = 0L; @Volatile var total = 0L; @Volatile var uri: Uri? = null; var mime = "application/octet-stream"; @Volatile var cancelar = false
    fun json(): JSONObject = JSONObject().put("id", id).put("nombre", nombre).put("url", url).put("estado", estado).put("recibido", recibido).put("total", total) }
  val lista = CopyOnWriteArrayList<D>(); private var n = 0
  var alCambiar: (D, Boolean) -> Unit = { _, _ -> }
  fun json() = JSONArray(lista.map { it.json() })

  fun iniciar(url: String, ua: String, disp: String?, mime: String?, referer: String?, cookies: CookieManager, privada: Boolean): D {
    val d = D(++n, URLUtil.guessFileName(url, disp, mime).replace(Regex("[\\\\/:*?\"<>|\\u0000-\\u001f]"), "_"), if (url.startsWith("data:")) "data:" else url, privada)
    if (!mime.isNullOrEmpty()) d.mime = mime.substringBefore(';')
    lista.add(0, d); alCambiar(d, false)
    thread {
      val app = Datos.app; var archivo: File? = null
      try {
        val salida: OutputStream
        if (Build.VERSION.SDK_INT >= 29) {
          val v = ContentValues().apply { put(MediaStore.Downloads.DISPLAY_NAME, d.nombre); put(MediaStore.Downloads.MIME_TYPE, d.mime); put(MediaStore.Downloads.IS_PENDING, 1) }
          d.uri = app.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v) ?: throw Exception("Sin espacio")
          salida = app.contentResolver.openOutputStream(d.uri!!)!!
        } else { archivo = File(app.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), d.nombre); salida = archivo.outputStream() }
        salida.use { o ->
          if (url.startsWith("data:")) {
            val b = if (";base64," in url.take(200)) android.util.Base64.decode(url.substringAfter(','), android.util.Base64.DEFAULT) else Uri.decode(url.substringAfter(',')).toByteArray()
            o.write(b); d.recibido = b.size.toLong()
          } else {
            val c = Red.abrir(url, ua, referer, cookies); d.total = c.contentLengthLong.coerceAtLeast(0)
            val b = ByteArray(65536); var aviso = 0L
            c.inputStream.use { i -> while (true) { if (d.cancelar) throw InterruptedException(); val k = i.read(b); if (k < 0) break; o.write(b, 0, k); d.recibido += k
              val t = System.currentTimeMillis(); if (t - aviso > 400) { aviso = t; enPrincipal { alCambiar(d, false) } } } }
            if (d.total > 0 && d.recibido != d.total) throw Exception("Incompleta")
          }
        }
        if (Build.VERSION.SDK_INT >= 29) app.contentResolver.update(d.uri!!, ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }, null, null)
        d.estado = "lista"
      } catch (e: Exception) {
        d.estado = if (d.cancelar) "cancelada" else "fallida"
        d.uri?.let { try { app.contentResolver.delete(it, null, null) } catch (x: Exception) {} }; archivo?.delete(); d.uri = null
      }
      enPrincipal { alCambiar(d, true) }
    }
    return d
  }
}

/** Busca versiones nuevas de la app en GitHub. El motor Chromium lo actualiza Google Play por su cuenta. */
object Actualizador {
  private const val API = "https://api.github.com/repos/edwarvesga05-rgb/navegador-fenix/releases?per_page=30"
  @Volatile var fase = "al-dia"; private set
  var version = ""; private set
  private var porcentaje = 0; private var mensaje = ""; private var revisado = 0L; private var apk: File? = null
  var alCambiar: () -> Unit = {}
  fun json(): JSONObject = JSONObject().put("fase", fase).put("version", version).put("porcentaje", porcentaje).put("revisado", revisado).put("mensaje", mensaje)
  private fun poner(f: String) { fase = f; enPrincipal { alCambiar() } }
  private fun mayor(a: String, b: String): Boolean { val x = a.split('.').map { it.toIntOrNull() ?: 0 }; val y = b.split('.').map { it.toIntOrNull() ?: 0 }; for (i in 0 until 3) { val p = x.getOrElse(i) { 0 }; val q = y.getOrElse(i) { 0 }; if (p != q) return p > q }; return false }
  fun buscar(manual: Boolean = false) {
    if (fase in listOf("buscando", "descargando", "lista") || (!manual && System.currentTimeMillis() - revisado < 4 * 3600_000L)) return
    poner("buscando")
    thread {
      try {
        val r = JSONArray(Red.abrir(API, "NavegadorFenix").inputStream.bufferedReader().use { it.readText() }).objetos()
          .filter { it.getString("tag_name").startsWith("android-v") && !it.optBoolean("draft") }.map { it.getString("tag_name").removePrefix("android-v") to it }
          .filter { mayor(it.first, BuildConfig.VERSION_NAME) }.reduceOrNull { a, b -> if (mayor(b.first, a.first)) b else a }
        revisado = System.currentTimeMillis()
        val bien = r?.second?.getJSONArray("assets")?.objetos()?.find { it.getString("name").endsWith(".apk") }
        if (bien == null) { poner("al-dia"); return@thread }
        version = r.first; porcentaje = 0; poner("descargando")
        val f = File(Datos.app.cacheDir, "fenix.apk"); val c = Red.abrir(bien.getString("browser_download_url"), "NavegadorFenix"); val total = c.contentLengthLong; var n = 0L
        c.inputStream.use { i -> f.outputStream().use { o -> val b = ByteArray(65536); while (true) { val k = i.read(b); if (k < 0) break; o.write(b, 0, k); n += k; val p = if (total > 0) (n * 100 / total).toInt() else 0; if (p != porcentaje) { porcentaje = p; enPrincipal { alCambiar() } } } } }
        apk = f; poner("lista")
      } catch (e: Exception) { mensaje = "No se pudo buscar o descargar la actualización. Se volverá a intentar."; poner("error") }
    }
  }
  /** Android comprueba que la firma sea la misma y pide confirmación al usuario. */
  fun instalar() {
    val f = apk ?: return; val app = Datos.app
    thread {
      val pi = app.packageManager.packageInstaller
      val id = pi.createSession(PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply { setAppPackageName(app.packageName) })
      pi.openSession(id).use { s ->
        s.openWrite("fenix.apk", 0, f.length()).use { o -> f.inputStream().use { it.copyTo(o) }; s.fsync(o) }
        val marca = PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
        s.commit(PendingIntent.getBroadcast(app, id, Intent(app, RespuestaInstalacion::class.java), marca).intentSender)
      }
    }
  }
}
class RespuestaInstalacion : BroadcastReceiver() {
  override fun onReceive(c: Context, i: Intent) {
    if (i.getIntExtra(PackageInstaller.EXTRA_STATUS, -1) != PackageInstaller.STATUS_PENDING_USER_ACTION) return
    @Suppress("DEPRECATION") val x = i.getParcelableExtra<Intent>(Intent.EXTRA_INTENT) ?: return
    c.startActivity(x.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }
}
