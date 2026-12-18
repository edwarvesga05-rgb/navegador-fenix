// Página de inicio animada: el logo arde, los ojos brillan, suben brasas y se mueve el humo.
// Se detiene si la pestaña no se ve y respeta «reducir movimiento» del sistema. Sin GPU, queda el logo fijo.
const fuego = (() => {
  const RUIDO = `precision highp float;uniform float t;uniform vec2 r;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float m(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}`;
  // El lienzo mide 1.3 veces el logo para que las llamas puedan salirse del borde.
  const LOGO = RUIDO + `uniform sampler2D a,b;
float masc(vec2 u){return u.x<0.||u.y<0.||u.x>1.||u.y>1.?0.:texture2D(b,u).r;}
void main(){
  vec2 u=(gl_FragCoord.xy/r-.5)*1.3+.5;u.y=1.-u.y;
  float q=masc(u);
  vec2 d=vec2(m(u*7.+vec2(0.,t*1.5))-.47,m(u*7.+vec2(31.,t*1.9))-.47);
  vec2 v=u+d*vec2(.05,.07)*q;
  vec4 c=v.x<0.||v.y<0.||v.x>1.||v.y>1.?vec4(0.):texture2D(a,v);
  float luz=m(u*5.+vec2(3.,t*2.2));
  c.rgb*=1.+q*(luz-.42)*1.5;
  // Lenguas de fuego que suben desde las llamas del dibujo.
  float l=0.;
  for(int i=1;i<9;i++){float k=float(i)/8.;vec2 w=vec2((m(vec2(u.x*9.,u.y*5.+t*1.7)+k)-.47)*.13*k,k*.15);l+=masc(u+w)*(1.-k);}
  l=l/3.5*smoothstep(.34,.74,m(vec2(u.x*11.,u.y*6.+t*2.6)));
  l*=1.-q*.65;
  vec3 f=mix(vec3(.85,.16,.02),vec3(1.,.72,.2),clamp(l*1.5,0.,1.))*l*1.15;
  // Ojo encendido.
  float o=distance(u*vec2(1.,1.15),vec2(.516,.49*1.15)),p=.65+.35*sin(t*2.1)+.2*(n(vec2(t*6.,1.))-.5);
  f+=vec3(1.,.42,.06)*exp(-o*o*1500.)*p*.9+vec3(1.,.3,.02)*exp(-o*o*190.)*p*.22;
  float al=clamp(c.a+max(f.r,f.g)*.9,0.,1.);
  gl_FragColor=vec4(c.rgb*c.a+f,al);
}`;
  const HUMO = RUIDO + `uniform vec2 c;
void main(){
  vec2 u=gl_FragCoord.xy/r;float p=r.x/r.y;vec2 x=vec2(u.x*p,u.y);
  float s=m(x*1.7+vec2(t*.02,-t*.05)+m(x*2.6+vec2(-t*.03,t*.02))*1.5);
  vec3 k=mix(vec3(.047,.094,.063),vec3(.145,.29,.175),smoothstep(.3,.78,s)*.95);
  float d=distance(x,vec2(c.x*p,c.y));
  k+=vec3(.36,.13,.02)*exp(-d*d*9.)*(.5+.16*m(vec2(t*.8,2.)));
  k+=vec3(.36,.12,.02)*pow(1.-u.y,5.)*(.35+.5*m(vec2(x.x*2.4,t*.35)));
  k*=1.-.55*pow(distance(u,vec2(.5))*1.2,2.4);
  gl_FragColor=vec4(k+(h(gl_FragCoord.xy+fract(t))-.5)*.012,1.);
}`;
  const crearGL = (lienzo, codigo, alfa) => {
    const g = lienzo.getContext('webgl', { alpha: alfa, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
    if (!g) return null;
    const p = g.createProgram();
    for (const [tipo, s] of [[g.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'], [g.FRAGMENT_SHADER, codigo]]) { const x = g.createShader(tipo); g.shaderSource(x, s); g.compileShader(x); g.attachShader(p, x); }
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) return null;
    g.useProgram(p); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const i = g.getAttribLocation(p, 'p'); g.enableVertexAttribArray(i); g.vertexAttribPointer(i, 2, g.FLOAT, false, 0, 0);
    const u = {}; return { g, u: (n) => u[n] ??= g.getUniformLocation(p, n) };
  };
  const textura = ({ g, u }, n, i, img) => {
    g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, img);
    for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v);
    g.uniform1i(u(n), i);
  };
  const cargar = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
  const azar = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

  const halo = document.createElement('canvas'); halo.width = halo.height = 64;
  { const p = halo.getContext('2d'), g = p.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,150,50,.7)'); g.addColorStop(.35, 'rgba(255,100,20,.2)'); g.addColorStop(1, 'rgba(255,80,0,0)'); p.fillStyle = g; p.fillRect(0, 0, 64, 64); }
  let humo, brasas, logo, H, L, pincel, imagen, vivo = false;
  const medir = () => {
    const e = Math.min(devicePixelRatio || 1, 2), a = innerWidth, b = innerHeight;
    humo.width = Math.ceil(a / 4); humo.height = Math.ceil(b / 4); brasas.width = Math.round(a * Math.min(e, 1.5)); brasas.height = Math.round(b * Math.min(e, 1.5));
    const s = Math.round(imagen.clientWidth * 1.3); logo.width = logo.height = Math.max(1, Math.round(s * e));
  };
  const pintarGL = ({ g, u }, t, w, h) => { g.viewport(0, 0, w, h); g.uniform1f(u('t'), t); g.uniform2f(u('r'), w, h); g.drawArrays(g.TRIANGLES, 0, 3); };
  function cuadro(t) {
    const q = imagen.getBoundingClientRect();
    H.g.uniform2f(H.u('c'), (q.left + q.width / 2) / innerWidth, 1 - (q.top + q.height / 2) / innerHeight);
    pintarGL(H, t, humo.width, humo.height); pintarGL(L, t, logo.width, logo.height);
    const w = brasas.width, h = brasas.height, z = w / innerWidth, total = Math.min(110, Math.round(innerWidth / 18));
    pincel.clearRect(0, 0, w, h); pincel.globalCompositeOperation = 'lighter';
    for (let i = 0; i < total; i++) {
      // Cada brasa depende solo del tiempo: nace abajo o en el logo, sube con vaivén y se apaga.
      const dura = 5 + azar(i, 1) * 8, f = t / dura + azar(i, 2), v = Math.floor(f), k = f - v, j = i + v * 53, deLogo = i % 3 === 0;
      const x0 = deLogo ? q.left + q.width * azar(j, 3) : innerWidth * azar(j, 3), y0 = deLogo ? q.top + q.height * (.3 + .5 * azar(j, 4)) : innerHeight * 1.02;
      const x = x0 + Math.sin(k * 6 + azar(j, 5) * 6.3) * (14 + 34 * azar(j, 6)) * k + (azar(j, 7) - .5) * 160 * k, y = y0 - k * innerHeight * (deLogo ? .45 : .5 + .5 * azar(j, 8));
      const luz = Math.min(1, k * 8) * (1 - k) * (.65 + .35 * Math.sin(t * 9 + i * 2)), tam = (.7 + 1.5 * azar(j, 9)) * z;
      const R = tam * 7; pincel.globalAlpha = luz * .55; pincel.drawImage(halo, x * z - R, y * z - R, R * 2, R * 2); pincel.globalAlpha = 1;
      pincel.fillStyle = `rgba(255,${Math.round(150 + 80 * (1 - k))},${Math.round(60 + 80 * (1 - k))},${luz})`; pincel.beginPath(); pincel.ellipse(x * z, y * z, tam * .8, tam * 1.5, Math.sin(k * 9 + i) * .6, 0, 6.3); pincel.fill();
    }
  }
  async function encender(img, marco) {
    if (imagen) { imagen = img; marco.append(logo); document.body.prepend(humo, brasas); document.body.classList.add('arde'); return; }
    imagen = img;
    [humo, brasas, logo] = ['humo', 'brasas', 'llama'].map((c) => { const l = document.createElement('canvas'); l.className = c; l.setAttribute('aria-hidden', 'true'); return l; });
    try {
      const [dibujo, mapa] = await Promise.all([cargar('/logo.webp'), cargar('/llamas.png')]);
      H = crearGL(humo, HUMO, false); L = H && crearGL(logo, LOGO, true); pincel = brasas.getContext('2d'); if (!L) return;
      textura(L, 'a', 0, dibujo); textura(L, 'b', 1, mapa);
    } catch { return; }
    const apagar = () => { vivo = false; document.body.classList.remove('arde'); };
    humo.addEventListener('webglcontextlost', apagar); logo.addEventListener('webglcontextlost', apagar);
    marco.append(logo); document.body.prepend(humo, brasas); await imagen.decode().catch(() => {}); medir(); vivo = true;
    const quieto = matchMedia('(prefers-reduced-motion: reduce)'); let ultimo = -99; const t0 = performance.now() - 20000;
    cuadro(20); document.body.classList.add('arde');
    const paso = (ms) => {
      if (!vivo || document.hidden || quieto.matches) { corriendo = false; return; }
      if (ms - ultimo > 30) { ultimo = ms; cuadro((ms - t0) / 1000); } // unos 30 cuadros por segundo
      requestAnimationFrame(paso);
    };
    let corriendo = false; const seguir = () => { if (!corriendo && vivo && !document.hidden && !quieto.matches) { corriendo = true; requestAnimationFrame(paso); } };
    document.addEventListener('visibilitychange', seguir); quieto.addEventListener('change', seguir);
    addEventListener('resize', () => { if (vivo) { medir(); cuadro((performance.now() - t0) / 1000); } }); seguir();
  }
  return { encender, cuadro };
})();
