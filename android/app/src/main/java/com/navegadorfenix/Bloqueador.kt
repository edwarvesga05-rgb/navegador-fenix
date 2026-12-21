package com.navegadorfenix

import org.json.JSONArray
import org.json.JSONObject
import java.net.URL

/** Bloqueo de rastreadores, limpieza de enlaces y aprendizaje. Mismas listas que en Windows. */
object Bloqueador {
  private fun activo(n: String) = Datos.app.assets.open(n).bufferedReader().use { it.readText() }
  private val empresas: Map<String, String> by lazy { JSONObject(activo("datos/empresas.json")).let { j -> j.keys().asSequence().associateWith { j.getString(it) } } }
  /** Lista ampliada con EasyList y EasyPrivacy (ver su encabezado). */
  private val lista: Set<String> by lazy { Datos.app.assets.open("datos/lista.txt").bufferedReader().useLines { l -> l.filterTo(HashSet(120000)) { it.isNotEmpty() && it[0] != '#' } } }
  /** Medición de las pasarelas de pago, no el pago ni su antifraude: la misma regla de bloqueador.js. */
  private val medicionPagos by lazy { Regex(Regex("const MEDICION_PAGOS = /(.*)/i;").find(Datos.app.assets.open("bloqueador.js").bufferedReader().use { it.readText() })!!.groupValues[1], RegexOption.IGNORE_CASE) }
  private val pixel = Regex("^https?://[^/]+/tr(?:[/?#]|$)", RegexOption.IGNORE_CASE)
  private val deMicrosoft = Regex("(^|\\.)(microsoft|office|office365|live|outlook|sharepoint|microsoftonline|msn|bing|xbox|windows|azure|skype|visualstudio|onedrive)\\.com$|(^|\\.)cloud\\.microsoft$")
  private val sinGtm = setOf("computrabajo.com") // webs incompletas sin el gestor de etiquetas de Google
  private val d by lazy { JSONObject(activo("datos/antideteck.json")) }
  private val segundo by lazy { d.getJSONArray("segundoNivel").textos().toSet() }
  private val permitidos by lazy { d.getJSONArray("permitidos").textos().toSet() }
  private val parametros by lazy { d.getJSONArray("parametros").textos().toSet() }
  val total get() = empresas.size + lista.size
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
    if (medicionPagos.containsMatchIn(h + (try { java.net.URI(url).rawPath.orEmpty() } catch (e: Exception) { "" }))) return "Medición de pagos"
    if ((h == "www.facebook.com" || h == "facebook.com") && pixel.containsMatchIn(url)) return "Meta (Facebook)" // solo el píxel, no el acceso ni los comentarios
    if (h == "browser.events.data.microsoft.com" && !deMicrosoft.containsMatchIn(sitio)) return "Microsoft"
    if (h == "www.googletagmanager.com" && dominio(sitio) in sinGtm) return null
    var x = h; while ('.' in x) { empresas[x]?.let { return it }; if (x in lista) return x; x = x.substringAfter('.') }
    val p = dominio(h); return if (Datos.aj("aprender") && synchronized(Datos) { Datos.json.getJSONObject("aprendidos").has(p) }) "Aprendido: $p" else null
  }
  // ---------- Sitios donde el usuario apagó el bloqueo. Los de pestañas privadas solo viven en memoria. ----------
  val permitidosPrivados: MutableSet<String> = java.util.Collections.synchronizedSet(HashSet())
  fun permitido(sitio: String, privada: Boolean): Boolean { val x = dominio(sitio); return x.isNotEmpty() && (synchronized(Datos) { x in Datos.json.getJSONArray("sitiosPermitidos").textos() } || privada && x in permitidosPrivados) }
  fun permitir(sitio: String, privada: Boolean) {
    val x = dominio(sitio); if (x.isEmpty()) return
    if (privada) permitidosPrivados.add(x) else { synchronized(Datos) { Datos.json.getJSONArray("sitiosPermitidos").let { if (x !in it.textos()) it.put(x) } }; Datos.guardar() }
  }
  fun bloquear(x: String) { permitidosPrivados.remove(x); synchronized(Datos) { Datos.json.put("sitiosPermitidos", JSONArray(Datos.json.getJSONArray("sitiosPermitidos").textos().filter { it != x })) }; Datos.guardar() }
  /**
   * Decide si se corta algo que la IA reconoce como rastreo. Imágenes invisibles y envíos de datos, al momento; lo demás
   * (puede ser un programa que la página necesita) solo tras sospechar del mismo servidor en 3 sitios distintos.
   * Devuelve null si no se corta; si se corta, si es la primera vez que se ve ese servidor.
   */
  fun cortarIA(host: String, sitio: String, delicado: Boolean, guarda: Boolean): Boolean? {
    val ds = dominio(sitio); var cambio = false
    val r = synchronized(Datos) {
      if (host in Datos.json.getJSONArray("iaPermitidos").textos()) return null
      val vistos = Datos.json.getJSONObject("iaVistos"); val l = vistos.optJSONArray(host) ?: JSONArray(); val v = l.textos()
      if (guarda && v.size < 3 && ds !in v) { if (vistos.length() >= 2000) vistos.remove(vistos.keys().next()); vistos.put(host, l.put(ds)); cambio = true }
      if (delicado && l.length() < 3) null else {
        val b = Datos.json.getJSONObject("iaBloqueados"); val nuevo = !b.has(host)
        if (guarda && (!nuevo || b.length() < 500)) { b.put(host, b.optInt(host) + 1); cambio = true }
        nuevo
      }
    }
    if (cambio) Datos.guardar(); return r
  }
  fun permitirIA(h: String) { synchronized(Datos) { Datos.json.getJSONArray("iaPermitidos").let { if (h !in it.textos()) it.put(h) }; Datos.json.getJSONObject("iaBloqueados").remove(h); Datos.json.getJSONObject("iaVistos").remove(h) }; Datos.guardar() }
  fun vigilarIA(h: String) { synchronized(Datos) { Datos.json.put("iaPermitidos", JSONArray(Datos.json.getJSONArray("iaPermitidos").textos().filter { it != h })) }; Datos.guardar() }
  fun borrarIA() { synchronized(Datos) { Datos.json.put("iaBloqueados", JSONObject()).put("iaVistos", JSONObject()) }; Datos.guardar() }
  fun bloqueadosIA(): List<Pair<String, Int>> = synchronized(Datos) { val l = Datos.json.getJSONObject("iaBloqueados"); l.keys().asSequence().map { it to l.getInt(it) }.toList() }.sortedByDescending { it.second }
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
