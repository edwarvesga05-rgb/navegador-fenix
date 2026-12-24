package com.navegadorfenix

import android.annotation.SuppressLint
import android.provider.Settings
import org.json.JSONObject
import java.math.BigInteger
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import java.time.Instant
import kotlin.concurrent.thread

/** Licencias. Mismo formato de clave que en Windows y Mac: ver src/licencia.js. */
object Licencia {
  private const val ABC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; private const val DIA = 86400_000L; private const val BASE = 1577836800000L; private const val SIN_RED = 3 * DIA
  data class Estado(val valida: Boolean, val fase: String, val vence: Long?, val dias: Int?, val tipo: String, val equipo: String) {
    fun json(): JSONObject = JSONObject().put("valida", valida).put("fase", fase).put("vence", vence ?: JSONObject.NULL).put("dias", dias ?: JSONObject.NULL).put("tipo", tipo).put("equipo", equipo).put("whatsapp", conf.optString("whatsapp")).put("comprar", conf.optString("comprar")).put("tienda", conf.optInt("tienda") != 0)
  }
  val conf: JSONObject by lazy { JSONObject(Datos.app.assets.open("datos/licencia.json").bufferedReader().use { it.readText() }) }
  internal var publica: String? = null // solo lo cambian las pruebas
  var api = "https://api.lemonsqueezy.com/v1/licenses/"; var urlHora = "https://www.cloudflare.com/cdn-cgi/trace"
  var alCambiar: () -> Unit = {}
  @Volatile var valida = false; private set
  val equipo: String by lazy {
    @SuppressLint("HardwareIds") val id = Settings.Secure.getString(Datos.app.contentResolver, Settings.Secure.ANDROID_ID) ?: Datos.json.optString("idEquipo").ifEmpty { Datos.nuevoSecreto().also { Datos.json.put("idEquipo", it); Datos.guardar() } }
    a32(MessageDigest.getInstance("SHA-256").digest("navegador-fenix|$id".toByteArray())).take(12)
  }
  fun a32(b: ByteArray): String { val r = StringBuilder(); var v = 0; var n = 0; for (x in b) { v = (v shl 8) or (x.toInt() and 255); n += 8; while (n >= 5) { n -= 5; r.append(ABC[(v shr n) and 31]); v = v and ((1 shl n) - 1) } }; if (n > 0) r.append(ABC[(v shl (5 - n)) and 31]); return r.toString() }
  private fun de32(t: String): ByteArray? { val o = java.io.ByteArrayOutputStream(); var v = 0; var n = 0; for (x in t) { val i = ABC.indexOf(x); if (i < 0) return null; v = (v shl 5) or i; n += 5; if (n >= 8) { n -= 8; o.write((v shr n) and 255); v = v and ((1 shl n) - 1) } }; return o.toByteArray() }
  private fun normal(t: String) = t.uppercase().filter { it in '0'..'9' || it in 'A'..'Z' }.removePrefix("FENIX").replace('O', '0').replace('I', '1').replace('L', '1')

  private var cache: Pair<String, Pair<String, Long?>?>? = null
  /** Equipo y vencimiento (null = no vence), o null si la firma no es del dueño. */
  @Synchronized private fun leer(t0: String): Pair<String, Long?>? {
    val t = normal(t0); cache?.let { if (it.first == t) return it.second }
    val b = de32(t); val k = publica ?: conf.getString("publica")
    val r = if (b == null || b.size != 80 || b[0].toInt() != 1 || !Ed25519.verificar(ByteArray(32) { k.substring(it * 2, it * 2 + 2).toInt(16).toByte() }, b.copyOf(16), b.copyOfRange(16, 80))) null else {
      val d = ((b[13].toInt() and 255) shl 8) or (b[14].toInt() and 255); String(b, 1, 12, Charsets.ISO_8859_1) to if (d == 0xffff) null else BASE + (d + 1) * DIA + 5 * 3600_000L
    }
    cache = t to r; return r
  }
  // Hora que no retrocede: atrasar el reloj del teléfono no alarga la licencia. La hora de internet manda.
  private fun ahora() = maxOf(System.currentTimeMillis(), Datos.json.optLong("relojLicencia"))
  fun estado(): Estado {
    val l = Datos.json.optJSONObject("licencia"); val e = Estado(false, "sin", null, null, l?.optString("tipo") ?: "", equipo.chunked(4).joinToString("-")); if (l == null) return e
    val vence: Long?
    if (l.optString("tipo") == "equipo") { val c = leer(l.optString("clave")); if (c == null || c.first != equipo) return e.copy(fase = "otra"); vence = c.second }
    else { if (ahora() - l.optLong("visto") > SIN_RED) return e.copy(fase = "comprobar"); vence = l.optLong("vence").takeIf { it > 0 } }
    if (vence != null && ahora() >= vence) return e.copy(fase = "vencida", vence = vence)
    return e.copy(valida = true, fase = "activa", vence = vence, dias = vence?.let { ((it - ahora() + DIA - 1) / DIA).toInt() })
  }
  fun revisar() { if (System.currentTimeMillis() > Datos.json.optLong("relojLicencia")) { Datos.json.put("relojLicencia", System.currentTimeMillis()); Datos.guardar() }; val v = estado().valida; if (v != valida) { valida = v; enPrincipal { alCambiar() } } }
  private var reloj = false
  fun iniciar() { alCambiar = {}; revisar(); if (!reloj) { reloj = true; val paso = object : Runnable { var n = 0; override fun run() { revisar(); if (++n % 360 == 0) comprobar(); principal.postDelayed(this, 60_000) } }; principal.postDelayed(paso, 60_000) } }

  private fun pedir(url: String, d: Map<String, String>?): JSONObject? {
    val c = URL(url).openConnection(Vpn.proxyPropio()) as HttpURLConnection; c.connectTimeout = 15000; c.readTimeout = 15000; c.useCaches = false; c.setRequestProperty("Accept", "application/json")
    try {
      if (d != null) { c.requestMethod = "POST"; c.doOutput = true; c.outputStream.use { o -> o.write(d.map { (k, v) -> "$k=" + URLEncoder.encode(v, "UTF-8") }.joinToString("&").toByteArray()) } }
      val ok = c.responseCode in 200..299; if (c.date > BASE) { Datos.json.put("relojLicencia", c.date); Datos.guardar() }
      return try { JSONObject((if (ok) c.inputStream else c.errorStream).bufferedReader().use { it.readText() }) } catch (e: Exception) { null }
    } finally { c.disconnect() }
  }
  private fun deLaTienda(m: JSONObject?) = m != null && m.optInt("store_id") == conf.optInt("tienda") && (conf.optInt("producto") == 0 || m.optInt("product_id") == conf.optInt("producto"))
  private fun fecha(j: JSONObject?): Long = try { Instant.parse(j!!.getString("expires_at").replace(Regex("\\.\\d+"), "")).toEpochMilli() } catch (e: Exception) { 0 }
  private fun poner(l: JSONObject) { Datos.json.put("licencia", l); Datos.guardar(); enPrincipal { Datos.guardarYa() }; revisar() }

  /** Llama a f con null si se activó, o con el motivo. */
  fun activar(texto: String, f: (String?) -> Unit) {
    val t = texto.trim(); if (t.isEmpty()) return f("Pega tu clave."); val c = leer(t)
    if (c != null) {
      if (c.first != equipo) return f("Esta clave es de otro equipo. Pide una para el código que ves aquí.")
      if (c.second != null && ahora() >= c.second!!) return f("Esta clave ya venció. Pide una nueva para renovar.")
      poner(JSONObject().put("tipo", "equipo").put("clave", normal(t))); return f(null)
    }
    if (conf.optInt("tienda") == 0 || !Regex("[0-9a-fA-F-]{30,40}").matches(t)) return f("La clave no es válida. Cópiala completa, desde FENIX hasta el final.")
    thread {
      val j = try { pedir(api + "activate", mapOf("license_key" to t, "instance_name" to "Fenix $equipo")) } catch (e: Exception) { return@thread f("No hay conexión para comprobar la clave. Revisa tu internet.") }
      if (j?.optBoolean("activated") != true) { val m = j?.optString("error").orEmpty(); return@thread f(if ("limit" in m) "Esta clave ya se está usando en otro equipo." else if ("expired" in m) "Esta clave ya venció. Renueva tu suscripción." else "La tienda no reconoce esta clave.") }
      val inst = j.getJSONObject("instance").getString("id")
      if (!deLaTienda(j.optJSONObject("meta"))) { try { pedir(api + "deactivate", mapOf("license_key" to t, "instance_id" to inst)) } catch (e: Exception) {}; return@thread f("Esa clave es de otro producto.") }
      poner(JSONObject().put("tipo", "tienda").put("clave", t).put("instancia", inst).put("vence", fecha(j.optJSONObject("license_key"))).put("visto", ahora())); f(null)
    }
  }
  fun quitar(f: (String?) -> Unit) {
    val l = Datos.json.optJSONObject("licencia") ?: return f(null)
    thread {
      if (l.optString("tipo") == "tienda" && try { pedir(api + "deactivate", mapOf("license_key" to l.getString("clave"), "instance_id" to l.getString("instancia")))?.optBoolean("deactivated") } catch (e: Exception) { false } != true) return@thread f("No se pudo liberar la clave. Revisa tu internet.")
      Datos.json.remove("licencia"); Datos.guardar(); revisar(); f(null)
    }
  }
  fun comprobar(f: () -> Unit = {}) { thread {
    val l = Datos.json.optJSONObject("licencia")
    try {
      if (l?.optString("tipo") == "tienda") {
        val j = pedir(api + "validate", mapOf("license_key" to l.getString("clave"), "instance_id" to l.getString("instancia")))
        if (j != null && j.has("valid")) { if (j.getBoolean("valid") && deLaTienda(j.optJSONObject("meta"))) l.put("visto", ahora()).put("vence", fecha(j.optJSONObject("license_key"))) else l.put("vence", ahora()); Datos.guardar() }
      } else pedir(urlHora, null)
    } catch (e: Exception) {}
    revisar(); f()
  } }

  // ---------- Código de proxy (solo clientes de confianza): mismo formato que src/proxycodigo.js ----------
  private fun b64d(s: String) = android.util.Base64.decode(s, android.util.Base64.URL_SAFE or android.util.Base64.NO_PADDING or android.util.Base64.NO_WRAP)
  private fun b64e(b: ByteArray): String = android.util.Base64.encodeToString(b, android.util.Base64.URL_SAFE or android.util.Base64.NO_PADDING or android.util.Base64.NO_WRAP)
  private fun secretoProxy(): String {
    var s = Datos.json.optString("secretoProxy")
    if (s.isNullOrEmpty()) { val r = ByteArray(32); java.security.SecureRandom().nextBytes(r); s = b64e(r); Datos.json.put("secretoProxy", s); Datos.guardar() }
    return s
  }
  private fun claveAES(eq: String, sec: String) = javax.crypto.spec.SecretKeySpec(MessageDigest.getInstance("SHA-256").digest("fenix-proxy|$eq|$sec".toByteArray()), "AES")
  /** El cliente envía esto al dueño. Lleva su código de equipo y su secreto. */
  fun proxyEquipo(): String = "FXD.$equipo.${secretoProxy()}"
  /** Lee y valida un código de proxy FXP para ESTE equipo. Devuelve la config o lanza un error claro. */
  fun leerProxy(codigo: String): JSONObject {
    val p = codigo.trim().split(".")
    if (p.size != 3 || p[0] != "FXP") throw Exception("Ese no es un código de proxy. Cópialo completo, desde FXP.")
    val msg: ByteArray; val sig: ByteArray
    try { msg = b64d(p[1]); sig = b64d(p[2]) } catch (e: Exception) { throw Exception("El código está incompleto o mal copiado.") }
    val k = publica ?: conf.getString("publica")
    val kb = ByteArray(32) { k.substring(it * 2, it * 2 + 2).toInt(16).toByte() }
    if (sig.size != 64 || !Ed25519.verificar(kb, msg, sig)) throw Exception("El código no es válido. Pídele uno nuevo a quien te vendió Fénix.")
    val d = try { JSONObject(String(msg, Charsets.UTF_8)) } catch (e: Exception) { throw Exception("El código está dañado.") }
    if (d.optInt("v") != 2) throw Exception("Ese código es de otra versión. Pide uno nuevo.")
    if (d.optString("eq") != equipo) throw Exception("Este código es de otro equipo. Pide uno para el código de equipo que ves aquí.")
    val exp = d.optInt("exp", -1)
    if (exp >= 0 && ahora() >= BASE + (exp + 1).toLong() * DIA + 5 * 3600_000L) throw Exception("Este código ya venció. Pide uno nuevo para renovar.")
    val cre = try {
      val raw = b64d(d.getString("ct")); val iv = b64d(d.getString("nc"))
      val c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding")
      c.init(javax.crypto.Cipher.DECRYPT_MODE, claveAES(equipo, secretoProxy()), javax.crypto.spec.GCMParameterSpec(128, iv))
      JSONObject(String(c.doFinal(raw), Charsets.UTF_8))
    } catch (e: Exception) { throw Exception("No se pudieron leer las credenciales. Usa el código de equipo que te muestra ESTE equipo.") }
    val vence = if (exp >= 0) BASE + (exp + 1).toLong() * DIA + 5 * 3600_000L else 0L
    return JSONObject().put("tipo", d.optString("t")).put("host", d.optString("h")).put("puerto", d.optInt("p"))
      .put("usuario", cre.optString("u")).put("clave", cre.optString("c")).put("pais", d.optString("pa")).put("nombre", d.optString("n")).put("vence", vence)
  }
}

/** Comprobación de firmas Ed25519 (RFC 8032). Android solo la trae desde la versión 13. */
object Ed25519 {
  private val DOS = BigInteger.valueOf(2) // BigInteger.TWO no existe en Android antiguos
  private fun n(s: String) = BigInteger(s); internal val P = DOS.pow(255) - n("19"); internal val L = DOS.pow(252) + n("27742317777372353535851937790883648493")
  private val D = (n("-121665") * n("121666").modInverse(P)).mod(P); private val I = DOS.modPow((P - BigInteger.ONE) / n("4"), P)
  internal class Pt(val x: BigInteger, val y: BigInteger, val z: BigInteger, val t: BigInteger)
  private fun sumar(a: Pt, b: Pt): Pt { val q = ((a.y - a.x) * (b.y - b.x)).mod(P); val r = ((a.y + a.x) * (b.y + b.x)).mod(P); val c = (a.t * DOS * D * b.t).mod(P); val d = (a.z * DOS * b.z).mod(P); val e = r - q; val f = d - c; val g = d + c; val h = r + q; return Pt((e * f).mod(P), (g * h).mod(P), (f * g).mod(P), (e * h).mod(P)) }
  internal fun por(k: BigInteger, p: Pt): Pt { var r = Pt(BigInteger.ZERO, BigInteger.ONE, BigInteger.ONE, BigInteger.ZERO); for (i in k.bitLength() - 1 downTo 0) { r = sumar(r, r); if (k.testBit(i)) r = sumar(r, p) }; return r }
  internal fun le(b: ByteArray) = BigInteger(1, b.reversedArray())
  private fun punto(b: ByteArray): Pt? {
    val v = le(b); val signo = v.testBit(255); val y = v.clearBit(255); if (y >= P) return null
    val y2 = (y * y).mod(P); val x2 = ((y2 - BigInteger.ONE) * (D * y2 + BigInteger.ONE).modInverse(P)).mod(P)
    var x = x2.modPow((P + n("3")) / n("8"), P); if ((x * x - x2).mod(P).signum() != 0) x = (x * I).mod(P); if ((x * x - x2).mod(P).signum() != 0) return null
    if (x.signum() == 0 && signo) return null; if (x.testBit(0) != signo) x = P - x
    return Pt(x, y, BigInteger.ONE, (x * y).mod(P))
  }
  internal val B: Pt by lazy { punto(ByteArray(32) { if (it == 0) 0x58 else 0x66 })!! }
  fun verificar(clave: ByteArray, m: ByteArray, firma: ByteArray): Boolean {
    if (clave.size != 32 || firma.size != 64) return false
    val a = punto(clave) ?: return false; val r = punto(firma.copyOf(32)) ?: return false; val s = le(firma.copyOfRange(32, 64)); if (s >= L) return false
    val h = le(MessageDigest.getInstance("SHA-512").digest(firma.copyOf(32) + clave + m)).mod(L)
    val x = por(s, B); val y = sumar(r, por(h, a)); return (x.x * y.z - y.x * x.z).mod(P).signum() == 0 && (x.y * y.z - y.y * x.z).mod(P).signum() == 0
  }
}
