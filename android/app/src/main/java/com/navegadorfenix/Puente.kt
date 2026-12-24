package com.navegadorfenix

import org.json.JSONArray
import org.json.JSONObject

/** Responde a las páginas internas. Las acciones se llaman igual que en la versión de Windows. */
class Puente(private val nav: Navegador) {
  fun atender(p: Pestana, m: JSONObject, responder: (JSONObject) -> Unit) {
    val ok = { r: Any? -> enPrincipal { responder(JSONObject().put("ok", r ?: JSONObject.NULL)) } }
    val fallar = { e: String -> enPrincipal { responder(JSONObject().put("error", e)) } }
    try { accion(p, m.getString("accion"), m.opt("datos"), ok, fallar) } catch (e: Exception) { responder(JSONObject().put("error", e.message ?: "Error")) }
  }
  private fun accion(p: Pestana, a: String, d: Any?, ok: (Any?) -> Unit, fallar: (String) -> Unit) {
    val o = d as? JSONObject ?: JSONObject(); val j = Datos.json; val id = (d as? Number)?.toInt() ?: o.optInt("id")
    when (a) {
      "datos" -> ok(datos())
      "historial" -> { val t = (d as? String).orEmpty().lowercase(); ok(JSONArray(j.getJSONArray("historial").objetos().asSequence().filter { t.isEmpty() || (it.optString("url") + it.optString("titulo")).lowercase().contains(t) }.take(300).toList())) }
      "borrarHistorial" -> { synchronized(Datos) { if (o.has("url")) j.put("historial", JSONArray(j.getJSONArray("historial").objetos().filter { !(it.getString("url") == o.getString("url") && it.getLong("fecha") == o.getLong("fecha")) })) else { j.put("historial", JSONArray()); j.put("observados", JSONObject()); j.put("iaBloqueados", JSONObject()); j.put("iaVistos", JSONObject()) } }; Datos.guardar(); ok(null) }
      "borrarFavorito" -> { nav.quitarFavorito(d as String); ok(null) }
      "ajuste" -> { ajuste(o.getString("clave"), o.get("valor")); ok(null) }
      "buscar" -> { nav.ir(d as String); ok(null) }
      "descargas" -> ok(Descargas.json())
      "descarga" -> { val x = Descargas.lista.find { it.id == id }; when (o.optString("que")) { "cancelar" -> x?.cancelar = true; "carpeta" -> x?.let { nav.abrirDescarga(it) }; "quitar" -> { Descargas.lista.remove(x); nav.avisarPaginas("descargas") } }; ok(null) }
      "vpnArchivo" -> {
        nav.alFallarArchivo = { e -> enPrincipal { nav.decir(e); ok(null) } }
        nav.elegirArchivo("*/*") { t, n -> if (t != null) Datos.guardarServidor(Vpn.validar(JSONObject().put("tipo", "wireguard").put("texto", t).put("nombre", n.removeSuffix(".conf")))); ok(t != null) }
      }
      "vpnGuardar" -> ok(Datos.guardarServidor(Vpn.validar(o), o.optInt("id")))
      "vpnPais" -> { Datos.elegido()?.takeIf { it.optString("tipo") == "pais" }?.let { c -> Datos.guardarServidor(Vpn.validar(c.put("pais", d as String)), c.getInt("id")) }; ok(null) }
      "vpnOlvidar" -> { val v = Datos.vpn(); if (v.optInt("elegido") == id && Vpn.activa) Vpn.desconectar(); val l = v.getJSONArray("lista").objetos().filter { it.getInt("id") != id }; v.put("lista", JSONArray(l)); if (v.optInt("elegido") == id) v.put("elegido", l.firstOrNull()?.getInt("id") ?: 0); Datos.ponerVpn(v); ok(null) }
      "licencia" -> ok(Licencia.estado().json())
      "licenciaActivar" -> Licencia.activar(d as? String ?: "") { e -> enPrincipal { if (e == null) ok(Licencia.estado().json()) else fallar(e) } }
      "licenciaQuitar" -> Licencia.quitar { e -> enPrincipal { if (e == null) ok(null) else fallar(e) } }
      "licenciaComprobar" -> Licencia.comprobar { ok(null) }
      "licenciaCopiar" -> { nav.copiarCodigo(Licencia.estado().equipo); ok(null) }
      "licenciaPedir" -> { val c = Licencia.conf; if (d == "tarjeta" && c.optString("comprar").startsWith("https:")) nav.abrirFuera(c.getString("comprar")) else if (d == "whatsapp") c.optString("whatsapp").filter { it.isDigit() }.takeIf { it.isNotEmpty() }?.let { nav.abrirFuera("https://wa.me/$it?text=" + android.net.Uri.encode("Hola, quiero activar Navegador Fénix. Mi código de equipo es " + Licencia.estado().equipo)) }; ok(null) }
      "vpnConectar" -> { if (!Licencia.valida) throw Exception("Activa tu licencia para usar la VPN."); if (id > 0) Datos.ponerVpn(Datos.vpn().put("elegido", id)); Vpn.conectar(Datos.elegido() ?: throw Exception("Primero agrega un servidor.")); ok(null) }
      "vpnDesconectar" -> { Vpn.desconectar(); ok(null) }
      "proxyEquipo" -> ok(Licencia.proxyEquipo())
      "proxyEquipoCopiar" -> { nav.copiarCodigo(Licencia.proxyEquipo()); ok(null) }
      "proxyActivar" -> {
        val c = Vpn.validar(Licencia.leerProxy(d as? String ?: ""))
        val lista = Datos.vpn().getJSONArray("lista").objetos()
        val prev = lista.firstOrNull { it.optString("host") == c.optString("host") && it.optString("tipo") == c.optString("tipo") && (if (c.optString("tipo") == "pais") it.optString("pais") == c.optString("pais") else it.optString("usuario") == c.optString("usuario")) }
        val n = Datos.guardarServidor(c, prev?.optInt("id") ?: 0)
        Datos.ponerVpn(Datos.vpn().put("elegido", n))
        if (Licencia.valida) Vpn.conectar(Datos.elegido()!!)
        ok(JSONObject().put("nombre", c.optString("nombre").ifEmpty { "Proxy" }).put("conecta", Licencia.valida))
      }
      "olvidarRastreador" -> { synchronized(Datos) { j.getJSONObject("aprendidos").remove(d as String); j.getJSONArray("noAprender").put(d) }; Datos.guardar(); ok(null) }
      "permitirSitio" -> { nav.ultimaWeb?.let { nav.permitirSitio(it, d == true) }; ok(null) }
      "bloquearSitio" -> { nav.bloquearSitio(d as String); ok(null) }
      "iaCopiar" -> { nav.copiar("IA de Fénix ${BuildConfig.VERSION_NAME} (Android), servidores bloqueados:\n" + Bloqueador.bloqueadosIA().joinToString("\n") { "${it.first} ${it.second}" }); ok(null) }
      "iaBorrar" -> { Bloqueador.borrarIA(); nav.avisadosIA.clear(); ok(null) }
      "iaPermitir" -> { Bloqueador.permitirIA(d as String); ok(null) }
      "iaQuitar" -> { Bloqueador.vigilarIA(d as String); ok(null) }
      "borrarDatos" -> { synchronized(Datos) { j.put("historial", JSONArray()); j.put("observados", JSONObject()); j.put("iaBloqueados", JSONObject()); j.put("iaVistos", JSONObject()) }; Datos.guardar(); nav.borrarWeb(); ok(null) }
      "nuevaIdentidad" -> { Datos.secreto = Datos.nuevoSecreto(); nav.borrarWeb(); nav.reproteger(true); ok(null) }
      "buscarActualizacion" -> { Actualizador.buscar(true); ok(null) }
      "instalarActualizacion" -> { Actualizador.instalar(); ok(null) }
      "claves" -> ok(JSONObject().put("lista", JSONArray(Datos.claves().map { JSONObject().put("id", it.getInt("id")).put("origen", it.getString("origen")).put("usuario", it.getString("usuario")) })).put("nunca", j.getJSONArray("noGuardar")))
      "claveVer" -> nav.confirmarDueno { si -> ok(if (si) Datos.claves().find { it.getInt("id") == id }?.getString("clave") else "(bloqueada)") }
      "claveCopiar" -> nav.confirmarDueno { si -> if (si) Datos.claves().find { it.getInt("id") == id }?.let { nav.copiarSecreto(it.getString("clave")) }; ok(null) }
      "claveQuitar" -> { Datos.ponerClaves(Datos.claves().filter { it.getInt("id") != id }); ok(null) }
      "importarClaves" -> importar(ok) { Datos.importarClaves(it) }
      "importarFavoritos" -> importar(ok) { Datos.importarFavoritos(it).also { nav.pintarPronto() } }
      else -> throw Exception("No permitido")
    }
  }
  private fun importar(ok: (Any?) -> Unit, f: (String) -> Int) {
    nav.alFallarArchivo = { e -> enPrincipal { nav.decir(e); ok(null) } }
    nav.elegirArchivo("*/*") { t, _ -> ok(t?.let(f)) }
  }
  private fun ajuste(k: String, v: Any) {
    if (if (k == "buscador") v !in Navegador.BUSCADORES else k !in INTERRUPTORES || v !is Boolean) return
    Datos.ajustes.put(k, v); Datos.guardar()
    if (k == "killSwitch" && v == false && Vpn.estado.fase == "error") Vpn.desconectar()
    if (k == "antidetect" || k == "hora") nav.reproteger(false)
    if (k == "cookiesTerceros") nav.pestanas.filter { it.viva }.forEach { it.cookiesDeTerceros() }
    nav.pintarPronto()
  }
  private fun datos(): JSONObject {
    val v = Datos.vpn(); val u = nav.ultimaWeb
    return JSONObject().put("ajustes", Datos.ajustes).put("buscadores", JSONArray(Navegador.BUSCADORES.map { (k, x) -> JSONObject().put("id", k).put("nombre", x.first) }))
      .put("favoritos", Datos.json.getJSONArray("favoritos")).put("vpn", Vpn.estado.json()).put("bloqueados", nav.bloqueadosSesion).put("elegido", v.optInt("elegido"))
      .put("servidores", JSONArray(v.getJSONArray("lista").objetos().map { s -> JSONObject(s.toString()).put("tieneClave", s.optString("clave").isNotEmpty()).apply { remove("clave"); remove("texto") } }))
      .put("aprendidos", JSONArray(Datos.json.getJSONObject("aprendidos").keys().asSequence().toList())).put("dominios", Bloqueador.total)
      .put("pagina", if (u == null) JSONObject.NULL else JSONObject().put("sitio", Bloqueador.host(u.url)).put("permitido", u.permitida).put("ia", JSONArray(synchronized(u.ia) { u.ia.toList() })).put("empresas", JSONArray(synchronized(u.empresas) { u.empresas.toList() }.sortedByDescending { it.second }.map { JSONArray(listOf(it.first, it.second)) })))
      .put("iaPermitidos", JSONArray(Datos.json.getJSONArray("iaPermitidos").textos())).put("permitidos", JSONArray(Datos.json.getJSONArray("sitiosPermitidos").textos())).put("ia", JSONArray(Bloqueador.bloqueadosIA().map { JSONArray(listOf(it.first, it.second)) }))
      .put("cifrable", true).put("actualizacion", Actualizador.json()).put("version", BuildConfig.VERSION_NAME).put("chromium", nav.chromium).put("electron", "")
  }
  companion object { val INTERRUPTORES = setOf("bloqueador", "antidetect", "killSwitch", "vpnAlIniciar", "hora", "aprender", "limpiar", "cookiesTerceros", "guardarClaves", "restaurar", "animar", "ia", "iaPrivada") }
}
