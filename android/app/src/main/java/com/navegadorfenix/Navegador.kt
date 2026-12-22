package com.navegadorfenix

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.KeyguardManager
import android.content.*
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.net.Uri
import android.os.*
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.OpenableColumns
import android.text.Editable
import android.text.InputType
import android.text.TextUtils
import android.text.TextWatcher
import android.view.*
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.webkit.*
import android.widget.*
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject

@SuppressLint("SetTextI18n")
class Navegador : Activity() {
  val pestanas = ArrayList<Pestana>(); var activa: Pestana? = null; var ultimaWeb: Pestana? = null
  @Volatile var bloqueadosSesion = 0
  val puente = Puente(this)
  val chromium by lazy { WebViewCompat.getCurrentWebViewPackage(this)?.versionName ?: "?" }
  private val cerradas = ArrayList<String>()

  // ---------- Interfaz: mismos colores y orden que en Windows ----------
  private val VINO = 0xFF14261A.toInt(); private val CENIZA = 0xFFEDF0E6.toInt(); private val LILA = 0xFFE0D8F5.toInt(); private val TINTA = 0xFF18241B.toInt(); private val SUAVE = 0xFF5B6A5D.toInt()
  private val BRASA = 0xFF8F5C00.toInt(); private val ROJO = 0xFFB3301A.toInt(); private val VERDE = 0xFF1D6B45.toInt(); private val ORO = 0xFFE5AB2E.toInt(); private val CLARO = 0xFFD5DCC8.toInt(); private val BORDE = 0xFFC6CEBD.toInt()
  private lateinit var raiz: FrameLayout; private lateinit var columna: LinearLayout; private lateinit var tira: LinearLayout; private lateinit var rollo: HorizontalScrollView
  private lateinit var barra: LinearLayout; private lateinit var pie: LinearLayout; lateinit var url: EditText; private lateinit var caja: LinearLayout
  private lateinit var seguro: TextView; private lateinit var bloqueados: TextView; private lateinit var bClave: ImageView; private lateinit var bMarcar: ImageView; private lateinit var bRecargar: ImageView
  private lateinit var bAtras: LinearLayout; private lateinit var bAdelante: LinearLayout; private lateinit var bHuella: LinearLayout; private lateinit var bVpn: LinearLayout; private lateinit var bMenu: LinearLayout
  private lateinit var linea: ProgressBar; private lateinit var zonaAviso: LinearLayout; private lateinit var zonaBuscar: LinearLayout; private lateinit var cuenta: TextView; private lateinit var qBuscar: EditText
  private lateinit var contenido: FrameLayout; private lateinit var sugerencias: LinearLayout
  private var avisoGlobal: Aviso? = null; private var avisoPintado: Aviso? = null; private var escribiendo = false

  private fun dp(n: Number) = (n.toFloat() * resources.displayMetrics.density + .5f).toInt()
  private fun fondo(color: Int, radio: Int = 8, borde: Int? = null, anchoBorde: Int = 1) = GradientDrawable().apply { setColor(color); cornerRadius = dp(radio).toFloat(); borde?.let { setStroke(dp(anchoBorde), it) } }
  private fun toque(base: GradientDrawable? = null, radio: Int = 8) = RippleDrawable(ColorStateList.valueOf(0x22000000), base, fondo(Color.WHITE, radio))
  private fun icono(r: Int, desc: String, color: Int = TINTA, ancho: Int = 44, f: (View) -> Unit) = ImageView(this).apply {
    setImageResource(r); imageTintList = ColorStateList.valueOf(color); scaleType = ImageView.ScaleType.CENTER; contentDescription = desc; background = toque(); setOnClickListener(f); layoutParams = LinearLayout.LayoutParams(dp(ancho), dp(44))
  }
  private fun texto(t: String, tam: Float = 14f, color: Int = TINTA) = TextView(this).apply { text = t; textSize = tam; setTextColor(color) }
  private fun boton(t: String, lleno: Boolean = false, f: () -> Unit) = texto(t).apply { gravity = Gravity.CENTER; minHeight = dp(44); setPadding(dp(14), 0, dp(14), 0); if (lleno) typeface = Typeface.DEFAULT_BOLD; background = toque(if (lleno) fondo(ORO) else null); setOnClickListener { f() }; accesoBoton() }
  private fun TextView.accesoBoton() { accessibilityDelegate = object : View.AccessibilityDelegate() { override fun onInitializeAccessibilityNodeInfo(h: View, i: android.view.accessibility.AccessibilityNodeInfo) { super.onInitializeAccessibilityNodeInfo(h, i); i.className = Button::class.java.name } } }
  private fun campo(pista: String, secreto: Boolean = false) = EditText(this).apply { hint = pista; textSize = 15f; setTextColor(TINTA); setHintTextColor(SUAVE); background = fondo(Color.WHITE, 8, BORDE); setPadding(dp(10), 0, dp(10), 0); minHeight = dp(44); isSingleLine = true; inputType = if (secreto) InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD else InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS }
  private fun fila() = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL }
  private fun botonPie(r: Int, t: String, f: (View) -> Unit) = LinearLayout(this).apply {
    orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; background = toque(); contentDescription = t; setOnClickListener(f)
    addView(ImageView(context).apply { setImageResource(r); imageTintList = ColorStateList.valueOf(TINTA) }, dp(22), dp(22))
    addView(texto(t, 10.5f, SUAVE).apply { isSingleLine = true; ellipsize = TextUtils.TruncateAt.END }, -2, -2); layoutParams = LinearLayout.LayoutParams(0, -1, 1f)
  }
  private fun LinearLayout.tinte(c: Int) { (getChildAt(0) as ImageView).imageTintList = ColorStateList.valueOf(c); (getChildAt(1) as TextView).setTextColor(c) }
  private fun LinearLayout.activar(si: Boolean) { isEnabled = si; alpha = if (si) 1f else .35f }

  private fun construir() {
    columna = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(VINO) }
    tira = LinearLayout(this).apply { gravity = Gravity.BOTTOM }
    rollo = HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false; addView(tira, -2, -1) }
    columna.addView(fila().apply { gravity = Gravity.BOTTOM; setPadding(dp(6), dp(4), 0, 0); addView(rollo, LinearLayout.LayoutParams(0, -1, 1f)); addView(icono(R.drawable.ic_mas, "Nueva pestaña", CLARO, 48) { nueva() }) }, -1, dp(44))
    seguro = texto("No seguro", 12f, ROJO).apply { setPadding(dp(4), 0, dp(4), 0) }
    url = campo("Busca o escribe una dirección").apply {
      background = null; setPadding(dp(8), 0, dp(4), 0); setSelectAllOnFocus(true); inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI; imeOptions = EditorInfo.IME_ACTION_GO
      setOnEditorActionListener { _, _, e -> if (e == null || e.action == KeyEvent.ACTION_DOWN) ir(text.toString()); true }
      setOnFocusChangeListener { _, si -> escribiendo = si; caja.background = fondo(Color.WHITE, 10, if (si) BRASA else BORDE, if (si) 2 else 1); if (!si) { sugerir(""); pintar() } }
      addTextChangedListener(object : TextWatcher { override fun afterTextChanged(s: Editable) { if (hasFocus()) sugerir(s.toString()) }; override fun beforeTextChanged(a: CharSequence, b: Int, c: Int, d: Int) {}; override fun onTextChanged(a: CharSequence, b: Int, c: Int, d: Int) {} })
    }
    bloqueados = texto("", 12f, SUAVE).apply { gravity = Gravity.CENTER; minHeight = dp(40); setPadding(dp(6), 0, dp(6), 0); background = toque(); setOnClickListener { quienRastrea() }; accesoBoton() }
    bClave = icono(R.drawable.ic_llave, "Rellenar contraseña guardada", ancho = 40) { rellenarClave(it) }
    bMarcar = icono(R.drawable.ic_estrella, "Guardar en favoritos", ancho = 40) { marcar() }
    bRecargar = icono(R.drawable.ic_recargar, "Recargar") { activa?.let { if (it.cargando) it.web.stopLoading() else it.recargar() } }
    caja = fila().apply { background = fondo(Color.WHITE, 10, BORDE); setPadding(dp(6), 0, dp(2), 0); addView(seguro); addView(url, LinearLayout.LayoutParams(0, -1, 1f)); addView(bloqueados); addView(bClave); addView(bMarcar) }
    barra = fila().apply { setPadding(dp(8), dp(5), dp(4), dp(5)); addView(caja, LinearLayout.LayoutParams(0, dp(44), 1f)); addView(bRecargar) }
    columna.addView(barra, -1, -2)
    linea = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply { max = 100; progressTintList = ColorStateList.valueOf(ORO); progressBackgroundTintList = ColorStateList.valueOf(CENIZA) }
    columna.addView(linea, -1, dp(3))
    zonaAviso = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(0xFFFFF5D9.toInt()); setPadding(dp(12), dp(8), dp(12), dp(4)); visibility = View.GONE }
    columna.addView(zonaAviso, -1, -2)
    qBuscar = campo("Buscar en la página").apply { imeOptions = EditorInfo.IME_ACTION_SEARCH; setOnEditorActionListener { _, _, _ -> activa?.web?.findNext(true); true }
      addTextChangedListener(object : TextWatcher { override fun afterTextChanged(s: Editable) { if (s.isEmpty()) { activa?.web?.clearMatches(); cuenta.text = "" } else activa?.web?.findAllAsync(s.toString()) }; override fun beforeTextChanged(a: CharSequence, b: Int, c: Int, d: Int) {}; override fun onTextChanged(a: CharSequence, b: Int, c: Int, d: Int) {} }) }
    cuenta = texto("", 13f, SUAVE).apply { setPadding(dp(8), 0, dp(4), 0) }
    zonaBuscar = fila().apply { setBackgroundColor(CENIZA); setPadding(dp(8), dp(2), dp(4), dp(6)); visibility = View.GONE; addView(qBuscar, LinearLayout.LayoutParams(0, dp(44), 1f)); addView(cuenta)
      addView(icono(R.drawable.ic_atras, "Anterior") { activa?.web?.findNext(false) }); addView(icono(R.drawable.ic_adelante, "Siguiente") { activa?.web?.findNext(true) }); addView(icono(R.drawable.ic_x, "Cerrar búsqueda") { cerrarBuscar() }) }
    columna.addView(zonaBuscar, -1, -2)
    contenido = FrameLayout(this).apply { setBackgroundColor(Color.WHITE) }
    sugerencias = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(Color.WHITE); elevation = dp(6).toFloat(); visibility = View.GONE }
    columna.addView(contenido, LinearLayout.LayoutParams(-1, 0, 1f)); contenido.addView(sugerencias, FrameLayout.LayoutParams(-1, -2))
    bAtras = botonPie(R.drawable.ic_atras, "Atrás") { activa?.atras() }; bAdelante = botonPie(R.drawable.ic_adelante, "Adelante") { activa?.adelante() }
    bHuella = botonPie(R.drawable.ic_huella, "Antideteck") { abrirInterna("antideteck") }; bVpn = botonPie(R.drawable.ic_escudo, "VPN") { abrirInterna("vpn") }; bMenu = botonPie(R.drawable.ic_menu, "Menú") { menu(it) }
    pie = fila().apply { addView(bAtras); addView(bAdelante); addView(botonPie(R.drawable.ic_casa, "Inicio") { activa?.abrirInterna("inicio") }); addView(bHuella); addView(bVpn); addView(bMenu) }
    columna.addView(pie, -1, dp(52))
    raiz = FrameLayout(this).apply { setBackgroundColor(VINO); addView(columna, -1, -1) }
    raiz.setOnApplyWindowInsetsListener { _, i ->
      if (Build.VERSION.SDK_INT >= 30) { val b = i.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()); val t = i.getInsets(WindowInsets.Type.ime()); val teclado = t.bottom > 0
        columna.setPadding(b.left, b.top, b.right, maxOf(b.bottom, t.bottom)); pie.visibility = if (teclado) View.GONE else View.VISIBLE; WindowInsets.CONSUMED }
      else { @Suppress("DEPRECATION") columna.setPadding(i.systemWindowInsetLeft, i.systemWindowInsetTop, i.systemWindowInsetRight, i.systemWindowInsetBottom); @Suppress("DEPRECATION") i.consumeSystemWindowInsets() }
    }
    if (Build.VERSION.SDK_INT >= 30) window.setDecorFitsSystemWindows(false)
    setContentView(raiz)
  }

  // ---------- Ciclo de vida ----------
  override fun onCreate(b: Bundle?) {
    super.onCreate(b); actual = this
    construir()
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) AlertDialog.Builder(this).setMessage("Tu Android System WebView es antiguo. Actualízalo en Play Store para que funcionen el Antideteck, las pestañas privadas y la VPN.").setPositiveButton("Entendido", null).show()
    Privado.alAbrir()
    Vpn.alCambiar = { e -> actual?.cambioVpn(e) }
    Descargas.alCambiar = { d, fin -> actual?.let { n -> n.avisarPaginas("descargas"); if (fin && d.estado == "lista") n.avisar(Aviso("${d.nombre} se descargó.", "Abrir", "Cerrar", si = { _, _ -> n.abrirDescarga(d) }), 9000) else if (fin && d.estado == "fallida") n.decir("Falló la descarga de ${d.nombre}") } }
    Actualizador.alCambiar = { actual?.let { n -> n.avisarPaginas("ajustes"); if (Actualizador.fase == "lista") n.avisar(Aviso("La versión ${Actualizador.version} está lista.", "Instalar", "Después", si = { _, _ -> Actualizador.instalar() })) } }
    Licencia.iniciar(); Licencia.alCambiar = { actual?.cambioLicencia() }
    if (Licencia.valida) Vpn.alAbrir()
    val previas = if (Datos.aj("restaurar") && Licencia.valida) Datos.json.getJSONArray("sesion").textos() else emptyList()
    previas.forEach { pestanas += Pestana(this, false, it).apply { url = it } }
    if (!Licencia.valida) nuevaPestana("licencia", false) else if (!abrirIntent(intent)) { if (pestanas.isEmpty()) nueva() else activar(pestanas.getOrElse(Datos.json.optInt("sesionActiva")) { pestanas.last() }) }
    Actualizador.buscar(); principal.postDelayed({ Licencia.comprobar(); avisarVencimiento() }, 4000)
  }
  override fun onNewIntent(i: Intent) { super.onNewIntent(i); abrirIntent(i) }
  private fun abrirIntent(i: Intent?): Boolean {
    val u = when (i?.action) { Intent.ACTION_VIEW -> i.dataString?.takeIf { it.startsWith("http", true) && paginaInterna(it) == null }; Intent.ACTION_SEND -> i.getStringExtra(Intent.EXTRA_TEXT)?.let { t -> Regex("https?://\\S+").find(t)?.value ?: t }; else -> null } ?: return false
    nuevaPestana(resolver(u), false); return true
  }
  override fun onPause() { super.onPause(); guardarSesion(); Datos.guardarYa(); if (Build.VERSION.SDK_INT >= 26) CookieManager.getInstance().flush() }
  override fun onResume() { super.onResume(); if (::raiz.isInitialized) { Actualizador.buscar(); Licencia.revisar() } }
  override fun onDestroy() { if (actual === this) actual = null; pestanas.toList().forEach { it.cerrar() }; if (pestanas.any { it.privada }) Privado.terminar(); super.onDestroy() }
  fun guardarSesion() {
    if (!Licencia.valida) return // no perder las pestañas guardadas mientras renueva
    val l = pestanas.filter { !it.privada && it.visible.startsWith("http") }
    Datos.json.put("sesion", JSONArray(l.take(50).map { it.visible })); Datos.json.put("sesionActiva", l.indexOf(activa).coerceAtLeast(0)); Datos.guardar()
  }

  // ---------- Pestañas ----------
  fun nueva(privada: Boolean = activa?.privada == true) = nuevaPestana("inicio", privada)
  /** destino: dirección web, nombre de página interna o null si la carga otra ventana. */
  fun nuevaPestana(destino: String?, privada: Boolean, despues: Pestana? = null, fondo: Boolean = false): Pestana {
    if (privada && !Privado.disponible) { decir("Actualiza Android System WebView en Play Store para usar pestañas privadas."); return activa ?: nuevaPestana(destino, false) }
    val p = Pestana(this, privada); val i = despues?.let { pestanas.indexOf(it) } ?: -1
    if (i >= 0) pestanas.add(i + 1, p) else pestanas.add(p)
    if (destino != null) { if (destino in Pestana.PAGINAS) p.abrirInterna(destino) else p.ir(destino) } else p.web
    if (!fondo) activar(p) else pintarPronto()
    return p
  }
  fun activar(p: Pestana) {
    if (zonaBuscar.visibility == View.VISIBLE && p !== activa) cerrarBuscar()
    val antes = activa; activa = p; p.asegurar()
    if (antes !== p) { antes?.takeIf { it.viva }?.web?.let { contenido.removeView(it); it.onPause() } }
    if (p.web.parent == null) contenido.addView(p.web, 0, FrameLayout.LayoutParams(-1, -1))
    p.web.onResume(); escribiendo = false; url.clearFocus(); p.web.requestFocus(); ocultarTeclado()
    if (p.interna == null && p.url.startsWith("http")) ultimaWeb = p
    // Como en Chrome: sin capturas ni vista previa de lo privado en el selector de apps.
    if (p.privada) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE) else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    pintar(); rollo.post { tira.getChildAt(pestanas.indexOf(p))?.let { rollo.smoothScrollTo(maxOf(0, it.left - dp(60)), 0) } }
  }
  fun cerrar(p: Pestana) {
    val i = pestanas.indexOf(p); if (i < 0) return
    if (!p.privada && p.visible.startsWith("http")) cerradas += p.visible
    pestanas.removeAt(i); if (ultimaWeb === p) ultimaWeb = null
    if (p.viva) contenido.removeView(p.web); p.cerrar()
    if (p.privada && pestanas.none { it.privada }) Privado.terminar()
    if (activa === p) { activa = null; if (pestanas.isEmpty()) nueva(false) else activar(pestanas[minOf(i, pestanas.size - 1)]) } else pintar()
    guardarSesion()
  }
  fun reemplazar(p: Pestana, f: () -> Unit) { if (p.viva) contenido.removeView(p.web); f(); if (activa === p) contenido.addView(p.web, 0, FrameLayout.LayoutParams(-1, -1)) }
  fun abrirInterna(n: String) {
    pestanas.find { it.interna == n && !it.privada }?.let { return activar(it) }
    if (activa?.interna == "inicio" && activa?.privada == false) { activa!!.abrirInterna(n); pintarPronto() } else nuevaPestana(n, false, activa)
  }
  fun resolver(t0: String): String {
    val t = t0.trim()
    if (Regex("^https?://.+", RegexOption.IGNORE_CASE).matches(t)) return t
    if (Regex("^(localhost|\\d{1,3}(\\.\\d{1,3}){3})(:\\d+)?([/?#].*)?$", RegexOption.IGNORE_CASE).matches(t)) return "http://$t"
    if (Regex("^[^/?#@\\s]+\\.[a-z\\u00a1-\\uffff]{2,}(:\\d+)?([/?#]\\S*)?$", RegexOption.IGNORE_CASE).matches(t)) return "https://$t"
    return (BUSCADORES[Datos.ajustes.optString("buscador")] ?: BUSCADORES["duckduckgo"]!!).second + Uri.encode(t)
  }
  fun ir(t: String) {
    if (t.isBlank()) return; soltarBarra(); val p = activa ?: return
    Regex("^fenix://(\\w+)/?$").find(t.trim())?.let { if (it.groupValues[1] in Pestana.PAGINAS) p.abrirInterna(it.groupValues[1]); pintarPronto(); return }
    val u = resolver(t); if (paginaInterna(u) != null) return
    p.ir(if (Datos.aj("limpiar")) Bloqueador.limpiar(u) ?: u else u); pintarPronto()
  }
  private fun soltarBarra() { url.clearFocus(); ocultarTeclado(); activa?.web?.requestFocus() }
  private fun ocultarTeclado() { getSystemService(InputMethodManager::class.java).hideSoftInputFromWindow(raiz.windowToken, 0) }

  // ---------- Pintar ----------
  private var pintando = false
  fun pintarPronto() { if (pintando) return; pintando = true; principal.postDelayed({ pintando = false; if (!isDestroyed) pintar() }, 40) }
  fun pintarProgreso(p: Pestana) { if (p === activa) { linea.progress = p.progreso; linea.visibility = if (p.progreso in 1..99) View.VISIBLE else View.INVISIBLE } }
  private fun pintar() {
    val a = activa ?: return
    if (a.interna == null && a.url.startsWith("http")) ultimaWeb = a
    val ceniza = if (a.privada) LILA else CENIZA
    while (tira.childCount > pestanas.size) tira.removeViewAt(tira.childCount - 1)
    pestanas.forEachIndexed { i, p ->
      val v = tira.getChildAt(i) as LinearLayout? ?: crearPestana().also { tira.addView(it, dp(168), -1) }
      dp(if (p.privada) 216 else 168).let { w -> if (v.layoutParams.width != w) v.layoutParams = v.layoutParams.apply { width = w } }
      val si = p === a; val c = if (p.privada) (if (si) 0xFFEFE9FF.toInt() else 0xFFD9C9FF.toInt()) else if (si) TINTA else CLARO
      val t = if (p.privada && (p.interna == "inicio" || p.interna == null && p.titulo.isEmpty() && p.visible.isEmpty())) "Nueva Pestaña Privada" else if (p.interna != null) Pestana.PAGINAS[p.interna].orEmpty() else p.titulo.ifEmpty { p.visible.ifEmpty { "Nueva pestaña" } }
      v.background = GradientDrawable().apply { setColor(if (p.privada) (if (si) 0xFF3A2C66.toInt() else 0xFF2A1F4D.toInt()) else if (si) CENIZA else Color.TRANSPARENT); val r = dp(9).toFloat(); cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f) }
      (v.getChildAt(0) as ImageView).apply { if (p.icono != null) setImageBitmap(p.icono) else setImageResource(R.drawable.ave); alpha = if (p.cargando) .5f else 1f }
      (v.getChildAt(1) as TextView).apply { text = t; setTextColor(c) }
      (v.getChildAt(2) as ImageView).imageTintList = ColorStateList.valueOf(c)
      v.contentDescription = (if (p.privada) "Privada: " else "") + t; v.isSelected = si
      v.setOnClickListener { activar(p) }; v.getChildAt(2).setOnClickListener { cerrar(p) }
    }
    barra.setBackgroundColor(ceniza); pie.setBackgroundColor(ceniza); zonaBuscar.setBackgroundColor(ceniza)
    val u = a.visible; val web = u.startsWith("http")
    if (!escribiendo && url.text.toString() != u) { url.setText(u); url.setSelection(0) }
    url.imeOptions = EditorInfo.IME_ACTION_GO or if (a.privada) EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING else 0
    fun ver(v: View, si: Boolean) { v.visibility = if (si) View.VISIBLE else View.GONE }
    ver(seguro, u.startsWith("http:") && !escribiendo); val n = a.bloqueados; val libre = web && a.permitida; ver(bloqueados, (n > 0 || libre) && !escribiendo); bloqueados.text = if (libre) "Sin bloqueo" else if (n == 1) "1 bloqueado" else "$n bloqueados"
    ver(bClave, web && !escribiendo && Datos.clavesDe(u).isNotEmpty()); ver(bMarcar, web && !escribiendo)
    val fav = Datos.json.getJSONArray("favoritos").objetos().any { it.optString("url") == u }; bMarcar.imageTintList = ColorStateList.valueOf(if (fav) 0xFFD08A00.toInt() else TINTA); bMarcar.contentDescription = if (fav) "Quitar de favoritos" else "Guardar en favoritos"
    bRecargar.setImageResource(if (a.cargando) R.drawable.ic_x else R.drawable.ic_recargar); bRecargar.contentDescription = if (a.cargando) "Detener" else "Recargar"
    bAtras.activar(a.puedeAtras); bAdelante.activar(a.puedeAdelante)
    bHuella.tinte(if (Datos.aj("antidetect")) VERDE else SUAVE)
    val v = Vpn.estado; bVpn.tinte(when (v.fase) { "conectada" -> VERDE; "conectando" -> BRASA; "error" -> ROJO; else -> SUAVE })
    (bVpn.getChildAt(1) as TextView).text = when (v.fase) { "conectada" -> "VPN ${bandera(v.pais).ifEmpty { v.pais }}".trim(); "conectando" -> "Conectando"; "error" -> "Bloqueado"; else -> "VPN" }
    pintarProgreso(a); pintarAviso()
  }
  private fun crearPestana() = fila().apply {
    setPadding(dp(10), 0, 0, 0)
    addView(ImageView(context).apply { clipToOutline = true; background = fondo(Color.TRANSPARENT, 4) }, dp(18), dp(18))
    addView(texto("", 13f).apply { isSingleLine = true; ellipsize = TextUtils.TruncateAt.END; setPadding(dp(8), 0, 0, 0) }, LinearLayout.LayoutParams(0, -2, 1f))
    addView(icono(R.drawable.ic_x, "Cerrar pestaña", ancho = 40) {}.apply { setPadding(dp(13), dp(13), dp(13), dp(13)); scaleType = ImageView.ScaleType.FIT_CENTER }, dp(40), -1)
  }
  private fun sugerir(t0: String) {
    val t = t0.trim().lowercase(); sugerencias.removeAllViews()
    if (t.length >= 2 && escribiendo) {
      val vistos = HashSet<String>()
      (Datos.json.getJSONArray("favoritos").objetos() + Datos.json.getJSONArray("historial").objetos()).asSequence().filter { (it.optString("url") + it.optString("titulo")).lowercase().contains(t) && vistos.add(it.optString("url")) }.take(5).forEach { x ->
        sugerencias.addView(LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(8), dp(16), dp(8)); background = toque(); setOnClickListener { ir(x.getString("url")) }
          for ((s, g, c) in listOf(Triple(x.optString("titulo"), 15f, TINTA), Triple(x.optString("url"), 12f, SUAVE))) addView(texto(s, g, c).apply { isSingleLine = true; ellipsize = TextUtils.TruncateAt.END }) }, -1, -2)
      }
    }
    sugerencias.visibility = if (sugerencias.childCount > 0) View.VISIBLE else View.GONE
  }

  // ---------- Avisos ----------
  val avisoActual get() = activa?.aviso ?: avisoGlobal
  fun ponerAviso(p: Pestana, a: Aviso) { p.aviso?.cerrar?.invoke(); p.aviso = a; pintarPronto() }
  fun avisar(a: Aviso, ms: Long = 0) { avisoGlobal = a; pintarPronto(); if (ms > 0) principal.postDelayed({ if (avisoGlobal === a) { avisoGlobal = null; pintarPronto() } }, ms) }
  fun responder(a: Aviso, si: Boolean, u: String = "", c: String = "", nunca: Boolean = false) { if (avisoGlobal === a) avisoGlobal = null; pestanas.find { it.aviso === a }?.aviso = null; if (si) a.si(u, c) else if (nunca) a.nunca() else a.cerrar?.invoke(); pintar() }
  val avisadosIA = HashSet<String>()
  /** Un aviso por servidor, la primera vez. Se cierra solo y nunca tapa otro más importante. */
  fun avisarIA(p: Pestana, host: String) {
    val ya = p.aviso; if (p !in pestanas || ya != null && ya.ia.isEmpty() || !avisadosIA.add(host)) return
    val l = ya?.ia.orEmpty() + host
    val a = Aviso("Sitio de rastreo bloqueado por la IA de Fénix: ${l[0]}" + if (l.size > 1) " y ${l.size - 1} más" else "", "Entendido", "", "Permitir", si = { _, _ -> }, nunca = { l.forEach { Bloqueador.permitirIA(it) }; if (p.viva) p.recargar() }, ia = l)
    ponerAviso(p, a); principal.postDelayed({ if (p.aviso === a) { p.aviso = null; pintarPronto() } }, 8000)
  }
  private fun pintarAviso() {
    val a = avisoActual; if (a === avisoPintado) return; avisoPintado = a; zonaAviso.removeAllViews(); zonaAviso.visibility = if (a == null) View.GONE else View.VISIBLE; if (a == null) return
    val deIA = a.ia.isNotEmpty(); zonaAviso.setBackgroundColor((if (deIA) 0xFF14261A else 0xFFFFF5D9).toInt()); val t = texto(a.texto, 15f)
    if (deIA) zonaAviso.addView(fila().apply { gravity = android.view.Gravity.CENTER_VERTICAL; t.setTextColor(0xFFF1EAD2.toInt()); addView(android.widget.ImageView(context).apply { setImageResource(R.drawable.ave); contentDescription = "Fénix" }, LinearLayout.LayoutParams(dp(40), dp(40)).apply { marginEnd = dp(10) }); addView(t, LinearLayout.LayoutParams(0, -2, 1f)) }, -1, -2) else zonaAviso.addView(t)
    val u = campo("Usuario"); val c = campo("Contraseña", true)
    if (a.campos) zonaAviso.addView(fila().apply { setPadding(0, dp(6), 0, 0); addView(u, LinearLayout.LayoutParams(0, dp(44), 1f).apply { marginEnd = dp(8) }); addView(c, LinearLayout.LayoutParams(0, dp(44), 1f)) }, -1, -2)
    zonaAviso.addView(fila().apply { setPadding(0, dp(6), 0, dp(4)); addView(boton(a.botonSi, true) { responder(a, true, u.text.toString(), c.text.toString()) }); if (a.botonNunca.isNotEmpty()) addView(boton(a.botonNunca) { responder(a, false, nunca = true) }.apply { if (deIA) setTextColor(0xFFF1EAD2.toInt()) }); if (a.botonNo.isNotEmpty()) addView(boton(a.botonNo) { responder(a, false) }) })
  }
  fun decir(t: String) = Toast.makeText(this, t, Toast.LENGTH_LONG).show()
  fun claveEscrita(p: Pestana, origen0: String, usuario: String, clave: String) {
    val origen = Datos.origenValido(origen0) ?: return
    if (p.privada || !Datos.aj("guardarClaves") || clave.isEmpty() || origen in Datos.json.getJSONArray("noGuardar").textos()) return
    val ya = Datos.clavesDe(origen).find { it.getString("usuario") == usuario }; if (ya?.getString("clave") == clave) return
    ponerAviso(p, Aviso("${if (ya != null) "¿Actualizar" else "¿Guardar"} la contraseña${if (usuario.isEmpty()) "" else " de $usuario"} para ${Bloqueador.host(origen)}?", if (ya != null) "Actualizar" else "Guardar", "Ahora no", if (ya != null) "" else "Nunca aquí",
      si = { _, _ -> Datos.ponerClave(origen, usuario, clave); avisarPaginas("claves") }, nunca = { Datos.json.getJSONArray("noGuardar").put(origen); Datos.guardar() }))
  }
  private fun rellenarClave(v: View) {
    val p = activa ?: return; val l = Datos.clavesDe(p.url); if (l.size == 1) return p.rellenar(l[0])
    PopupMenu(this, v).apply { l.forEach { c -> menu.add(c.getString("usuario").ifEmpty { "(sin usuario)" }).setOnMenuItemClickListener { p.rellenar(c); true } }; show() }
  }
  private fun quienRastrea() {
    val p = activa ?: return; val l = synchronized(p.empresas) { p.empresas.toList() }.sortedByDescending { it.second }
    val si = p.permitida
    AlertDialog.Builder(this).setTitle(if (si) "El bloqueo está apagado en este sitio" else "Intentaron rastrearte aquí").setNeutralButton(if (si) "Volver a bloquear" else "Permitir en este sitio") { _, _ -> permitirSitio(p, !si) }.setItems(l.take(30).map { "${it.first} (${it.second})" }.toTypedArray(), null).setPositiveButton("Abrir Antideteck") { _, _ -> abrirInterna("antideteck") }.setNegativeButton("Cerrar", null).show()
  }
  fun permitirSitio(p: Pestana, si: Boolean) {
    if (p.interna != null || !p.url.startsWith("http")) return; val h = Bloqueador.host(p.url)
    if (!si) return bloquearSitio(Bloqueador.dominio(h))
    Bloqueador.permitir(h, p.privada); if (p.viva) p.recargar(); pintarPronto()
  }
  fun bloquearSitio(d: String) { Bloqueador.bloquear(d); pestanas.filter { it.viva && it.interna == null && Bloqueador.dominio(Bloqueador.host(it.url)) == d }.forEach { it.recargar() }; pintarPronto() }
  fun avisarPaginas(q: String) = pestanas.forEach { if (it.viva) it.avisarPagina(q) }

  // ---------- Licencia ----------
  /** La bandera con las letras: Android ya trae las banderas dibujadas en su letra. */
  fun bandera(c: String) = if (Regex("[A-Za-z]{2}").matches(c)) "${c.uppercase()} " + c.uppercase().map { String(Character.toChars(0x1F1E6 + (it - 'A'))) }.joinToString("") else ""
  private fun cambioLicencia() {
    avisarPaginas("licencia")
    if (Licencia.valida) pestanas.find { it.interna == "licencia" }?.abrirInterna("inicio") else { if (Vpn.activa) Vpn.desconectar(); abrirInterna("licencia") }
    pintarPronto()
  }
  fun avisarVencimiento() {
    val d = Licencia.estado().let { if (it.valida) it.dias else null } ?: return; if (d > 3 || avisoGlobal != null) return
    avisar(Aviso(if (d <= 1) "Tu licencia vence en menos de 24 horas." else "Tu licencia vence en $d días.", "Renovar", "Después", si = { _, _ -> abrirInterna("licencia") }))
  }
  /** Se abre fuera de Fénix, que sin licencia no puede navegar. */
  fun abrirFuera(u: String) = try { startActivity(Intent.createChooser(Intent(Intent.ACTION_VIEW, Uri.parse(u)), null).putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, arrayOf(ComponentName(this, Navegador::class.java)))) } catch (e: Exception) { decir("No hay ninguna aplicación para abrirlo.") }
  fun copiarCodigo(t: String) = copiar(t)

  // ---------- VPN y protección ----------
  private var protegida = false
  private fun cambioVpn(e: Vpn.Estado) {
    val nuevaRed = e.fase == "conectada" // las webs abiertas se recargan por la red nueva
    if (protegida != Vpn.activa || nuevaRed || e.fase == "apagada") { protegida = Vpn.activa; reproteger(nuevaRed) }
    pintarPronto(); avisarPaginas("vpn")
  }
  /** Renueva los scripts de todas las pestañas y, si se pide, recarga las webs abiertas. */
  fun reproteger(recargar: Boolean) = pestanas.forEach { if (it.viva) { it.proteger(); if (recargar && it.interna == null && it.url.startsWith("http")) it.recargar() } }
  fun borrarWeb() {
    Privado.limpiar(CookieManager.getInstance(), WebStorage.getInstance()); pestanas.firstOrNull { it.viva && !it.privada }?.web?.clearCache(true)
    pestanas.find { it.privada && it.viva }?.let { p -> Privado.limpiar(p.cookies, androidx.webkit.ProfileStore.getInstance().getOrCreateProfile(Privado.nombre).webStorage); p.web.clearCache(true) }
  }

  // ---------- Menús ----------
  private fun menu(v: View) {
    val p = activa ?: return; val web = p.visible.startsWith("http")
    PopupMenu(this, v, Gravity.END).apply {
      fun i(t: String, si: Boolean = true, f: () -> Unit) { if (si) menu.add(t).setOnMenuItemClickListener { f(); true } }
      i("Instalar la versión ${Actualizador.version}", Actualizador.fase == "lista") { Actualizador.instalar() }
      i("Nueva pestaña") { nueva(false) }; i("Nueva pestaña privada") { nueva(true) }; i("Reabrir pestaña cerrada", cerradas.isNotEmpty()) { nuevaPestana(cerradas.removeAt(cerradas.size - 1), false) }
      i("Favoritos") { abrirInterna("favoritos") }; i("Historial") { abrirInterna("historial") }; i("Descargas") { abrirInterna("descargas") }; i("Contraseñas") { abrirInterna("claves") }
      i("Buscar en la página", web) { zonaBuscar.visibility = View.VISIBLE; qBuscar.requestFocus(); getSystemService(InputMethodManager::class.java).showSoftInput(qBuscar, 0) }
      i("Traducir al español", web) { nuevaPestana("https://translate.google.com/translate?sl=auto&tl=es&u=" + Uri.encode(p.visible), p.privada, p) }
      i("Compartir", web) { compartir(p.visible) }; i("Imprimir o guardar PDF", web) { getSystemService(PrintManager::class.java).print(p.titulo.ifEmpty { "Página" }, p.web.createPrintDocumentAdapter("pagina"), PrintAttributes.Builder().build()) }
      i(if (p.escritorio) "Versión para móvil" else "Versión de escritorio", web) { p.cambiarEscritorio() }
      i("Licencia") { abrirInterna("licencia") }; i("Ajustes") { abrirInterna("ajustes") }; show()
    }
  }
  private fun compartir(u: String) = startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, u), null))
  fun marcar() {
    val p = activa ?: return; val u = p.visible; if (!u.startsWith("http")) return; val f = Datos.json.getJSONArray("favoritos")
    if (f.objetos().any { it.optString("url") == u }) return quitarFavorito(u)
    f.put(JSONObject().put("url", u).put("titulo", p.titulo.ifEmpty { u })); Datos.guardar(); pintarPronto(); avisarPaginas("favoritos")
  }
  fun quitarFavorito(u: String) { Datos.json.put("favoritos", JSONArray(Datos.json.getJSONArray("favoritos").objetos().filter { it.optString("url") != u })); Datos.guardar(); pintarPronto() }
  fun menuContexto(p: Pestana, h: WebView.HitTestResult): Boolean {
    val t = h.type; val enlace = t == WebView.HitTestResult.SRC_ANCHOR_TYPE || t == WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE; val imagen = t == WebView.HitTestResult.IMAGE_TYPE || t == WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE
    if (!enlace && !imagen) return false
    val m = Message.obtain(principal) { }; val abrir = { href: String?, src: String? ->
      val op = ArrayList<Pair<String, () -> Unit>>()
      if (href != null && href.startsWith("http")) { op += "Abrir en pestaña nueva" to { nuevaPestana(href, p.privada, p, true) }; op += "Abrir en pestaña privada" to { nuevaPestana(href, true, p) }; op += "Copiar enlace" to { copiar(href) }; op += "Compartir enlace" to { compartir(href) } }
      if (src != null && imagen && (src.startsWith("http") || src.startsWith("data:"))) op += "Guardar imagen" to { Descargas.iniciar(src, p.web.settings.userAgentString, null, null, p.url.takeIf { !p.privada }, p.cookies, p.privada); decir("Descargando…") }
      if (op.isNotEmpty()) AlertDialog.Builder(this).setTitle((href ?: src ?: "").take(90)).setItems(op.map { it.first }.toTypedArray()) { _, i -> op[i].second() }.show()
    }
    val ms = object : Handler(Looper.getMainLooper()) { override fun handleMessage(x: Message) { abrir(x.data.getString("url"), x.data.getString("src") ?: h.extra) } }
    m.recycle(); if (enlace) p.web.requestFocusNodeHref(ms.obtainMessage()) else abrir(null, h.extra); return true
  }
  fun copiar(t: String) = getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("", t))
  fun copiarSecreto(t: String) {
    val cm = getSystemService(ClipboardManager::class.java)
    cm.setPrimaryClip(ClipData.newPlainText("", t).apply { description.extras = PersistableBundle().apply { putBoolean("android.content.extra.IS_SENSITIVE", true) } })
    principal.postDelayed({ try { if (Build.VERSION.SDK_INT >= 28) cm.clearPrimaryClip() else copiar("") } catch (e: Exception) {} }, 45000)
  }
  fun encontrado(t: String) { cuenta.text = t }
  private fun cerrarBuscar() { zonaBuscar.visibility = View.GONE; activa?.web?.clearMatches(); qBuscar.setText(""); cuenta.text = ""; ocultarTeclado() }

  // ---------- Atrás, teclado físico y pantalla completa ----------
  @Deprecated("Deprecated in Java") override fun onBackPressed() {
    val p = activa
    when { vistaCompleta != null -> salirCompleta(); escribiendo -> soltarBarra(); zonaBuscar.visibility == View.VISIBLE -> cerrarBuscar()
      p?.puedeAtras == true -> p.atras(); pestanas.size > 1 && p != null -> cerrar(p); else -> moveTaskToBack(true) }
  }
  override fun dispatchKeyShortcutEvent(e: KeyEvent): Boolean {
    if (e.isCtrlPressed) when (e.keyCode) { KeyEvent.KEYCODE_T -> { nueva(); return true }; KeyEvent.KEYCODE_N -> if (e.isShiftPressed) { nueva(true); return true }; KeyEvent.KEYCODE_W -> { activa?.let { cerrar(it) }; return true }; KeyEvent.KEYCODE_L -> { url.requestFocus(); return true }; KeyEvent.KEYCODE_R -> { activa?.recargar(); return true }; KeyEvent.KEYCODE_D -> { marcar(); return true } }
    return super.dispatchKeyShortcutEvent(e)
  }
  private var vistaCompleta: View? = null; private var finCompleta: WebChromeClient.CustomViewCallback? = null
  fun pantallaCompleta(v: View, c: WebChromeClient.CustomViewCallback) {
    if (vistaCompleta != null) return c.onCustomViewHidden(); vistaCompleta = v; finCompleta = c; raiz.addView(v, FrameLayout.LayoutParams(-1, -1)); v.setBackgroundColor(Color.BLACK)
    if (Build.VERSION.SDK_INT >= 30) window.insetsController?.apply { hide(WindowInsets.Type.systemBars()); systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE } else @Suppress("DEPRECATION") { window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
  }
  fun salirCompleta() {
    val v = vistaCompleta ?: return; vistaCompleta = null; raiz.removeView(v); finCompleta?.onCustomViewHidden(); finCompleta = null
    if (Build.VERSION.SDK_INT >= 30) window.insetsController?.show(WindowInsets.Type.systemBars()) else @Suppress("DEPRECATION") { window.decorView.systemUiVisibility = 0 }
    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
  }

  // ---------- Archivos, permisos y otras apps ----------
  var alFallarArchivo: (String) -> Unit = {}; private var alElegir: ((String?, String) -> Unit)? = null; private var alSubir: ValueCallback<Array<Uri>>? = null; private var alConfirmar: ((Boolean) -> Unit)? = null; private var permisoWeb: PermissionRequest? = null
  fun elegirArchivo(tipo: String, f: (String?, String) -> Unit) { alElegir = f; startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(tipo), 1) }
  fun elegirParaWeb(c: ValueCallback<Array<Uri>>, p: WebChromeClient.FileChooserParams) {
    alSubir?.onReceiveValue(null); alSubir = c
    try { startActivityForResult(p.createIntent().apply { if (p.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true) }, 2) } catch (e: ActivityNotFoundException) { alSubir = null; c.onReceiveValue(null) }
  }
  /** Pide el bloqueo del teléfono antes de mostrar una contraseña. */
  fun confirmarDueno(f: (Boolean) -> Unit) {
    @Suppress("DEPRECATION") val i = getSystemService(KeyguardManager::class.java).createConfirmDeviceCredentialIntent("Navegador Fénix", "Confirma que eres tú para ver la contraseña") ?: return f(true)
    alConfirmar = f; startActivityForResult(i, 3)
  }
  @Deprecated("Deprecated in Java") override fun onActivityResult(q: Int, r: Int, d: Intent?) {
    if (q == 3) { alConfirmar?.invoke(r == RESULT_OK); alConfirmar = null }
    if (q == 2) { val m = d?.clipData; alSubir?.onReceiveValue(if (r == RESULT_OK && m != null) Array(m.itemCount) { m.getItemAt(it).uri } else WebChromeClient.FileChooserParams.parseResult(r, d)); alSubir = null }
    if (q == 1) {
      val f = alElegir ?: return; alElegir = null; val u = d?.data
      if (r != RESULT_OK || u == null) return f(null, "")
      try {
        val n = contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null } ?: "archivo"
        val b = contentResolver.openInputStream(u)!!.use { it.readNBytesCompat(30_000_000) }; f(String(b), n)
      } catch (e: Exception) { alFallarArchivo(e.message ?: "No se pudo leer el archivo.") }
    }
  }
  private fun java.io.InputStream.readNBytesCompat(max: Int): ByteArray { val o = java.io.ByteArrayOutputStream(); val b = ByteArray(65536); while (true) { val k = read(b); if (k < 0) break; o.write(b, 0, k); if (o.size() > max) throw Exception("El archivo es demasiado grande.") }; return o.toByteArray() }
  fun pedirPermiso(r: PermissionRequest) {
    val q = r.resources.filter { it == PermissionRequest.RESOURCE_VIDEO_CAPTURE || it == PermissionRequest.RESOURCE_AUDIO_CAPTURE || it == PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID }; val sitio = r.origin.host ?: ""
    if (q.isEmpty()) return r.deny()
    val cosa = if (PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID in q) "reproducir contenido protegido, que puede identificar tu teléfono" else "usar tu cámara o micrófono"
    AlertDialog.Builder(this).setMessage("$sitio quiere $cosa").setNegativeButton("No permitir") { _, _ -> r.deny() }.setOnCancelListener { r.deny() }.setPositiveButton("Permitir") { _, _ ->
      val f = listOfNotNull(Manifest.permission.CAMERA.takeIf { PermissionRequest.RESOURCE_VIDEO_CAPTURE in q }, Manifest.permission.RECORD_AUDIO.takeIf { PermissionRequest.RESOURCE_AUDIO_CAPTURE in q }).filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
      if (f.isEmpty()) r.grant(q.toTypedArray()) else { permisoWeb = r; requestPermissions(f.toTypedArray(), 4) }
    }.show()
  }
  override fun onRequestPermissionsResult(q: Int, p: Array<out String>, g: IntArray) { val r = permisoWeb ?: return; permisoWeb = null; if (g.isNotEmpty() && g.all { it == PackageManager.PERMISSION_GRANTED }) r.grant(r.resources.filter { it != PermissionRequest.RESOURCE_MIDI_SYSEX }.toTypedArray()) else r.deny() }
  fun abrirApp(p: Pestana, u: String) {
    val i = try { (if (u.startsWith("intent:")) Intent.parseUri(u, Intent.URI_INTENT_SCHEME) else Intent(Intent.ACTION_VIEW, Uri.parse(u))).apply { addCategory(Intent.CATEGORY_BROWSABLE); component = null; selector = null } } catch (e: Exception) { return }
    val alterna = i.getStringExtra("browser_fallback_url")?.takeIf { it.startsWith("http") && paginaInterna(it) == null }
    AlertDialog.Builder(this).setMessage("${Bloqueador.host(p.url).ifEmpty { "Esta página" }} quiere abrir otra aplicación. Ahí no actúan la VPN ni el Antideteck.").setNegativeButton("No abrir", null).setPositiveButton("Abrir") { _, _ -> try { startActivity(i) } catch (e: Exception) { if (alterna != null) p.ir(alterna) else decir("No hay ninguna aplicación para abrirlo.") } }.show()
  }
  fun abrirDescarga(d: Descargas.D) {
    val u = d.uri ?: return decir("El archivo está en Android/data/com.navegadorfenix/files/Download.")
    try { startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(u, d.mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)) } catch (e: Exception) { decir("No hay ninguna aplicación para abrir este archivo. Está en Descargas.") }
  }

  companion object {
    @SuppressLint("StaticFieldLeak") var actual: Navegador? = null
    val BUSCADORES = linkedMapOf("duckduckgo" to ("DuckDuckGo" to "https://duckduckgo.com/?q="), "google" to ("Google" to "https://www.google.com/search?q="), "brave" to ("Brave Search" to "https://search.brave.com/search?q="), "bing" to ("Bing" to "https://www.bing.com/search?q="))
  }
}
