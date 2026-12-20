package com.navegadorfenix

import android.app.Application
import android.os.Handler
import android.os.Looper
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

val principal = Handler(Looper.getMainLooper())
fun enPrincipal(f: () -> Unit) { if (Looper.myLooper() == Looper.getMainLooper()) f() else principal.post(f) }
fun JSONArray.objetos() = (0 until length()).map { getJSONObject(it) }
fun JSONArray.textos() = (0 until length()).map { getString(it) }

class App : Application() {
  override fun onCreate() { super.onCreate(); Datos.iniciar(this) }
}

/** Datos del usuario en un JSON privado de la app. Las claves van cifradas con el llavero de Android. */
object Datos {
  lateinit var app: Application
  lateinit var json: JSONObject
  val ajustes: JSONObject get() = json.getJSONObject("ajustes")
  fun aj(n: String) = ajustes.optBoolean(n)
  @Volatile var secreto = nuevoSecreto()
  fun nuevoSecreto() = ByteArray(16).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }

  private val archivo get() = File(app.filesDir, "fenix.json")
  fun iniciar(a: Application) {
    app = a
    json = try { JSONObject(archivo.readText()) } catch (e: Exception) {
      if (archivo.exists()) archivo.renameTo(File(app.filesDir, "fenix.json.danado")); JSONObject()
    }
    val base = JSONObject("""{"buscador":"duckduckgo","bloqueador":true,"antidetect":true,"killSwitch":true,"vpnAlIniciar":false,"hora":true,
      "aprender":true,"limpiar":true,"cookiesTerceros":true,"guardarClaves":true,"restaurar":true,"animar":true,"ia":true,"iaPrivada":false}""")
    val aj = json.optJSONObject("ajustes") ?: JSONObject().also { json.put("ajustes", it) }
    for (k in base.keys()) if (!aj.has(k)) aj.put(k, base.get(k))
    for (k in listOf("favoritos", "historial", "noAprender", "noGuardar", "sesion", "sitiosPermitidos", "iaPermitidos")) if (json.optJSONArray(k) == null) json.put(k, JSONArray())
    json.remove("ia") // notas de cuando la IA solo avisaba
    for (k in listOf("aprendidos", "observados", "iaBloqueados", "iaVistos")) if (json.optJSONObject(k) == null) json.put(k, JSONObject())
  }

  private var pendiente = false
  fun guardar() { principal.post { if (!pendiente) { pendiente = true; principal.postDelayed({ guardarYa() }, 800) } } }
  fun guardarYa() {
    pendiente = false
    val t = synchronized(this) { json.toString() }
    val tmp = File(app.filesDir, "fenix.json.tmp"); tmp.writeText(t); tmp.renameTo(archivo)
  }

  // ---------- Cifrado ----------
  private fun llave(): SecretKey {
    val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (ks.getKey("fenix", null) as? SecretKey)?.let { return it }
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
      init(KeyGenParameterSpec.Builder("fenix", KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())
    }.generateKey()
  }
  private fun cifrar(t: String): String {
    val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, llave()) }
    return Base64.encodeToString(c.iv + c.doFinal(t.toByteArray()), Base64.NO_WRAP)
  }
  private fun descifrar(t: String): String {
    val b = Base64.decode(t, Base64.NO_WRAP)
    val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, llave(), GCMParameterSpec(128, b, 0, 12)) }
    return String(c.doFinal(b, 12, b.size - 12))
  }
  private val memoria = HashMap<String, String>()
  private fun leerSecreto(k: String, vacio: String): String = memoria.getOrPut(k) {
    val t = json.optString(k); if (t.isEmpty()) vacio else try { descifrar(t) } catch (e: Exception) { vacio }
  }
  private fun ponerSecreto(k: String, v: String) { memoria[k] = v; json.put(k, cifrar(v)); guardar() }

  // ---------- Servidores de la VPN: { elegido, lista } ----------
  fun vpn() = JSONObject(leerSecreto("vpn", """{"elegido":0,"lista":[]}"""))
  fun ponerVpn(v: JSONObject) = ponerSecreto("vpn", v.toString())
  fun elegido(): JSONObject? { val v = vpn(); val l = v.getJSONArray("lista").objetos(); return l.find { it.getInt("id") == v.optInt("elegido") } ?: l.firstOrNull() }
  fun guardarServidor(c: JSONObject, id: Int = 0): Int {
    val v = vpn(); val l = v.getJSONArray("lista"); val todos = l.objetos(); val i = todos.indexOfFirst { it.getInt("id") == id }
    val n = if (i >= 0) id else (todos.maxOfOrNull { it.getInt("id") } ?: 0) + 1
    if (i >= 0 && c.optString("clave").isEmpty() && todos[i].optString("host") == c.optString("host")) c.put("clave", todos[i].optString("clave"))
    c.put("id", n); if (i >= 0) l.put(i, c) else l.put(c)
    if (!Vpn.activa || v.optInt("elegido") == 0) v.put("elegido", n)
    ponerVpn(v)
    if (i >= 0 && Vpn.activa && v.optInt("elegido") == n) Vpn.conectar(c)
    return n
  }

  // ---------- Contraseñas ----------
  fun claves() = JSONArray(leerSecreto("claves", "[]")).objetos()
  fun ponerClaves(l: List<JSONObject>) = ponerSecreto("claves", JSONArray(l).toString())
  fun origenValido(u: String?): String? = try {
    val x = java.net.URL(u); val p = if (x.port == -1 || x.port == x.defaultPort) "" else ":${x.port}"
    if (x.host.isNotEmpty() && (x.protocol == "https" || x.host == "localhost" || x.host == "127.0.0.1")) "${x.protocol}://${x.host}$p" else null
  } catch (e: Exception) { null }
  fun clavesDe(url: String?): List<JSONObject> { val o = origenValido(url) ?: return emptyList(); return claves().filter { it.getString("origen") == o } }
  fun ponerClave(origen: String, usuario: String, clave: String) {
    val l = claves().toMutableList(); val ya = l.find { it.getString("origen") == origen && it.getString("usuario") == usuario }
    if (ya != null) ya.put("clave", clave)
    else l.add(JSONObject().put("id", (l.maxOfOrNull { it.getInt("id") } ?: 0) + 1).put("origen", origen).put("usuario", usuario).put("clave", clave))
    ponerClaves(l)
  }
  fun importarClaves(t: String): Int {
    val f = leerCsv(t); val cab = f.first().map { it.trim().lowercase() }
    val u = cab.indexOf("url"); val n = cab.indexOf("username"); val p = cab.indexOf("password")
    if (u < 0 || n < 0 || p < 0) throw Exception("Ese archivo no es una exportación de contraseñas de Chrome.")
    val l = claves().toMutableList(); var id = l.maxOfOrNull { it.getInt("id") } ?: 0; var total = 0
    for (r in f.drop(1)) {
      val o = origenValido(r.getOrNull(u)) ?: continue; val c = r.getOrNull(p).orEmpty(); if (c.isEmpty()) continue; val us = r.getOrNull(n).orEmpty()
      val ya = l.find { it.getString("origen") == o && it.getString("usuario") == us }
      if (ya != null) ya.put("clave", c) else l.add(JSONObject().put("id", ++id).put("origen", o).put("usuario", us).put("clave", c))
      total++
    }
    ponerClaves(l); return total
  }
  private fun leerCsv(x: String): List<List<String>> {
    val t = x.removePrefix("\uFEFF"); val filas = mutableListOf(mutableListOf<String>()); val c = StringBuilder(); var dentro = false; var i = 0
    while (i < t.length) {
      val k = t[i]
      if (dentro) { if (k == '"') { if (t.getOrNull(i + 1) == '"') { c.append('"'); i++ } else dentro = false } else c.append(k) }
      else when (k) { '"' -> dentro = true; ',' -> { filas.last().add(c.toString()); c.clear() }
        '\n' -> { filas.last().add(c.toString().removeSuffix("\r")); c.clear(); filas.add(mutableListOf()) }
        else -> c.append(k) }
      i++
    }
    filas.last().add(c.toString()); return filas
  }
  fun importarFavoritos(t: String): Int {
    fun d(s: String) = s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&#39;", "'").replace("&amp;", "&")
    val f = json.getJSONArray("favoritos"); val ya = f.objetos().map { it.getString("url") }.toMutableSet(); var n = 0
    for (m in Regex("<A\\s[^>]*?HREF=\"(https?:[^\"]+)\"[^>]*>([^<]*)</A>", RegexOption.IGNORE_CASE).findAll(t)) {
      val u = d(m.groupValues[1]); if (ya.add(u)) { f.put(JSONObject().put("url", u).put("titulo", d(m.groupValues[2]).trim().ifEmpty { u })); n++ }
    }
    guardar(); return n
  }

  // ---------- Historial ----------
  fun anotar(url: String, titulo: String, soloTitulo: Boolean) {
    if (!url.startsWith("http")) return
    val h = json.getJSONArray("historial"); val p = h.optJSONObject(0)
    if (p?.optString("url") == url) { if (titulo.isNotEmpty()) p.put("titulo", titulo) }
    else if (!soloTitulo) {
      val n = JSONArray().put(JSONObject().put("url", url).put("titulo", titulo.ifEmpty { url }).put("fecha", System.currentTimeMillis()))
      for (i in 0 until minOf(h.length(), 3000)) n.put(h.get(i))
      synchronized(this) { json.put("historial", n) }
    } else return
    guardar()
  }
}
