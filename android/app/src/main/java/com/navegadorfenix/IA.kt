package com.navegadorfenix

import android.webkit.WebResourceRequest
import org.json.JSONObject
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.min

/** IA local contra rastreadores: el mismo modelo y las mismas reglas de src/ia.js. No envía nada. */
object IA {
  private fun activo(n: String) = Datos.app.assets.open(n)
  private val conf by lazy { JSONObject(activo("datos/ia.json").bufferedReader().use { it.readText() }) }
  private val sesgo by lazy { conf.getDouble("b") }
  private val escala by lazy { conf.getDouble("esc") }
  private val densos by lazy { conf.getJSONArray("d").let { a -> DoubleArray(a.length()) { a.getDouble(it) } } }
  private val pesos by lazy { activo("datos/ia.bin").use { it.readBytes() } }
  // Lo que la IA nunca toca se lee de ia.js, para que las dos versiones no se separen.
  private val fuente by lazy { activo("ia.js").bufferedReader().use { it.readText() } }
  private fun regla(n: String) = Regex("const $n = /(.*)/(i?);").find(fuente)!!.let { Regex(it.groupValues[1], if (it.groupValues[2].isEmpty()) emptySet() else setOf(RegexOption.IGNORE_CASE)) }
  private val protegido by lazy { regla("PROTEGIDO") }
  private val pasarela by lazy { regla("PASARELA") }
  private val esencial by lazy { regla("ESENCIAL") }
  private val delicado by lazy { regla("DELICADO") }
  private val logica by lazy { regla("LOGICA") }
  private val imagen by lazy { regla("IMAGEN") }
  private val ext0 = "js css png jpg jpeg gif svg webp woff woff2 ttf mp4 m3u8 ts json html php aspx ico mp3 avif".split(' ').toSet()
  private val partes = Regex("[a-z]+|[0-9]+"); private val num = Regex("[0-9]+"); private val fecha = Regex("[0-9]{10,13}"); private val hexa = Regex("[0-9a-f-]{16,}", RegexOption.IGNORE_CASE)

  private fun azar(s: String): Int { var x = -2128831035; for (c in s) x = (x xor (c.code and 255)) * 16777619; return (x xor (x ushr 15)) and 8191 }
  private fun entropia(s: String): Double { if (s.isEmpty()) return 0.0; var e = 0.0; for (v in s.groupingBy { it }.eachCount().values) { val p = v.toDouble() / s.length; e -= p * ln(p) / ln(2.0) }; return e }
  private fun digitos(s: String) = s.count { it in '0'..'9' }.toDouble() / maxOf(1, s.length)

  fun probabilidad(u: String, host: String, tipo: String, metodo: String, enMarco: Boolean): Double {
    var r = u.substring(u.indexOf("://") + 3); val c = r.indexOfAny(charArrayOf('/', '?', '#')); r = (if (c < 0) "" else r.substring(c)).substringBefore('#')
    val ruta = r.substringBefore('?').lowercase(); val q = r.substringAfter('?', ""); val seg = ruta.split('/').filter { it.isNotEmpty() }
    val pares = q.split('&').filter { it.isNotEmpty() }.map { it.substringBefore('=') to it.substringAfter('=', "") }
    val ult = seg.lastOrNull().orEmpty(); val ext = ult.substringAfterLast('.', ""); val et = host.split('.')
    var ids = 0; var urls = 0; var nums = 0; var mayor = 0
    for ((_, v) in pares) { if (v.length in 16..200 && v.any { it in '0'..'9' } && v.any { it in 'a'..'z' || it in 'A'..'Z' }) ids++; if (v.startsWith("http", true)) urls++; if (fecha.matches(v)) nums++; mayor = maxOf(mayor, v.length) }
    fun n(b: Boolean) = if (b) 1.0 else 0.0
    val d = doubleArrayOf(min(u.length, 2000) / 500.0, min(pares.size, 40) / 10.0, min(ids, 8) / 4.0, min(urls, 4) / 2.0, min(nums, 4) / 2.0, min(mayor, 1000) / 250.0, min(seg.size, 10) / 5.0, min(et.size, 7) / 4.0, min(host.length, 60) / 30.0,
      digitos(host), entropia(ruta.take(120)) / 5, digitos(ruta), n(seg.isEmpty()), n(ext.isEmpty()), n(metodo != "GET"), n(enMarco), 0.0, n(hexa.matches(ult.substringBefore('.'))), (seg.maxOfOrNull { it.length } ?: 0) / 100.0)
    val f = HashSet<Int>(); fun pon(s: String) { f.add(azar(s)) }
    pon("t:$tipo"); pon("e:" + if (ext in ext0) ext else if (ext.isNotEmpty()) "x" else ""); pon("t:$tipo/" + (if (pares.isNotEmpty()) "q" else "-") + if (ext.isNotEmpty()) "." else "")
    for (m in partes.findAll(if (et.size > 1) et.dropLast(1).joinToString(".") else host)) { val x = m.value; pon("h:$x"); if (x.length > 5) { val y = "^$x$"; for (k in 0 until y.length - 3) pon("g:" + y.substring(k, k + 4)) } }
    pon("z:" + et.last()); if (et.size > 2) pon("s:" + et[0].replace(num, "0"))
    for (s in seg.take(8)) for (m in partes.findAll(s).take(8)) { val x = m.value; if (x.length in 2..19 && x[0] !in '0'..'9') pon("r:$x") }
    if (ult.isNotEmpty() && ult.length < 24) pon("u:" + ult.replace(num, "0"))
    for ((k, _) in pares.take(30)) if (k.length < 24) pon("q:" + k.lowercase().replace(num, "0"))
    var z = sesgo; for (k in d.indices) z += d[k] * densos[k]; for (k in f) z += pesos[k] * escala
    return 1 / (1 + exp(-z))
  }
  private val quitar = Regex("(cdn|static|img|images|assets|media|edge|content|-)+")
  private fun marca(d: String) = d.substringBefore('.').replace(quitar, "")
  private fun mismaMarca(a: String, b: String): Boolean { val x = marca(a); val y = marca(b); return x.length > 3 && x in b || y.length > 3 && y in a }

  fun rastrea(url: String, host: String, sitio: String, tipo: String, metodo: String, enMarco: Boolean): Boolean {
    val dom = Bloqueador.dominio(host); val ds = Bloqueador.dominio(sitio)
    if (host.isEmpty() || ds.isEmpty() || dom == ds || mismaMarca(dom, ds) || esencial.containsMatchIn(host) || logica.containsMatchIn(host) || delicado.containsMatchIn(ds)) return false
    val ruta = url.substringBefore('?'); if (protegido.containsMatchIn(ruta.take(160)) && !(pasarela.containsMatchIn(host) && (tipo == "ping" || tipo == "image"))) return false
    if (tipo == "image" && imagen.containsMatchIn(ruta) && url.length - ruta.length < 60) return false
    return probabilidad(url, host, tipo, metodo, enMarco) > if (tipo == "script" || tipo == "subFrame") .97 else .9
  }
  /** Lo que podría ser un programa o un marco de la página: todo menos imágenes y envíos de datos. */
  fun delicado(r: WebResourceRequest): Boolean = r.method == "GET" && !r.requestHeaders.orEmpty().entries.find { it.key.equals("Accept", true) }?.value.orEmpty().startsWith("image/")
  /** Android no dice de qué tipo es cada petición: se deduce de sus cabeceras. Si no está claro, la IA no opina. */
  fun rastrea(url: String, host: String, sitio: String, r: WebResourceRequest): Boolean {
    val cab = r.requestHeaders.orEmpty(); fun h(n: String) = cab.entries.find { it.key.equals(n, true) }?.value.orEmpty()
    val acepta = h("Accept"); val fin = r.url.path.orEmpty().lowercase()
    val tipo = when { "text/html" in acepta -> "subFrame"; acepta.startsWith("image/") -> "image"; acepta.startsWith("text/css") || Regex("\\.(css|woff2?|ttf|mp4|webm|mp3|m3u8|ts)$").containsMatchIn(fin) -> return false; fin.endsWith(".js") -> "script"; else -> "xhr" }
    val ref = Bloqueador.host(h("Referer")); if (ref.isNotEmpty() && Bloqueador.dominio(ref) == Bloqueador.dominio(host)) return false // aviso que la web anterior manda al salir
    return rastrea(url, host, sitio, tipo, r.method, ref.isNotEmpty() && Bloqueador.dominio(ref) != Bloqueador.dominio(sitio))
  }
}
