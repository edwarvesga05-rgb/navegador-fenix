plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }

// Las páginas internas, las listas y el Antideteck son los mismos archivos de la versión de Windows.
abstract class Compartidos : DefaultTask() {
  @get:InputDirectory abstract val origen: DirectoryProperty
  @get:OutputDirectory abstract val destino: DirectoryProperty
  @TaskAction fun copiar() {
    val o = origen.get().asFile; val d = destino.get().asFile
    d.deleteRecursively(); d.mkdirs()
    File(o, "paginas").copyRecursively(File(d, "paginas")); File(o, "datos").copyRecursively(File(d, "datos"))
    File(o, "ia.js").copyTo(File(d, "ia.js")); File(o, "bloqueador.js").copyTo(File(d, "bloqueador.js")) // de aquí salen reglas compartidas // de aquí salen las expresiones de lo que la IA nunca toca
    val js = File(o, "preload-pagina.js").readText()
    val a = js.indexOf("function huella("); val b = js.indexOf("// Contraseñas: avisa"); val c = js.indexOf("if (location.protocol === 'fenix:'")
    check(a in 1 until b && b < c) { "preload-pagina.js cambió de forma" }
    File(d, "huella.js").writeText(js.substring(a, b)); File(d, "claves.js").writeText(js.substring(b, c))
  }
}
val compartidos = tasks.register<Compartidos>("compartidos") {
  origen.set(rootProject.layout.projectDirectory.dir("../src")); destino.set(layout.buildDirectory.dir("compartidos"))
}

android {
  namespace = "com.navegadorfenix"
  compileSdk = 36
  defaultConfig {
    applicationId = "com.navegadorfenix"; minSdk = 26; targetSdk = 36
    versionCode = 15; versionName = "0.5.12"
    testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
  }
  signingConfigs {
    val almacen = System.getenv("FENIX_ALMACEN")
    if (almacen != null) create("publicar") {
      storeFile = file(almacen); storePassword = System.getenv("FENIX_CLAVE"); keyAlias = "fenix"; keyPassword = System.getenv("FENIX_CLAVE")
    }
  }
  buildTypes { release { isMinifyEnabled = false; signingConfig = signingConfigs.findByName("publicar") } }
  compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
  kotlinOptions { jvmTarget = "17" }
  buildFeatures { buildConfig = true }
  packaging { jniLibs { useLegacyPackaging = true } } // el cliente VPN es un programa: hay que extraerlo
  lint { abortOnError = false; checkReleaseBuilds = false }
}
androidComponents { onVariants { it.sources.assets?.addGeneratedSourceDirectory(compartidos, Compartidos::destino) } }
dependencies {
  implementation("androidx.webkit:webkit:1.14.0")
  androidTestImplementation("androidx.test:runner:1.6.2"); androidTestImplementation("androidx.test.ext:junit:1.2.1")
}
