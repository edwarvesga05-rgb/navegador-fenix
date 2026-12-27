package com.navegadorfenix

import android.content.Intent
import android.graphics.Bitmap
import android.os.SystemClock
import android.util.Base64
import android.view.MotionEvent
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

/** Recorre la app de verdad contra un servidor y un proxy falsos dentro del teléfono. */
@RunWith(AndroidJUnit4::class)
class PruebaCompleta {
  private val ins = InstrumentationRegistry.getInstrumentation(); private val ctx = ins.targetContext
  private var mal = 0; private val P = 8099; private val PX = 8098
  private val pedidos = CopyOnWriteArrayList<Pair<String, Map<String, String>>>(); private val vistos = CopyOnWriteArrayList<String>()
  private val nav get() = Navegador.actual!!
  private fun ver(n: String, c: Boolean, x: Any? = "") { println((if (c) "BIEN  " else "MAL   ") + n + if (c) "" else "  -> $x"); android.util.Log.i("FENIXT", (if (c) "BIEN  " else "MAL   ") + n + if (c) "" else "  -> $x"); if (!c) mal++ }
  private fun hasta(ms: Long = 15000, f: () -> Boolean): Boolean { val t = SystemClock.uptimeMillis(); while (SystemClock.uptimeMillis() - t < ms) { if (try { f() } catch (e: Exception) { false }) return true; Thread.sleep(80) }; return false }
  private fun <T> ui(f: () -> T): T { var r: Result<T>? = null; ins.runOnMainSync { r = runCatching(f) }; return r!!.getOrThrow() }
  private fun js(c: String, p: Pestana = ui { nav.activa!! }): String { val l = CountDownLatch(1); var r = ""; ui { p.web.evaluateJavascript(c) { r = it; l.countDown() } }; l.await(8, TimeUnit.SECONDS); return r }
  private fun ir(u: String): Boolean { ui { nav.ir(u) }; return hasta { ui { nav.activa!!.let { it.url.startsWith(u.substringBefore('?')) && !it.cargando } } && js("document.readyState") == "\"complete\"" } }
  private fun tocar(css: String) { val r = JSONArray(js("(()=>{const r=document.querySelector('$css').getBoundingClientRect();return [(r.left+r.width/2)*devicePixelRatio,(r.top+r.height/2)*devicePixelRatio]})()")); val w = ui { nav.activa!!.web }; val o = IntArray(2); ui { w.getLocationOnScreen(o) }
    val t = SystemClock.uptimeMillis(); for (a in listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP)) { val e = MotionEvent.obtain(t, SystemClock.uptimeMillis(), a, o[0] + r.getDouble(0).toFloat(), o[1] + r.getDouble(1).toFloat(), 0); e.source = android.view.InputDevice.SOURCE_TOUCHSCREEN; ins.uiAutomation.injectInputEvent(e, true); Thread.sleep(60) } }
  private fun captura(n: String) { Thread.sleep(900); ins.waitForIdleSync(); val b = ins.uiAutomation.takeScreenshot() ?: return; val s = Bitmap.createScaledBitmap(b.copy(Bitmap.Config.ARGB_8888, false), 540, 540 * b.height / b.width, true); File(ctx.getExternalFilesDir(null), "$n.jpg").outputStream().use { s.compress(Bitmap.CompressFormat.JPEG, 70, it) } }

  private val html = { ruta: String -> """<!doctype html><meta name=viewport content="width=device-width"><title>Página $ruta</title><body style="font:16px sans-serif"><h1>gato gato</h1><p><a id=n target=_blank href=/nueva style="display:block;padding:20px;background:#eee">nueva</a><p><a id=l href="/limpio?utm_source=x&id=7" style="display:block;padding:20px;background:#ddd">enlace</a>
    <form action=/entro method=post><input name=u type=text><input name=p type=password><button id=b type=submit style="padding:20px">Entrar</button></form><img src="http://doubleclick.net/x.gif"><script>window.temprano=navigator.hardwareConcurrency;window.rtc=typeof RTCPeerConnection;window.puente=typeof fenixApi+typeof fenixClave+typeof fenix;onmessage=e=>window.marco=e.data;T=[new Date(2026,0,1,12).getTimezoneOffset(),Intl.DateTimeFormat().resolvedOptions().timeZone,navigator.language]</script><iframe src="http://localhost:$P/marco"></iframe>${if (ruta == "/conia") "<img src=\"http://localhost:$P/usersync/pixel.gif?partner=x&uid=a1b2c3d4e5f6a7b8c9&gdpr=0&gdpr_consent=&us_privacy=1---&redir=http%3A%2F%2Fx.y\">" else ""}""" }
  private fun atender(s: Socket, proxy: Boolean) { s.use { try {
    val e = s.getInputStream().bufferedReader(Charsets.ISO_8859_1); var pais = ""
    while (true) {
      val l = e.readLine() ?: return; val cab = HashMap<String, String>(); while (true) { val x = e.readLine() ?: return; if (x.isEmpty()) break; cab[x.substringBefore(':').lowercase()] = x.substringAfter(':').trim() }
      val (m, ruta0) = l.split(' '); val o = s.getOutputStream()
      fun enviar(c: String, tipo: String, b: ByteArray, extra: String = "") { o.write("HTTP/1.1 $c\r\nContent-Type: $tipo\r\nContent-Length: ${b.size}\r\n$extra\r\n".toByteArray()); o.write(b); o.flush() }
      if (proxy && m == "CONNECT") {
        val a = String(Base64.decode(cab["proxy-authorization"].orEmpty().removePrefix("Basic "), Base64.DEFAULT)); vistos += "$a $ruta0"; val z = Regex("ana__cr\\.(\\w\\w):buena").matchEntire(a)
        if (z == null) { enviar("407 No", "text/plain", ByteArray(0)); return }; pais = z.groupValues[1]; o.write("HTTP/1.1 200 OK\r\n\r\n".toByteArray()); o.flush(); if (ruta0.endsWith(":443")) return; continue
      }
      repeat(cab["content-length"]?.toIntOrNull() ?: 0) { e.read() }; val h = cab["host"].orEmpty(); pedidos += "$h$ruta0" to cab; val ruta = ruta0.substringBefore('?')
      when {
        ruta == "/trace" -> enviar("200 OK", "text/plain", (if (proxy) "ip=9.9.9.${pais[0].code}\nloc=${pais.uppercase()}\n" else "ip=200.1.2.3\nloc=CO\n").toByteArray())
        ruta == "/zona" -> enviar("200 OK", "application/json", """{"success":true,"country_code":"${pais.uppercase()}","timezone":{"id":"${if (pais == "jp") "Asia/Tokyo" else "America/Bogota"}"},"city":"${if (pais == "jp") "Tokyo" else "Soacha"}","region":"${if (pais == "jp") "Tokyo" else "Cundinamarca"}"}""".toByteArray())
        ruta == "/archivo" -> enviar("200 OK", "text/plain", "hola".toByteArray(), "Content-Disposition: attachment; filename=\"hola.txt\"\r\n")
        ruta == "/marco" -> enviar("200 OK", "text/html", "<script>parent.postMessage(navigator.hardwareConcurrency,'*')</script>".toByteArray(), "Set-Cookie: ajena=1; Max-Age=9999\r\n")
        else -> enviar("200 OK", "text/html; charset=utf-8", html(ruta0).toByteArray(), "Set-Cookie: propia=1; Max-Age=9999\r\n")
      }
    }
  } catch (x: Exception) {} } }
  private fun servir(p: Int, proxy: Boolean) { val ss = ServerSocket(p, 50, InetAddress.getByName("127.0.0.1")); thread(isDaemon = true) { while (true) { val s = ss.accept(); thread(isDaemon = true) { atender(s, proxy) } } } }
  private fun vpnHasta(f: String, ms: Long = 40000) = hasta(ms) { Vpn.estado.fase == f }
  private fun ARG(n: String) = InstrumentationRegistry.getArguments().getString(n).orEmpty()
  private fun hex(t: String) = ByteArray(t.length / 2) { t.substring(it * 2, it * 2 + 2).toInt(16).toByte() }
  private val HUELLA = "(()=>{const c=document.createElement('canvas');c.width=200;c.height=60;const g=c.getContext('2d');g.fillStyle='#c41';g.fillRect(0,0,200,60);g.fillStyle='#fff';g.font='20px sans-serif';g.fillText('Fenix',5,30);return c.toDataURL()})()"

  @Test fun todo() {
    servir(P, false); servir(PX, true); val A = "http://127.0.0.1:$P"
    ctx.startActivity(Intent(ctx, Navegador::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); hasta { Navegador.actual != null }
    // Licencias: la prueba firma con su propia clave de ensayo
    val semilla = ByteArray(32) { (it * 7 + 1).toByte() }; val sha = { b: ByteArray -> java.security.MessageDigest.getInstance("SHA-512").digest(b) }; val h0 = sha(semilla); val esc = Ed25519.le(h0.copyOf(32).also { it[0] = (it[0].toInt() and 248).toByte(); it[31] = ((it[31].toInt() and 127) or 64).toByte() })
    fun num(n: java.math.BigInteger) = ByteArray(32).also { o -> n.toByteArray().reversed().take(32).forEachIndexed { i, x -> o[i] = x } }
    fun punto(p: Ed25519.Pt): ByteArray { val zi = p.z.modInverse(Ed25519.P); val x = p.x.multiply(zi).mod(Ed25519.P); return num(p.y.multiply(zi).mod(Ed25519.P)).also { if (x.testBit(0)) it[31] = (it[31].toInt() or 128).toByte() } }
    val pub = punto(Ed25519.por(esc, Ed25519.B)); val hoyD = ((System.currentTimeMillis() - 5 * 3600_000L - 1577836800000L) / 86400_000L).toInt()
    fun firmar(eq: String, d: Int): String { val b = ByteArray(16); b[0] = 1; eq.toByteArray().copyInto(b, 1); b[13] = (d shr 8).toByte(); b[14] = d.toByte(); val rr = Ed25519.le(sha(h0.copyOfRange(32, 64) + b)).mod(Ed25519.L); val R = punto(Ed25519.por(rr, Ed25519.B)); val f = R + num(Ed25519.le(sha(R + pub + b)).multiply(esc).add(rr).mod(Ed25519.L)); return "FENIX" + Licencia.a32(b + f) }
    fun activar(t: String): String? { var r: String? = "?"; val l = CountDownLatch(1); Licencia.activar(t) { r = it; l.countDown() }; l.await(20, TimeUnit.SECONDS); return r }
    ver("sin licencia pide activar", hasta(30000) { ui { nav.activa!!.interna } == "licencia" && "Activa Navegador" in js("document.querySelector('.estado b')?.textContent") }, js("document.body.innerText")); captura("0-licencia")
    ui { nav.ir("$A/gratis") }; ui { nav.activa!!.web.loadUrl("$A/gratis2") }; Thread.sleep(1500); ver("sin licencia no navega", hasta { ui { nav.activa!!.interna } == "licencia" } && pedidos.none { "gratis" in it.first }, pedidos.map { it.first })
    ver("rechaza una clave ajena a la firma real", "no es válida" in activar(firmar(Licencia.equipo, hoyD + 30)).orEmpty()); Licencia.publica = pub.joinToString("") { "%02x".format(it) }
    ver("comprueba una firma Ed25519 hecha fuera de Android", Ed25519.verificar(hex(ARG("pub")), hex(ARG("msg")), hex(ARG("sig")))); ver("y alterada no", !Ed25519.verificar(hex(ARG("pub")), hex(ARG("msg")).also { it[14] = 9 }, hex(ARG("sig"))))
    ver("rechaza otro equipo y vencidas", "otro equipo" in activar(firmar("ABCDEFGH1234", hoyD + 30)).orEmpty() && "venció" in activar(firmar(Licencia.equipo, hoyD - 1)).orEmpty())
    ver("activa una clave buena", activar(firmar(Licencia.equipo, hoyD + 30).lowercase().chunked(20).joinToString("\n")) == null && Licencia.valida, Licencia.estado())
    hasta(30000) { ui { nav.activa!!.let { it.interna == "inicio" && !it.cargando } } && js("document.querySelector('h1')?.textContent") == "\"Navegador Fénix\"" }; Thread.sleep(600)
    Datos.json.put("relojLicencia", System.currentTimeMillis() + 40 * 86400_000L); Licencia.revisar(); ver("atrasar el reloj no sirve", !Licencia.valida && Licencia.estado().fase == "vencida"); ver("vencida vuelve a pedir licencia", hasta { ui { nav.activa!!.let { it.interna == "licencia" && !it.cargando } } && "Activa Navegador" !in js("document.body.innerText") && js("document.title") == "\"Licencia\"" }); Thread.sleep(600); Datos.json.put("relojLicencia", 0L); Licencia.revisar(); ver("al corregir la hora sigue activa", Licencia.valida)
    ver("página de inicio", hasta(30000) { js("document.querySelector('h1')?.textContent") == "\"Navegador Fénix\"" }, js("document.title")); println("WebView ${nav.chromium}"); android.util.Log.i("FENIXT", "WebView ${nav.chromium}; perfiles ${Privado.disponible}; control de x-requested-with ${androidx.webkit.WebViewFeature.isFeatureSupported(androidx.webkit.WebViewFeature.REQUESTED_WITH_HEADER_ALLOW_LIST)}"); captura("1-inicio"); Datos.ajustes.put("animar", false); ui { nav.activa!!.recargar() }; Thread.sleep(800) // el emulador dibuja sin tarjeta gráfica
    ver("resuelve direcciones", nav.resolver("ejemplo.com/a") == "https://ejemplo.com/a" && nav.resolver("qué es un fénix").startsWith("https://duckduckgo.com/?q=") && nav.resolver("localhost:3000") == "http://localhost:3000")
    ver("carga una web", ir("$A/a")); hasta { js("window.marco") == "8" }
    ver("antideteck antes de los scripts", js("temprano") == "8", js("temprano")); ver("antideteck en marcos", js("marco") == "8", js("marco"))
    ver("la web no ve los puentes internos", js("puente") == "\"undefinedundefinedundefined\"", js("puente")); ver("funciones parecen nativas", "native code" in js("HTMLCanvasElement.prototype.toDataURL.toString()"))
    ver("marco vacío protegido", js("(()=>{const f=document.createElement('iframe');document.body.append(f);return f.contentWindow.navigator.hardwareConcurrency})()") == "8"); ver("GPC", js("navigator.globalPrivacyControl===true&&navigator.doNotTrack==='1'") == "true")
    ver("bloquea rastreadores", hasta { ui { nav.activa!!.empresas["Google"] == 1 } }, nav.activa!!.empresas)
    val ca = pedidos.first { it.first == "127.0.0.1:$P/a" }.second; ver("sin modelo del teléfono", ca["user-agent"]!!.let { "; wv" !in it && "Android 10; K" in it } , ca); android.util.Log.i("FENIXT", ca.toString())
    val h1 = js(HUELLA); val h1b = js(HUELLA); ir("http://localhost:$P/b"); val h2 = js(HUELLA); ver("huella estable en un sitio", h1 == h1b && h1.length > 100); ver("huella distinta entre sitios", h1 != h2)
    ir("$A/c"); ver("sin cookies de terceros", hasta { pedidos.count { it.first.endsWith("/marco") } >= 3 } && pedidos.filter { it.first.endsWith("/marco") && it.second["referer"]?.contains("127.0.0.1") == true }.none { "cookie" in it.second })
    tocar("#l"); ver("limpia enlaces al tocarlos", hasta { ui { nav.activa!!.url } == "$A/limpio?id=7" }, ui { nav.activa!!.url })
    js("location.href='https://vpn.fenix.internal/'"); Thread.sleep(900); ver("una web no abre páginas internas", ui { nav.activa!!.url }.startsWith(A), ui { nav.activa!!.url })
    js("(()=>{const f=document.createElement('form');f.method='post';f.action='https://vpn.fenix.internal/';document.body.append(f);f.submit()})()"); Thread.sleep(1200); ver("tampoco con un formulario", js("typeof fenix==='undefined'||!document.querySelector('.estado')") == "true"); ir("$A/d")
    val n = nav.pestanas.size; js("window.open('/emergente')"); Thread.sleep(700); ver("bloquea ventanas emergentes", nav.pestanas.size == n); hasta { js("document.readyState") == "\"complete\"" }; tocar("#n")
    ver("enlace en pestaña nueva", hasta { nav.pestanas.size == n + 1 && ui { nav.activa!!.url }.endsWith("/nueva") }, ui { nav.activa!!.url }); hasta { js("temprano") == "8" }; ver("pestaña nueva protegida", js("temprano") == "8"); ui { nav.marcar() }; ver("favorito", Datos.json.getJSONArray("favoritos").length() == 1); captura("2-web")
    ui { nav.activa!!.let { nav.cerrar(it) } }; ver("cerrar pestaña", nav.pestanas.size == n); ver("historial", Datos.json.getJSONArray("historial").length() >= 5)
    ver("atrás", run { ui { nav.activa!!.atras() }; hasta { "limpio" in ui { nav.activa!!.url } || "/c" in ui { nav.activa!!.url } } }, ui { nav.activa!!.url })

    // Lista ampliada, sitios permitidos e IA en modo solo avisar
    ver("lista ampliada", Bloqueador.total > 50000 && Bloqueador.rastreador("https://cdn.adnxs.com/a", "ejemplo.com") != null && listOf("www.google.com", "www.youtube.com", "js.stripe.com", "www.paypal.com", "fpjs.io", "www.bancolombia.com").all { Bloqueador.rastreador("https://$it/a", "ejemplo.com") == null }, Bloqueador.total)
    val vec = JSONArray(ins.context.assets.open("vectores.json").bufferedReader().use { it.readText() }); var peor = 0.0; for (i in 0 until vec.length()) vec.getJSONArray(i).let { v -> peor = maxOf(peor, Math.abs(IA.probabilidad(v.getString(0), v.getString(1), v.getString(2), v.getString(3), v.getBoolean(4)) - v.getDouble(6))) }; ver("la IA calcula igual que en Windows (${vec.length()} casos)", vec.length() > 500 && peor < 1e-3, peor)
    fun blq(u: String, s: String = "tienda.com") = Bloqueador.rastreador(u, s) != null
    ver("píxel de Facebook sí, acceso no", blq("https://www.facebook.com/tr/?id=1") && blq("https://www.facebook.com/tr?id=1") && !blq("https://www.facebook.com/trabajos") && !blq("https://www.facebook.com/x/oauth/status")); ver("medición de Microsoft fuera de Microsoft", blq("https://browser.events.data.microsoft.com/OneCollector/1.0/") && !blq("https://browser.events.data.microsoft.com/OneCollector/1.0/", "outlook.com"))
    ver("bandera por letras", nav.bandera("CO") == "CO \uD83C\uDDE8\uD83C\uDDF4" && nav.bandera("") == "" && nav.bandera("T1") == "")
    ver("medición de pagos sí, pago y antifraude no", listOf("https://r.stripe.com/b", "https://api.mercadolibre.com/melidata/tracks", "https://www.paypal.com/xoplatform/logger/api/logger").all { blq(it) } && listOf("https://js.stripe.com/v3/", "https://m.stripe.com/6", "https://www.mercadopago.com/v2/security.js", "https://checkout.wompi.co/widget.js").none { blq(it) })
    ver("IA no toca la verificación de tarjetas", listOf("emv3dsmethod.secureacs.com/3dsmethod", "secure5.arcot.com/acspage/cap", "natid.netcetera.com/acs").none { h -> listOf("xhr", "image", "script").any { IA.rastrea("https://$h?uid=a1b2c3d4e5f6a7b8c9&sessionId=a1b2c3d4e5f6a7b8c9", h.substringBefore('/'), "tienda.com", it, "POST", false) } })
    val pix = "https://cm.empresa-nueva.com/cookie_sync?partner=x&uid=a1b2c3d4e5f6a7b8c9&gdpr=0&redir=https%3A%2F%2Fa.b"; fun ia(u: String, s: String, t: String = "image") = IA.rastrea(u, Bloqueador.host(u), s, t, "GET", false)
    ver("IA bloquea Evergage, salvo en bancos", ia("https://comunicacioncelularsa.us-5.evergage.com/pr?userId=a1b2c3d4e5f6a7b8&event=1", "claro.com.co", "xhr") && !ia("https://bcicl.us-1.evergage.com/pr?userId=a1b2c3d4e5f6a7b8&event=1", "bci.cl", "xhr"))
    ver("IA reconoce un rastreo desconocido", ia(pix, "ejemplo.com")); ver("IA no actúa en bancos ni gobierno", !ia(pix, "bancolombia.com") && !ia(pix, "dian.gov.co")); ver("IA respeta antifraude, verificación y fotos", !ia("https://collector-x.px-cloud.net/api/v2/collector", "ejemplo.com", "xhr") && !ia("https://www.google.com/recaptcha/api.js", "ejemplo.com", "script") && !ia("https://fotos.otra.com/img/casa.jpg", "ejemplo.com"))
    fun biA() = synchronized(Datos) { Datos.json.getJSONObject("iaBloqueados").optInt("localhost") }
    ir("$A/conia"); ver("la IA bloquea un rastreo nuevo", hasta { biA() == 1 } && run { Thread.sleep(600); pedidos.none { "usersync" in it.first } }, pedidos.takeLast(4).map { it.first }); ver("aviso de la IA con su texto", hasta { ui { nav.activa!!.aviso?.texto } == "Sitio de rastreo bloqueado por la IA de Fénix: localhost" }); Thread.sleep(500); captura("6-aviso-ia")
    ver("bloquea antes de permitir", hasta { ui { nav.activa!!.empresas["Google"] == 1 } }); ver("el aviso se cierra solo", hasta { ui { nav.activa!!.aviso } == null })
    ver("programas solo tras 3 sitios", Bloqueador.cortarIA("x.nuevo.com", "a.com", true, true) == null && Bloqueador.cortarIA("x.nuevo.com", "a.com", true, true) == null && Bloqueador.cortarIA("x.nuevo.com", "b.com", true, true) == null && Bloqueador.cortarIA("x.nuevo.com", "c.com", true, true) == true); Bloqueador.permitirIA("x.nuevo.com"); ver("permitir un servidor", Bloqueador.cortarIA("x.nuevo.com", "d.com", true, true) == null); Bloqueador.vigilarIA("x.nuevo.com")
    ui { nav.permitirSitio(nav.activa!!, true) }; ver("permitir en este sitio", hasta { ui { !nav.activa!!.cargando } && pedidos.count { it.first.endsWith("/conia") } == 2 } && run { Thread.sleep(800); ui { nav.activa!!.bloqueados } == 0 } && ui { nav.activa!!.permitida }); captura("7-permitido")
    ui { nav.abrirInterna("antideteck") }; ver("la página lo muestra", hasta { js("/Sitios sin bloqueo/.test(document.body.innerText)&&/Ver 1 servidor bloqueado por la IA/.test(document.body.innerText)&&!/object HTML/.test(document.body.innerText)&&[...document.querySelectorAll('.una')].some(x=>x.textContent==='127.0.0.1')") == "true" }, js("document.body.innerText")); js("[...document.querySelectorAll('button')].find(b=>b.textContent==='Volver a bloquear').click()"); ver("volver a bloquear", hasta { Datos.json.getJSONArray("sitiosPermitidos").length() == 0 }); captura("8-antideteck-ia")
    ir("$A/conia"); ver("bloquea otra vez", hasta { ui { nav.activa!!.empresas["Google"] == 1 } }); Bloqueador.borrarIA()

    // Contraseñas: toque real sobre el botón
    ir("$A/acceso"); js("document.forms[0].u.value='ana';document.forms[0].p.value='secreta1';document.querySelector('#b').scrollIntoView()"); Thread.sleep(400); tocar("#b"); ver("ofrece guardar la contraseña", hasta(6000) { nav.avisoActual?.texto?.contains("de ana") == true }, nav.avisoActual?.texto); hasta { "entro" in ui { nav.activa!!.url } }; captura("3-clave")
    ui { nav.avisoActual?.let { nav.responder(it, true) } }; ver("guarda la contraseña", Datos.claves().size == 1 && Datos.claves()[0].getString("clave") == "secreta1"); ir("$A/acceso"); ui { nav.activa!!.rellenar(Datos.claves()[0]) }; ver("la rellena", hasta { js("document.forms[0].p.value") == "\"secreta1\"" })
    ver("no se ofrece en otro sitio", Datos.clavesDe("http://localhost:$P/").isEmpty()); ver("importa el CSV de Chrome", Datos.importarClaves("name,url,username,password,note\r\na,https://a.com/login,eva,\"c,o\"\"m\na\",\r\nb,android://x,z,z,\r\n") == 1 && Datos.clavesDe("https://a.com/x")[0].getString("clave") == "c,o\"m\na")

    // Privadas
    if (Privado.disponible) {
      val k = Datos.json.getJSONArray("historial").length(); ui { nav.nueva(true) }; ver("abre pestaña privada", ui { nav.activa!!.privada }); ir("$A/p1"); Thread.sleep(500); captura("priv-tab"); ver("privada sin las cookies normales", "cookie" !in pedidos.last { it.first.endsWith("/p1") }.second); ver("privada sin historial", Datos.json.getJSONArray("historial").length() == k)
      ver("privada con su huella", js(HUELLA) != h1); ui { nav.cerrar(nav.activa!!) }; Thread.sleep(500); ui { nav.nueva(true) }; ir("$A/p2"); ver("otra sesión privada empieza limpia", "cookie" !in pedidos.last { it.first.endsWith("/p2") }.second); ui { nav.cerrar(nav.activa!!) }
      fun ajuste(v: Boolean) = synchronized(Datos) { Datos.json.getJSONObject("ajustes").put("iaPrivada", v) }
      fun notas() = synchronized(Datos) { Datos.json.getJSONObject("iaBloqueados").length() }
      Bloqueador.borrarIA(); ui { nav.nueva(true) }; ver("nombre de la pestaña privada", hasta { ui { nav.window.decorView.let { d -> ArrayList<android.view.View>().also { d.findViewsWithText(it, "Nueva Pestaña Privada", android.view.View.FIND_VIEWS_WITH_TEXT) }.isNotEmpty() } } }); captura("9-privada"); ir("$A/conia"); Thread.sleep(800); ver("privada: la IA bloquea sin recordar", ui { nav.activa!!.ia.isNotEmpty() } && notas() == 0)
      ajuste(true); ir("$A/conia"); ui { nav.activa!!.recargar() }; ver("privada: la IA recuerda si se enciende", hasta { notas() > 0 }); ajuste(false); Bloqueador.borrarIA(); ui { nav.cerrar(nav.activa!!) }
    } else ver("pestañas privadas disponibles", false, nav.chromium)

    // Error y sitio real
    ui { nav.ir("http://127.0.0.1:9/") }; ver("página de error", hasta { js("document.querySelector('h1')?.textContent").length > 8 && ui { nav.activa!!.interna } == "error" }); ver("muestra la dirección que falló", ui { nav.activa!!.visible } == "http://127.0.0.1:9/")
    ver("abre un sitio real por HTTPS", ir("https://example.com/") && "Example" in js("document.title"), js("document.title"))

    // VPN por países
    Vpn.urlPrueba = "http://127.0.0.1:$P/trace"; val cta = JSONObject().put("tipo", "pais").put("host", "http://127.0.0.1/").put("puerto", PX.toString()).put("usuario", "ana__cr.us").put("clave", "mala").put("pais", "jp")
    Vpn.urlPrueba = "http://ip.inventada/trace"; Vpn.urlZona = "http://zona.inventada/zona"; val id = Datos.guardarServidor(Vpn.validar(cta)); ui { Vpn.conectar(Datos.elegido()!!) }
    ver("clave mala: avisa y bloquea", vpnHasta("error") && "contraseña" in Vpn.estado.mensaje, Vpn.estado); ui { nav.ir("https://example.com/?bloqueo") }; ver("kill switch: un sitio real no abre", hasta { ui { nav.activa!!.interna } == "error" }, ui { nav.activa!!.url })
    Datos.guardarServidor(Vpn.validar(cta.put("clave", "buena").put("usuario", "ana")), id); ver("conecta por país", vpnHasta("conectada") && Vpn.estado.pais == "JP", Vpn.estado); Thread.sleep(1500)
    ver("informa la ciudad de salida", Vpn.estado.ciudad == "Tokyo" && Vpn.estado.region == "Tokyo", Vpn.estado)
    ver("navega por la VPN", ir("http://tienda.inventada/h") && vistos.any { "cr.jp:buena tienda.inventada:80" in it }, vistos); ver("hora del país", js("T") == "[-540,\"Asia/Tokyo\",\"en-US\"]", js("T")); ver("sin WebRTC con la VPN", js("rtc") == "\"undefined\"", js("rtc"))
    ver("idioma coherente entre página y petición", pedidos.last { it.first == "tienda.inventada/h" }.second["accept-language"]!!.startsWith("en-US"), pedidos.last { it.first == "tienda.inventada/h" }.second["accept-language"])
    ver("conserva el historial de la pestaña al conectar", ui { nav.activa!!.puedeAtras }); if (Privado.disponible) { ui { nav.nueva(true) }; ver("privada también por la VPN", ir("http://secreta.inventada/p") && vistos.any { "secreta.inventada:80" in it }); ui { nav.cerrar(nav.activa!!) } }
    val d = ui { Descargas.iniciar("http://bajar.inventada/archivo", "x", "attachment; filename=\"hola.txt\"", "text/plain", null, android.webkit.CookieManager.getInstance(), false) }; ver("descarga por la VPN", hasta { d.estado == "lista" } && vistos.any { "bajar.inventada:80" in it }, d.estado)
    ui { nav.abrirInterna("vpn") }; hasta { js("!!document.querySelector('.pais')") == "true" }; ver("página VPN muestra el país", hasta { "Conectada en Japón" in js("document.querySelector('.estado b')?.textContent") }, js("document.querySelector('.estado')?.textContent")); captura("4-vpn")
    js("(()=>{const s=document.querySelector('.pais select');s.value='co';s.dispatchEvent(new Event('change'))})()"); ver("cambia de país desde la página", hasta(40000) { Vpn.estado.fase == "conectada" && Vpn.estado.pais == "CO" }, Vpn.estado)
    Runtime.getRuntime().exec(arrayOf("sh", "-c", "kill -9 \$(pidof libfenixvpn.so)")).waitFor(); ver("se reconecta si se cae", hasta(5000) { Vpn.estado.fase != "conectada" } && vpnHasta("conectada"), Vpn.estado)
    ui { nav.abrirInterna("antideteck") }; hasta { js("document.querySelectorAll('input').length>4") == "true" }; captura("5-antideteck"); for (x in listOf("historial", "ajustes", "claves", "descargas", "favoritos")) { ui { nav.abrirInterna(x) }; ver("página $x", hasta { ui { nav.activa!!.interna } == x && js("document.querySelector('h1')?.textContent").length > 5 }); if (x == "ajustes") captura("6-ajustes") }
    ui { Vpn.desconectar() }; ver("desconecta", vpnHasta("apagada")); ver("vuelve tu hora", ir("$A/tz") && "Asia" !in js("T") && js("rtc") == "\"function\"", js("T")); ver("sin VPN abre sitios reales", ir("https://example.com/?libre"))

    // Código de proxy (solo clientes de confianza): el dueño mete sus credenciales en un código atado al equipo
    Datos.ponerVpn(JSONObject().put("elegido", 0).put("lista", JSONArray()))
    fun firmarMsg(b: ByteArray): ByteArray { val rr = Ed25519.le(sha(h0.copyOfRange(32, 64) + b)).mod(Ed25519.L); val R = punto(Ed25519.por(rr, Ed25519.B)); return R + num(Ed25519.le(sha(R + pub + b)).multiply(esc).add(rr).mod(Ed25519.L)) }
    fun b64u(x: ByteArray) = Base64.encodeToString(x, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
    fun codProxy(eq: String, sec: String, dia: Int, corromper: Boolean = false): String {
      val key = javax.crypto.spec.SecretKeySpec(java.security.MessageDigest.getInstance("SHA-256").digest("fenix-proxy|$eq|$sec".toByteArray()), "AES")
      val iv = ByteArray(12).also { java.security.SecureRandom().nextBytes(it) }
      val ci = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding"); ci.init(javax.crypto.Cipher.ENCRYPT_MODE, key, javax.crypto.spec.GCMParameterSpec(128, iv))
      val ct = ci.doFinal(JSONObject().put("u", "ana").put("c", "buena").toString().toByteArray())
      val datos = JSONObject().put("v", 2).put("eq", eq).put("exp", dia).put("t", "pais").put("h", "127.0.0.1").put("p", PX).put("pa", "co").put("n", "Cliente VIP").put("nc", b64u(iv)).put("ct", b64u(ct))
      val msg = datos.toString().toByteArray(Charsets.UTF_8); val sig = firmarMsg(msg).also { if (corromper) it[0] = (it[0] + 1).toByte() }
      return "FXP." + b64u(msg) + "." + b64u(sig)
    }
    val fxd = Licencia.proxyEquipo(); ver("código de equipo para proxy", fxd.startsWith("FXD.${Licencia.equipo}.") && fxd.length > 30, fxd.take(16))
    val sec = fxd.split(".").drop(2).joinToString(".")
    fun fallaP(t: String): String = try { Licencia.leerProxy(t); "" } catch (e: Exception) { e.message ?: "" }
    ver("rechaza código de proxy mal copiado", "código de proxy" in fallaP("FXP.hola"))
    ver("rechaza código de proxy de otro equipo", "otro equipo" in fallaP(codProxy("ABCDEFGH1234", sec, hoyD + 30)))
    ver("rechaza código de proxy vencido", "venció" in fallaP(codProxy(Licencia.equipo, sec, hoyD - 1)))
    ver("rechaza código de proxy falsificado", "no es válido" in fallaP(codProxy(Licencia.equipo, sec, hoyD + 30, true)))
    val cfg = Licencia.leerProxy(codProxy(Licencia.equipo, sec, -1)); ver("lee las credenciales del código", cfg.optString("usuario") == "ana" && cfg.optString("clave") == "buena" && cfg.optString("pais") == "co", cfg)
    Datos.guardarServidor(Vpn.validar(cfg)); ui { Vpn.conectar(Datos.elegido()!!) }; ver("conecta con el proxy del código", vpnHasta("conectada") && Vpn.estado.pais == "CO", Vpn.estado)
    ui { Vpn.desconectar() }; vpnHasta("apagada")

    // WireGuard de verdad, contra un servidor en la máquina que aloja el emulador
    val wg = InstrumentationRegistry.getArguments().getString("wg").orEmpty()
    if (wg.isNotEmpty()) {
      Datos.ponerVpn(JSONObject().put("elegido", 0).put("lista", JSONArray())); Datos.guardarServidor(Vpn.validar(JSONObject().put("tipo", "wireguard").put("nombre", "prueba").put("texto", String(Base64.decode(wg, Base64.DEFAULT)))))
      ui { Vpn.conectar(Datos.elegido()!!) }; ver("conecta por WireGuard", vpnHasta("conectada") && Vpn.estado.ip == "10.9.0.2", Vpn.estado); ver("web y DNS por WireGuard", run { ui { nav.ir("http://sitio.inventado/x") }; hasta { "host=sitio.inventado" in js("document.body.innerText") } }, js("document.body.innerText")); ui { Vpn.desconectar() }; vpnHasta("apagada")
    } else ver("servidor WireGuard de prueba", false)

    Datos.guardarYa(); val disco = File(ctx.filesDir, "fenix.json").readText(); ver("nada secreto en claro en el teléfono", listOf("secreta1", "PrivateKey", "buena").none { it in disco })
    android.util.Log.i("FENIXT", if (mal == 0) "Todo bien" else "$mal fallos"); assertTrue("$mal fallos", mal == 0)
  }
}
