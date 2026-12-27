package com.navegadorfenix

import androidx.webkit.ProxyConfig
import androidx.webkit.ProxyController
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.URL
import java.util.TimeZone
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread

/** VPN Fénix: lleva todo el tráfico del navegador por WireGuard o por un proxy. */
object Vpn {
  data class Estado(val fase: String = "apagada", val ip: String = "", val pais: String = "", val antes: String = "", val zona: String = "", val idioma: String = "", val ciudad: String = "", val region: String = "", val mensaje: String = "", val bloqueando: Boolean = false) {
    fun json(): JSONObject = JSONObject().put("fase", fase).put("ip", ip).put("pais", pais).put("antes", antes).put("zona", zona).put("idioma", idioma).put("ciudad", ciudad).put("region", region).put("mensaje", mensaje).put("bloqueando", bloqueando)
  }
  @Volatile var estado = Estado(); private set
  var alCambiar: (Estado) -> Unit = {}
  var urlPrueba = "https://www.cloudflare.com/cdn-cgi/trace"
  var urlZona = "https://ipwho.is/?fields=success,country_code,timezone,city,region"
  var urlZona2 = "https://ipapi.co/json/" // respaldo si ipwho.is no da ciudad
  val activa get() = estado.fase != "apagada"
  private const val NEGRO = "socks://127.0.0.1:9" // destino muerto: con kill switch nada sale directo
  private val turno = AtomicInteger(); private var reintentos = 0
  @Volatile private var proceso: Process? = null
  @Volatile private var puerto = 0
  @Volatile private var rechazo = ""

  private fun poner(e: Estado) { estado = e; enPrincipal { alCambiar(e) } }
  private fun recordar(si: Boolean) { Datos.json.put("vpnEncendida", si); Datos.guardar() }

  /** Aplica el proxy a todos los WebView, incluidas las pestañas privadas, y espera a que esté en vigor. */
  private fun proxy(regla: String?) {
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE)) throw Exception("Actualiza Android System WebView en Play Store para usar la VPN.")
    val listo = CountDownLatch(1)
    principal.post {
      val c = ProxyController.getInstance()
      if (regla == null) c.clearProxyOverride({ it.run() }) { listo.countDown() }
      else c.setProxyOverride(ProxyConfig.Builder().addProxyRule(regla).build(), { it.run() }) { listo.countDown() }
    }
    if (!listo.await(10, TimeUnit.SECONDS)) throw Exception("No se pudo aplicar el proxy.")
  }
  /** Proxy para las descargas y consultas propias de la app. */
  fun proxyPropio(): Proxy = when {
    !activa -> Proxy.NO_PROXY
    puerto > 0 -> Proxy(Proxy.Type.SOCKS, InetSocketAddress("127.0.0.1", puerto))
    else -> throw Exception("La VPN está bloqueando la conexión.")
  }

  fun leerWireguard(t: String): JSONObject {
    val c = JSONObject().put("Modo", "wireguard").put("PrivateKey", "").put("Addresses", JSONArray()).put("DNS", JSONArray()).put("MTU", 0).put("Peers", JSONArray())
    var zona = ""; var p = JSONObject()
    fun lista(a: JSONArray, v: String, f: (String) -> Boolean = { true }) = v.split(',').map { it.trim() }.filter { it.isNotEmpty() && f(it) }.forEach { a.put(it) }
    for (l0 in t.lines()) {
      val l = l0.replace(Regex("[#;].*$"), "").trim(); if (l.isEmpty()) continue
      Regex("^\\[(\\w+)]$").find(l)?.let { zona = it.groupValues[1].lowercase(); if (zona == "peer") { p = JSONObject().put("PublicKey", "").put("PresharedKey", "").put("Endpoint", "").put("AllowedIPs", JSONArray()).put("Keepalive", 0); c.getJSONArray("Peers").put(p) } }
      if ('=' !in l) continue
      val k = l.substringBefore('=').trim().lowercase(); val v = l.substringAfter('=').trim()
      if (zona == "interface") when (k) { "privatekey" -> c.put("PrivateKey", v); "address" -> lista(c.getJSONArray("Addresses"), v); "dns" -> lista(c.getJSONArray("DNS"), v) { Regex("[\\d.]+|[0-9a-fA-F:]+").matches(it) }; "mtu" -> c.put("MTU", v.toIntOrNull() ?: 0) }
      else if (zona == "peer") when (k) { "publickey" -> p.put("PublicKey", v); "presharedkey" -> p.put("PresharedKey", v); "endpoint" -> p.put("Endpoint", v); "allowedips" -> lista(p.getJSONArray("AllowedIPs"), v); "persistentkeepalive" -> p.put("Keepalive", v.toIntOrNull() ?: 0) }
    }
    if (c.getString("PrivateKey").isEmpty() || c.getJSONArray("Addresses").length() == 0) throw Exception("Al archivo le falta PrivateKey o Address en [Interface].")
    val ps = c.getJSONArray("Peers").objetos()
    if (ps.isEmpty() || ps.any { it.getString("PublicKey").isEmpty() || it.getString("Endpoint").isEmpty() }) throw Exception("Al archivo le falta PublicKey o Endpoint en [Peer].")
    if (c.getJSONArray("DNS").length() == 0) c.getJSONArray("DNS").put("1.1.1.1")
    return c
  }
  fun validar(c: JSONObject): JSONObject {
    val tipo = c.optString("tipo"); val nombre = c.optString("nombre").trim().take(80)
    if (tipo == "wireguard") { leerWireguard(c.getString("texto")); return JSONObject().put("tipo", tipo).put("texto", c.getString("texto")).put("nombre", nombre.ifEmpty { "WireGuard" }) }
    if (tipo !in listOf("pais", "socks5", "http", "https")) throw Exception("Tipo de conexión no válido.")
    val host = c.optString("host").trim().replace(Regex("^[a-z0-9]+://", RegexOption.IGNORE_CASE), "").substringBefore('/'); val pto = c.optString("puerto").trim().toIntOrNull() ?: 0
    if (!Regex("[\\w.-]+").matches(host)) throw Exception("Escribe la dirección del servidor, sin http:// ni barras.")
    if (pto !in 1..65535) throw Exception("El puerto debe estar entre 1 y 65535.")
    val r = JSONObject().put("tipo", tipo).put("host", host).put("puerto", pto).put("usuario", c.optString("usuario").trim()).put("clave", c.optString("clave").trim()).put("nombre", nombre.ifEmpty { "$host:$pto" })
    if (tipo != "pais") return r
    val u = r.getString("usuario").substringBefore("__"); if (u.isEmpty()) throw Exception("Escribe el usuario de tu cuenta.")
    return r.put("usuario", u).put("pais", c.optString("pais").takeIf { Regex("[a-z]{2}").matches(it) } ?: "")
  }

  private fun ayudante(c: JSONObject, mio: Int) {
    val tipo = c.getString("tipo")
    val conf = if (tipo == "wireguard") leerWireguard(c.getString("texto")) else {
      val u = c.optString("usuario"); val pais = c.optString("pais")
      JSONObject().put("Modo", if (tipo == "pais") "http" else tipo).put("Servidor", "${c.getString("host")}:${c.getInt("puerto")}")
        .put("Usuario", if (tipo == "pais" && pais.isNotEmpty()) "${u}__cr.$pais" else u).put("Clave", c.optString("clave"))
    }
    val p = ProcessBuilder(Datos.app.applicationInfo.nativeLibraryDir + "/libfenixvpn.so").redirectErrorStream(true).start()
    synchronized(this) { if (mio != turno.get()) { p.destroy(); return }; proceso = p }
    p.outputStream.write((conf.toString() + "\n").toByteArray()); p.outputStream.flush()
    val listo = CountDownLatch(1); var error = "El cliente VPN no respondió."
    thread(isDaemon = true) {
      try { p.inputStream.bufferedReader().forEachLine { l ->
        if (proceso !== p) return@forEachLine
        if (l.startsWith("LISTO ")) { puerto = l.substring(6).trim().toInt(); listo.countDown() }
        else if (l.startsWith("ERROR ")) { error = l.substring(6); listo.countDown() }
        else if (l.startsWith("RECHAZO ")) rechazo = l.substring(8)
      } } catch (e: Exception) {}
      val sano = puerto > 0; listo.countDown()
      if (proceso === p && mio == turno.get()) { proceso = null; puerto = 0; if (sano && estado.fase == "conectada") caida(c) }
    }
    listo.await(15, TimeUnit.SECONDS)
    if (puerto == 0) throw Exception(error)
  }
  private fun matar() { synchronized(this) { val p = proceso; proceso = null; puerto = 0; p?.destroy() } }

  private fun pedir(url: String, ms: Int, directo: Boolean = false): String {
    val c = URL(url).openConnection(if (directo) Proxy.NO_PROXY else proxyPropio()) as HttpURLConnection
    c.connectTimeout = ms; c.readTimeout = ms; c.useCaches = false; c.setRequestProperty("Connection", "close")
    try { if (c.responseCode != 200) throw Exception("comprobación"); return c.inputStream.bufferedReader().use { it.readText().take(100000) } } finally { c.disconnect() }
  }
  private fun ipPublica(directo: Boolean): Pair<String, String> {
    val t = pedir(urlPrueba, 20000, directo); fun v(k: String) = Regex("^$k=(.*)$", RegexOption.MULTILINE).find(t)?.groupValues?.get(1)?.trim() ?: ""
    return v("ip") to v("loc")
  }

  fun conectar(c: JSONObject, automatica: Boolean = false) {
    val mio = turno.incrementAndGet(); matar(); if (!automatica) reintentos = 0; rechazo = ""; recordar(true)
    val eraActiva = activa; val antes0 = estado.antes
    // Desde este instante la app se considera "activa": proxyPropio() ya no sale directo.
    poner(Estado("conectando", antes = antes0, bloqueando = eraActiva || automatica))
    thread {
      try {
        var antes = antes0
        if (!eraActiva && !automatica) { antes = try { ipPublica(true).first } catch (e: Exception) { "" }; if (mio != turno.get()) return@thread }
        proxy(NEGRO); poner(Estado("conectando", antes = antes, bloqueando = true))
        ayudante(c, mio); if (mio != turno.get()) return@thread
        proxy("socks://127.0.0.1:$puerto")
        val (ip, loc) = ipPublica(false); if (mio != turno.get()) return@thread // solo se marca "conectada" con tráfico real
        var zona = ""; var pais = loc; var ciudad = ""; var region = ""
        try { val j = JSONObject(pedir(urlZona, 8000)); zona = j.getJSONObject("timezone").getString("id").takeIf { it in TimeZone.getAvailableIDs() } ?: ""; pais = pais.ifEmpty { j.optString("country_code") }; ciudad = j.optString("city"); region = j.optString("region") } catch (e: Exception) {}
        if (ciudad.isEmpty()) try { val j = JSONObject(pedir(urlZona2, 8000)); if (zona.isEmpty()) zona = j.optString("timezone").takeIf { it in TimeZone.getAvailableIDs() } ?: ""; if (pais.isEmpty()) pais = j.optString("country_code"); ciudad = j.optString("city"); region = region.ifEmpty { j.optString("region") } } catch (e: Exception) {}
        if (mio != turno.get()) return@thread
        reintentos = 0; val pedido = c.optString("pais")
        poner(Estado("conectada", ip, pais, antes, zona, if (zona.isEmpty()) "" else Bloqueador.idioma(pais), ciudad, region, when {
          antes.isNotEmpty() && antes == ip -> "El servidor responde, pero tu IP pública no cambió."
          pedido.isNotEmpty() && pais.isNotEmpty() && pais.lowercase() != pedido -> "El servidor te dio una IP de otro país. Vuelve a conectar o prueba con otro."
          else -> "" }))
      } catch (e: Exception) {
        if (rechazo.isEmpty()) Thread.sleep(400) // el motivo del servidor llega por otro hilo
        if (mio == turno.get()) fallo(rechazo.ifEmpty { if (e is java.io.IOException || e.message == "comprobación") "El servidor no respondió. Revisa la configuración o prueba con otro." else e.message ?: "Error" })
      }
    }
  }
  private fun fallo(m: String) {
    matar(); val bloquear = Datos.aj("killSwitch")
    try { proxy(if (bloquear) NEGRO else null) } catch (e: Exception) {}
    if (!bloquear) recordar(false)
    poner(Estado(if (bloquear) "error" else "apagada", antes = estado.antes, mensaje = m, bloqueando = bloquear))
  }
  private fun caida(c: JSONObject) {
    if (reintentos++ < 3) conectar(c, true) else fallo("La VPN se desconectó.")
  }
  fun desconectar() {
    turno.incrementAndGet(); matar(); recordar(false)
    thread { try { proxy(null) } catch (e: Exception) {}; poner(Estado()) }
  }
  /** Al abrir la app: si la VPN estaba encendida, nada sale hasta que vuelva a conectar. */
  fun alAbrir() {
    if (activa) return
    val c = Datos.elegido() ?: return
    if (Datos.json.optBoolean("vpnEncendida") || Datos.aj("vpnAlIniciar")) {
      ProxyController.getInstance().setProxyOverride(ProxyConfig.Builder().addProxyRule(NEGRO).build(), { it.run() }) {}
      conectar(c, true)
    }
  }
}
