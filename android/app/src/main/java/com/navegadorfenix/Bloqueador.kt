package com.navegadorfenix

import org.json.JSONArray
import org.json.JSONObject
import java.net.URL

/** Bloqueo de rastreadores, limpieza de enlaces y aprendizaje. Mismas listas que en Windows. */
object Bloqueador {
  private fun activo(n: String) = Datos.app.assets.open(n).bufferedReader().use { it.readText() }
  private val empresas: Map<String, String> by lazy { JSONObject(activo("datos/empresas.json")).let { j -> j.keys().asSequence().associateWith { j.getString(it) } } }
  private val d by lazy { JSONObject(activo("datos/antideteck.json")) }
  private val segundo by lazy { d.getJSONArray("segundoNivel").textos().toSet() }
  private val permitidos by lazy { d.getJSONArray("permitidos").textos().toSet() }
  private val parametros by lazy { d.getJSONArray("parametros").textos().toSet() }
  val total get() = empresas.size
  fun idioma(pais: String) = d.getJSONObject("idiomas").optString(pais, "en-US")

  fun host(u: String?) = try { URL(u).host.lowercase() } catch (e: Exception) { "" }
  fun dominio(h: String): String {
    if (h.isEmpty() || Regex("[\\d.]+").matches(h) || ':' in h) return h
    val p = h.split('.'); if (p.size <= 2) return h
    return p.takeLast(if (p.takeLast(2).joinToString(".") in segundo) 3 else 2).joinToString(".")
  }
  /** Empresa que rastrea, o null si la petición es legítima. */
  fun rastreador(url: String, sitio: String): String? {
    val h = host(url); if (h.isEmpty() || sitio.isEmpty() || dominio(h) == dominio(sitio)) return null
    var x = h; while ('.' in x) { empresas[x]?.let { return it }; x = x.substringAfter('.') }
    val p = dominio(h); return if (Datos.aj("aprender") && synchronized(Datos) { Datos.json.getJSONObject("aprendidos").has(p) }) "Aprendido: $p" else null
  }
  fun limpiar(url: String): String? {
    val i = url.indexOf('?'); if (i < 0) return null
    val fin = url.indexOf('#', i).let { if (it < 0) url.length else it }; val partes = url.substring(i + 1, fin).split('&')
    val q = partes.filter { it.substringBefore('=') !in parametros }
    return if (q.size == partes.size) null else url.substring(0, i) + (if (q.isEmpty()) "" else "?" + q.joinToString("&")) + url.substring(fin)
  }
  private val idUnico = Regex("[\\w\\-.%=]{16,200}")
  private fun identifica(url: String) = url.substringAfter('?', "").substringBefore('#').split('&').any { p -> val v = p.substringAfter('=', ""); idUnico.matches(v) && v.any { it.isDigit() } && v.any { it.isLetter() } }
  /** Un dominio ajeno visto en 3 sitios con un identificador único pasa a bloquearse. */
  fun aprender(url: String, sitio: String) {
    val x = dominio(host(url)); val s = dominio(sitio)
    if (x.isEmpty() || s.isEmpty() || x == s || x in permitidos || !identifica(url)) return
    synchronized(Datos) {
      val j = Datos.json; val ap = j.getJSONObject("aprendidos"); val ob = j.getJSONObject("observados")
      if (ap.has(x) || x in j.getJSONArray("noAprender").textos()) return
      val v = ob.optJSONArray(x) ?: JSONArray().also { if (ob.length() > 3000) ob.remove(ob.keys().next()); ob.put(x, it) }
      if (s in v.textos()) return
      v.put(s); if (v.length() >= 3) { ap.put(x, System.currentTimeMillis()); ob.remove(x) }
    }
    Datos.guardar()
  }
}
