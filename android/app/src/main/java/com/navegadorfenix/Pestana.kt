package com.navegadorfenix

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.net.http.SslError
import android.os.Message
import android.view.View
import android.webkit.*
import androidx.webkit.*
import org.json.JSONObject
import java.io.ByteArrayInputStream

const val INTERNO = ".fenix.internal"
fun paginaInterna(u: String?): String? = Uri.parse(u ?: "").let { if (it.scheme == "https" && it.host?.endsWith(INTERNO) == true) it.host!!.removeSuffix(INTERNO) else null }

/** Las pestañas privadas usan un perfil aparte, nuevo en cada sesión privada. */
object Privado {
  private fun nuevo() = "privado-" + Datos.nuevoSecreto().take(12)
  var nombre = nuevo(); private set
  val disponible get() = WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)
  fun alAbrir() { if (disponible) ProfileStore.getInstance().let { s -> s.allProfileNames.filter { it.startsWith("privado-") }.forEach { try { s.deleteProfile(it) } catch (e: Exception) {} } } }
  fun terminar() {
    val p = ProfileStore.getInstance().getProfile(nombre) ?: return
    nombre = nuevo(); Bloqueador.permitidosPrivados.clear(); limpiar(p.cookieManager, p.webStorage)
  }
  fun limpiar(c: CookieManager, w: WebStorage) {
    c.removeAllCookies(null); w.deleteAllData()
    if (WebViewFeature.isFeatureSupported(WebViewFeature.DELETE_BROWSING_DATA)) WebStorageCompat.deleteBrowsingData(w) {}
    c.flush()
  }
}

@SuppressLint("SetJavaScriptEnabled", "ViewConstructor")
class Pestana(val nav: Navegador, val privada: Boolean, var pendiente: String? = null) {
  val id = ++cuenta
  var titulo = ""; var icono: Bitmap? = null; var cargando = false; var progreso = 0
  @Volatile var url = pendiente ?: ""
  @Volatile var fallo = ""
  private var anterior = "" // para ignorar errores tardíos de la página que se estaba dejando
  @Volatile private var permiso = false // solo el navegador puede abrir páginas internas
  val empresas = LinkedHashMap<String, Int>(); val bloqueados get() = synchronized(empresas) { empresas.values.sum() }
  val ia: MutableSet<String> = java.util.Collections.synchronizedSet(LinkedHashSet())
  val permitida get() = interna == null && Datos.aj("bloqueador") && Bloqueador.permitido(Bloqueador.host(url), privada)
  var aviso: Aviso? = null
  var escritorio = false
  private var canalClaves: JavaScriptReplyProxy? = null; var canalApi: JavaScriptReplyProxy? = null
  private val scripts = ArrayList<ScriptHandler>()
  private var creada: WebView? = null
  val viva get() = creada != null
  val web: WebView get() = creada ?: crear().also { creada = it }
  val interna get() = paginaInterna(url)
  val visible: String get() = when { fallo.isNotEmpty() -> fallo; interna == "inicio" -> ""; interna != null -> "fenix://$interna/"; url == "about:blank" -> ""; else -> url }
  val cookies: CookieManager get() = if (privada) ProfileStore.getInstance().getOrCreateProfile(Privado.nombre).cookieManager else CookieManager.getInstance()

  private fun olvidar() { creada = null; scripts.clear(); canalClaves = null; canalApi = null }

  private fun crear(): WebView {
    val w = WebView(nav)
    if (privada) WebViewCompat.setProfile(w, Privado.nombre)
    w.setBackgroundColor(Color.WHITE)
    w.settings.apply {
      javaScriptEnabled = true; domStorageEnabled = true; setSupportMultipleWindows(true); builtInZoomControls = true; displayZoomControls = false
      useWideViewPort = true; loadWithOverviewMode = true; allowFileAccess = false; allowContentAccess = false; mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
    }
    agente(w)
    if (WebViewFeature.isFeatureSupported(WebViewFeature.REQUESTED_WITH_HEADER_ALLOW_LIST)) WebSettingsCompat.setRequestedWithHeaderOriginAllowList(w.settings, setOf("https://ocultar.fenix.invalid"))
    w.webViewClient = Cliente(); w.webChromeClient = Marco()
    w.setDownloadListener { u, ua, disp, mime, _ ->
      if (u.startsWith("blob:")) nav.decir("Esta web usa un tipo de descarga que aún no se admite.")
      else if (u.startsWith("data:") || u.startsWith("http")) { Descargas.iniciar(u, ua, disp, mime, url.takeIf { it.startsWith("http") && !privada }, cookies, privada); nav.decir("Descargando…") }
    }
    w.setOnLongClickListener { nav.menuContexto(this, w.hitTestResult) }
    w.setFindListener { i, n, fin -> if (fin) nav.encontrado(if (n == 0) "Nada" else "${i + 1} de $n") }
    if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
      WebViewCompat.addWebMessageListener(w, "fenixApi", setOf("https://*$INTERNO")) { _, m, origen, principal, canal ->
        val o = Uri.parse(origen.toString()); if (!principal || paginaInterna("https://${o.host}/") == null) return@addWebMessageListener
        canalApi = canal; val j = JSONObject(m.data ?: "{}"); if (j.has("id")) nav.puente.atender(this, j) { r -> try { canal.postMessage(r.put("id", j.getInt("id")).toString()) } catch (e: Exception) {} }
      }
      WebViewCompat.addWebMessageListener(w, "fenixClave", setOf("*")) { _, m, origen, principal, canal ->
        if (!principal || origen.toString().endsWith(INTERNO)) return@addWebMessageListener
        canalClaves = canal; val j = try { JSONObject(m.data ?: "{}") } catch (e: Exception) { return@addWebMessageListener }
        if (j.has("clave")) nav.claveEscrita(this, origen.toString(), j.optString("usuario").take(300), j.optString("clave").take(1000))
      }
    }
    proteger(w); cookiesDeTerceros(w)
    return w
  }
  /** Se presenta como Chromium corriente, sin el modelo del teléfono ni la versión exacta. */
  private fun agente(w: WebView) {
    val v = Regex("Chrome/(\\d+)").find(WebSettings.getDefaultUserAgent(nav))?.groupValues?.get(1) ?: "140"
    w.settings.userAgentString = if (escritorio) "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/$v.0.0.0 Safari/537.36"
      else "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/$v.0.0.0 Mobile Safari/537.36"
    if (WebViewFeature.isFeatureSupported(WebViewFeature.USER_AGENT_METADATA)) {
      val marcas = listOf("Chromium" to v, "Not A(Brand" to "24").map { (n, x) -> UserAgentMetadata.BrandVersion.Builder().setBrand(n).setMajorVersion(x).setFullVersion("$x.0.0.0").build() }
      WebSettingsCompat.setUserAgentMetadata(w.settings, UserAgentMetadata.Builder().setBrandVersionList(marcas).setFullVersion("$v.0.0.0").setPlatform(if (escritorio) "Linux" else "Android").setPlatformVersion("").setArchitecture("").setModel("").setMobile(!escritorio).build())
    }
  }
  fun cambiarEscritorio() { escritorio = !escritorio; agente(web); recargar() }
  fun cookiesDeTerceros(w: WebView = web) = cookies.setAcceptThirdPartyCookies(w, !Datos.aj("cookiesTerceros"))

  /** Scripts que se ejecutan antes que los de cada página. Se renuevan al cambiar los ajustes o la VPN. */
  fun proteger(w: WebView = web) {
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return
    scripts.forEach { it.remove() }; scripts.clear()
    val todos = setOf("*"); val fuera = "if(location.hostname.endsWith('$INTERNO'))return;"
    scripts += WebViewCompat.addDocumentStartJavaScript(w, PUENTE_JS, setOf("https://*$INTERNO"))
    scripts += WebViewCompat.addDocumentStartJavaScript(w, "(()=>{$fuera const c=window.fenixClave;try{delete window.fenixClave}catch{}if(window!==top||!c||!/^https?:$/.test(location.protocol))return;const oy={},ipcRenderer={send:(n,d)=>c.postMessage(JSON.stringify(d)),on:(n,f)=>{oy[n]=f}};c.onmessage=e=>oy.rellenar&&oy.rellenar(null,JSON.parse(e.data));c.postMessage('{}');$CLAVES_JS;contrasenas()})()", todos)
    val v = Vpn.estado
    if (Vpn.activa) scripts += WebViewCompat.addDocumentStartJavaScript(w, SIN_RTC_JS, todos)
    if (Datos.aj("antidetect")) {
      // Solo la hora: el idioma de las peticiones lo fija Android al abrir la app y mostrar otro se notaría.
      val z = if (Datos.aj("hora") && v.fase == "conectada" && v.zona.isNotEmpty()) "${JSONObject.quote(v.zona)},undefined" else "undefined,undefined"
      // La semilla depende del sitio principal y de un secreto que cambia en cada sesión.
      val s = JSONObject.quote(Datos.secreto + if (privada) "p" + Privado.nombre else "n")
      scripts += WebViewCompat.addDocumentStartJavaScript(w, "(()=>{$fuera if(window!==top&&location.href==='about:blank')return;let h=location.hostname;try{const a=location.ancestorOrigins;if(a.length)h=new URL(a[a.length-1]).hostname}catch{}let x=0xdeadbeef,y=0x41c6ce57;for(const c of $s+h){const k=c.charCodeAt(0);x=Math.imul(x^k,2654435761);y=Math.imul(y^k,1597334677)}x=Math.imul(x^x>>>16,2246822507)^Math.imul(y^y>>>13,3266489909);$HUELLA_JS;huella(x|0,$z)})()", todos)
    }
  }

  fun ir(u: String) {
    if (!Licencia.valida && paginaInterna(u) == null) return abrirInterna("licencia") // sin licencia no se navega
    anterior = url; permiso = paginaInterna(u) != null; fallo = ""; pendiente = null; url = u; cargando = true
    web.loadUrl(u)
  }
  fun abrirInterna(n: String, consulta: String = "") = ir("https://$n$INTERNO/$consulta")
  fun error(u: String, c: String) { abrirInterna("error", "?u=${Uri.encode(u)}&c=${Uri.encode(c)}"); fallo = u }
  fun asegurar() { pendiente?.let { ir(it) } }
  fun recargar() { if (fallo.isNotEmpty()) ir(fallo) else { permiso = interna != null; web.reload() } }
  private fun pasosAtras(): Int { val h = web.copyBackForwardList(); if (interna == "error" && h.currentIndex >= 2 && paginaInterna(h.getItemAtIndex(h.currentIndex - 1).url) == null) return 2; return 1 }
  val puedeAtras get() = viva && web.canGoBack(); val puedeAdelante get() = viva && web.canGoForward()
  fun atras() { if (puedeAtras) { permiso = true; val n = pasosAtras(); fallo = ""; web.goBackOrForward(-n) } }
  fun adelante() { if (puedeAdelante) { permiso = true; fallo = ""; web.goForward() } }
  fun rellenar(c: JSONObject) { if (Datos.origenValido(url) == c.getString("origen")) canalClaves?.postMessage(JSONObject().put("origen", c.getString("origen")).put("usuario", c.getString("usuario")).put("clave", c.getString("clave")).toString()) }
  fun avisarPagina(que: String) { if (interna != null) try { canalApi?.postMessage(JSONObject().put("que", que).toString()) } catch (e: Exception) {} }
  fun cerrar() { aviso?.cerrar?.invoke(); aviso = null; creada?.let { it.stopLoading(); it.webChromeClient = null; it.destroy() }; creada = null }

  private val vacia get() = WebResourceResponse("text/plain", "utf-8", 403, "Bloqueado", mapOf("Access-Control-Allow-Origin" to "*"), ByteArrayInputStream(ByteArray(0)))

  inner class Cliente : WebViewClient() {
    /** La web que va a abrir: una pestaña nueva pide cosas antes de que Android diga en cuál está. */
    @Volatile private var destino = ""
    override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? {
      val u = r.url.toString()
      if (r.url.host?.endsWith(INTERNO) == true) return servir(r)
      if (!Licencia.valida) { if (r.isForMainFrame) principal.postDelayed({ if (viva && !Licencia.valida && interna != "licencia") abrirInterna("licencia") }, 300); return if (r.isForMainFrame) WebResourceResponse(null, null, 204, "Nada", emptyMap(), null) else vacia }
      if (r.isForMainFrame) { synchronized(empresas) { empresas.clear() }; ia.clear(); destino = u } // aquí y no en onPageStarted, que puede llegar después de los primeros bloqueos
      if (r.isForMainFrame || !(u.startsWith("http:") || u.startsWith("https:"))) return null
      val sitio = Bloqueador.host(if (url.startsWith("http")) url else destino); val libre = Datos.aj("bloqueador") && Bloqueador.permitido(sitio, privada)
      if (Datos.aj("bloqueador") && !libre) Bloqueador.rastreador(u, sitio)?.let { e -> synchronized(empresas) { empresas[e] = (empresas[e] ?: 0) + 1 }; nav.bloqueadosSesion++; enPrincipal { nav.pintarPronto() }; return vacia }
      if (Datos.aj("bloqueador") && !libre && Datos.aj("ia")) try {
        val h = Bloqueador.host(u)
        if (IA.rastrea(u, h, sitio, r)) Bloqueador.cortarIA(h, sitio, IA.delicado(r), !privada || Datos.aj("iaPrivada"))?.let { nuevo ->
          ia.add(h); synchronized(empresas) { empresas["IA: $h"] = (empresas["IA: $h"] ?: 0) + 1 }; nav.bloqueadosSesion++
          enPrincipal { if (nuevo) nav.avisarIA(this@Pestana, h); nav.pintarPronto() }; return vacia
        }
      } catch (e: Exception) {}
      if (Datos.aj("aprender") && !privada) Bloqueador.aprender(u, sitio)
      return null
    }
    private fun servir(r: WebResourceRequest): WebResourceResponse {
      val n = r.url.host!!.removeSuffix(INTERNO)
      // 204 cancela la navegación: una web no puede dejar una página interna ni en el historial.
      if (n !in PAGINAS || r.method != "GET" || (if (r.isForMainFrame) !permiso else interna != n && !permiso)) return if (r.isForMainFrame) WebResourceResponse(null, null, 204, "Nada", emptyMap(), null) else vacia
      val f = r.url.path.orEmpty().trim('/').ifEmpty { "pagina.html" }
      val tipo = mapOf("html" to "text/html", "js" to "text/javascript", "css" to "text/css", "png" to "image/png", "webp" to "image/webp")[f.substringAfterLast('.')]
      if (tipo == null || '/' in f || ".." in f) return vacia
      return try { WebResourceResponse(tipo, if (tipo.startsWith("text")) "utf-8" else null, 200, "OK", mapOf("Content-Security-Policy" to "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'", "Cache-Control" to "no-store"), nav.assets.open("paginas/$f")) } catch (e: Exception) { vacia }
    }
    override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
      val u = r.url.toString(); val s = r.url.scheme?.lowercase() ?: return true
      if (r.url.host?.endsWith(INTERNO) == true) return interna == null
      if (s == "http" || s == "https") {
        if (r.isForMainFrame && Datos.aj("limpiar")) Bloqueador.limpiar(u)?.let { v.loadUrl(it); return true }
        return false
      }
      if (s == "fenix") { if (interna != null) r.url.host?.let { if (it in PAGINAS) nav.abrirInterna(it) }; return true }
      if (s in listOf("about", "blob", "data", "javascript")) return false
      if (r.isForMainFrame || r.hasGesture()) nav.abrirApp(this@Pestana, u); return true
    }
    override fun onPageStarted(v: WebView, u: String, i: Bitmap?) {
      anterior = ""; url = u; cargando = true; icono = null; titulo = ""
      if (paginaInterna(u) != "error") fallo = ""
      if (paginaInterna(u) == null) permiso = false
      nav.pintarPronto()
    }
    override fun doUpdateVisitedHistory(v: WebView, u: String, recarga: Boolean) { url = u; if (!privada && interna == null && !recarga) Datos.anotar(u, "", false); nav.pintarPronto() }
    override fun onPageFinished(v: WebView, u: String) { cargando = false; permiso = false; v.title?.let { if (it.isNotEmpty() && !it.startsWith("http")) titulo = it }; nav.pintarPronto(); nav.guardarSesion() }
    override fun onReceivedError(v: WebView, r: WebResourceRequest, e: WebResourceError) { val u = r.url.toString(); if (u == anterior && u != url) return; if (r.isForMainFrame && e.description != "net::ERR_ABORTED" && paginaInterna(r.url.toString()) == null) v.post { error(r.url.toString(), e.description.toString()) } }
    override fun onReceivedSslError(v: WebView, h: SslErrorHandler, e: SslError) { h.cancel(); if (e.url == url || e.url == v.url) v.post { error(e.url, "net::ERR_CERT_INVALID") } }
    override fun onReceivedHttpAuthRequest(v: WebView, h: HttpAuthHandler, host: String, r: String?) {
      nav.ponerAviso(this@Pestana, Aviso("$host pide usuario y contraseña.", "Entrar", "Cancelar", campos = true, si = { u, c -> h.proceed(u, c) }, cerrar = { h.cancel() }))
    }
    override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean { val u = visible; nav.reemplazar(this@Pestana) { creada?.destroy(); olvidar() }; if (u.startsWith("http")) error(u, "CRASH") else abrirInterna("inicio"); return true }
  }

  inner class Marco : WebChromeClient() {
    override fun onProgressChanged(v: WebView, p: Int) { progreso = p; nav.pintarProgreso(this@Pestana) }
    override fun onReceivedTitle(v: WebView, t: String?) { titulo = t.orEmpty(); if (!privada && interna == null) Datos.anotar(url, titulo, true); nav.pintarPronto() }
    override fun onReceivedIcon(v: WebView, b: Bitmap?) { if (interna == null) { icono = b; nav.pintarPronto() } }
    override fun onCreateWindow(v: WebView, dialogo: Boolean, gesto: Boolean, m: Message): Boolean {
      if (!gesto) return false // ventanas emergentes sin que el usuario toque nada
      val p = nav.nuevaPestana(null, privada, despues = this@Pestana); (m.obj as WebView.WebViewTransport).webView = p.web; m.sendToTarget(); return true
    }
    override fun onCloseWindow(v: WebView) = nav.cerrar(this@Pestana)
    override fun onShowCustomView(v: View, c: CustomViewCallback) = nav.pantallaCompleta(v, c)
    override fun onHideCustomView() = nav.salirCompleta()
    override fun onShowFileChooser(v: WebView, c: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean { nav.elegirParaWeb(c, p); return true }
    override fun onPermissionRequest(r: PermissionRequest) = nav.pedirPermiso(r)
    override fun onGeolocationPermissionsShowPrompt(o: String, c: GeolocationPermissions.Callback) = c.invoke(o, false, false)
  }

  companion object {
    private var cuenta = 0
    val PAGINAS = linkedMapOf("inicio" to "Nueva pestaña", "favoritos" to "Favoritos", "historial" to "Historial", "descargas" to "Descargas", "vpn" to "VPN Fénix", "antideteck" to "Antideteck Fénix", "ajustes" to "Ajustes", "claves" to "Contraseñas", "licencia" to "Licencia", "error" to "No se pudo abrir")
    private fun activo(n: String) = Datos.app.assets.open(n).bufferedReader().use { it.readText() }
    private val HUELLA_JS by lazy { activo("huella.js") }
    private val CLAVES_JS by lazy { activo("claves.js") }
    private const val PUENTE_JS = "(()=>{const c=window.fenixApi,esp={},oy=[];let n=0;c.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){esp[m.id]&&esp[m.id](m);delete esp[m.id]}else oy.forEach(f=>f(m.que))};window.fenix={pedir:(a,d)=>new Promise(r=>{esp[++n]=r;c.postMessage(JSON.stringify({id:n,accion:a,datos:d}))}),alCambiar:f=>oy.push(f)};c.postMessage('{}')})()"
    /** WebView no permite limitar WebRTC a la VPN, así que se quita mientras está activa. */
    private const val SIN_RTC_JS = "(()=>{const N=['RTCPeerConnection','webkitRTCPeerConnection','RTCDataChannel','RTCIceTransport'];const q=w=>{for(const n of N)try{delete w[n]}catch{}for(const n of['contentWindow','contentDocument']){const P=w.HTMLIFrameElement.prototype,d=Object.getOwnPropertyDescriptor(P,n);Object.defineProperty(P,n,{...d,get:new Proxy(d.get,{apply:(f,y,a)=>{const r=Reflect.apply(f,y,a);try{const v=n==='contentWindow'?r:r&&r.defaultView;if(v&&v.RTCPeerConnection)q(v)}catch{}return r}})})}};q(window)})()"
  }
}

class Aviso(val texto: String, val botonSi: String, val botonNo: String, val botonNunca: String = "", val campos: Boolean = false, val si: (String, String) -> Unit, val nunca: () -> Unit = {}, val cerrar: (() -> Unit)? = null, val ia: List<String> = emptyList())
