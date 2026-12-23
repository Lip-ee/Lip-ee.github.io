// Tudo que é desenhado pela placa de vídeo: a sala em panorama, o monitor de tubo e as imagens de tela cheia.
// A sala é a soma de várias fotos do mesmo lugar, cada uma com uma lâmpada só acesa. Somar na hora
// deixa cada lâmpada piscar, queimar ou apagar sozinha, com a sombra certa.

export const PAN = { W: 3600, H: 1184, abre: 150 * Math.PI / 180, tan: 0.43 };
const VISTA = Math.tan(37 * Math.PI / 180);               // meia largura do que se vê de uma vez
export const GIRO = PAN.abre / 2 - Math.atan(VISTA) - 0.004;   // até onde a cabeça vira
export const GANHO = 2.5;                                 // as camadas são guardadas divididas por isto (ferramentas/blender/empacota.py)

const VERT = `#version 300 es
in vec2 p; out vec2 q;
void main() { q = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;

const COMUM = `#version 300 es
precision highp float; precision highp int; in vec2 q; out vec4 cor; uniform float t, brilho;
float acaso(vec2 p) {                                    // sorteio com inteiros: não repete desenho na estática
  uvec2 v = floatBitsToUint(p + .5); v ^= v >> 15u; v = v * 1664525u + 1013904223u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
  return float(v.x >> 8u) / 16777216.;
}
float chuva(vec2 uv, float t) { return acaso(floor(uv * vec2(620., 330.)) + floor(t * 30.) * vec2(17.3, 9.1)); }
`;

const FRAG_SALA = COMUM + `
uniform sampler2D mesa, teto, rua, vela, corE, corD, bichoE, bichoD, fechaE, fechaD, visorE, visorD, apagao, vento, sombras;
uniform float giro, vMesa, vTeto, vRua, vVela, vApagao, porE, porD, luzE, luzD, temE, temD, pas, horas, brisa;
uniform vec2 treme; uniform vec4 vulto, vaga;            // vulto: onde passa (metros), para que lado, qual bicho, quanto escurece. vaga: x, y e brilho do vaga-lume
const float W = 3600., H = 1184., OLHO = 1.25;
vec3 foto(sampler2D s, vec2 uv) { return max(texture(s, uv).rgb - .0008, 0.) * ${GANHO.toFixed(1)}; }     // o quase preto da compressão vira preto
float altura(vec2 p, float r) { return OLHO + (1. - p.y / 592.) * .43 * r; }
float caixa(vec2 p, vec2 a, vec2 b, float m) { vec2 e = smoothstep(a, a + m, p) * (1. - smoothstep(b - m, b, p)); return e.x * e.y; }

// Porta de enrolar: enquanto desce, a lâmina é a da porta fechada, puxada para cima na mesma parede
float lamina(vec2 p, float a, float parede, vec2 vao, float f, float x0, out vec2 onde) {
  float r = parede / max(.05, abs(sin(a))), y = r * cos(a), z = altura(p, r), base = (1. - f) * 2.02;
  onde = vec2((p.x - x0) / 1150., p.y / H);
  if (f <= 0.) return 0.;
  if (f >= 1.) return x0 < 1. ? 1. - smoothstep(940., 1140., p.x) : smoothstep(2460., 2660., p.x);
  if (y < vao.x || y > vao.y || z < base || z > 2.02) return 0.;
  onde.y = (1. - (z - base - OLHO) / r / .43) * 592. / H; return 1.;
}
float ponteiro(vec2 k, float g, float longo, float grosso) {
  vec2 d = vec2(sin(g), -cos(g)); float u = dot(k, d), v = abs(dot(k, vec2(d.y, -d.x)));
  return (1. - smoothstep(grosso, grosso + 1.2, v)) * smoothstep(-10., -8., u) * (1. - smoothstep(longo - 1., longo + 1., u));
}
float poeira(vec2 p, float lado, float semente) {
  p += vec2(sin(t * .21 + semente) * 30., -t * 5. + semente * 91.); vec2 c = floor(p / lado), f = fract(p / lado);
  float s = acaso(c + semente); if (s > .34) return 0.;
  vec2 o = .5 + .3 * vec2(sin(t * .5 + s * 90.), cos(t * .37 + s * 60.)); float d = length((f - o) * lado);
  return (1. - smoothstep(.5, 1.9, d)) * (.45 + .55 * sin(t * .9 + s * 200.));
}
void main() {
  vec2 s = (q + treme) * 2. - 1.; float x = s.x * ${VISTA.toFixed(5)}, y = -s.y * ${(VISTA * 9 / 16).toFixed(5)}, a = atan(x) + giro;
  vec2 p = vec2((a / ${PAN.abre.toFixed(5)} + .5) * W, (1. - y / (sqrt(1. + x * x) * .43)) * 592.), v = p;
  // o ventilador mexe os papéis do mural, a folhinha e as bandeirinhas
  float papel = caixa(p, vec2(1012., 256.), vec2(1255., 492.), 30.) + caixa(p, vec2(2246., 300.), vec2(2364., 640.), 18.);
  v.x += brisa * papel * sin(p.y * .05 + t * 6.3 + p.x * .031) * 1.7; v.y += brisa * papel * sin(p.x * .07 + t * 5.1) * 1.1;
  v.x += (.4 + brisa) * sin(t * 1.4 + p.x * .013) * 2.6 * smoothstep(0., 60., p.y) * (1. - smoothstep(62., 100., p.y)) * step(900., p.x) * step(p.x, 2760.);
  vec2 uv = v / vec2(W, H); vec3 A = foto(mesa, uv), T = foto(teto, uv);

  vec2 w = p - vec2(2425., 121.);                         // hélice: três fotos girando, já borradas
  if (w.x > 0. && w.y > 0. && w.x < 276. && w.y < 318. && vMesa + vTeto > 0.) {
    vec3 ma = vec3(0.), mt = vec3(0.);
    for (int k = 0; k < 3; k++) { float f = .22 + (float(k) == pas ? .34 : 0.); ma += foto(vento, vec2((w.x + float(k) * 276.) / 828., clamp(w.y, 1., 317.) / 636.)) * f; mt += foto(vento, vec2((w.x + float(k) * 276.) / 828., (clamp(w.y, 1., 317.) + 318.) / 636.)) * f; }
    float e = caixa(w, vec2(0.), vec2(276., 318.), 22.); A = mix(A, ma, e); T = mix(T, mt, e);
  }

  vec3 R = foto(rua, uv);                                 // luz da rua no vidro do guichê, e quem passa na frente dela
  float jr = 2.65 / max(.2, cos(a)), jx = 2.65 * tan(a), jz = altura(p, jr);
  if (vulto.w > 0. && jx > -1.03 && jx < .83 && jz > 1.13 && jz < 1.87) {
    vec2 m = vec2((jx - vulto.x) * vulto.y / 3.6 + .5, 1. - (jz + .35 - (vulto.z > 2.5 ? .42 : 0.)) / 3.6);     // a Celeste passa mais alto, agarrada na parede
    if (m.x > .01 && m.x < .99) R *= 1. - texture(sombras, vec2((vulto.z + m.x) / 4., m.y)).r * vulto.w;
  }
  vec3 base = A * vMesa + T * vTeto + R * vRua + foto(vela, uv) * vVela;

  vec2 k = p - vec2(1758., 150.);                         // relógio da parede, na hora certa
  if (dot(k, k) < 4000.) {
    float gh = horas * .5236, gm = horas * 6.28319, m = max(max(ponteiro(k, gh, 33., 2.6), ponteiro(k, gm, 50., 1.5)), 1. - smoothstep(4., 5.5, length(k)));
    float sb = max(ponteiro(k - vec2(3., 5.), gh, 33., 3.), ponteiro(k - vec2(3., 5.), gm, 50., 2.)); base *= 1. - max(m * .95, sb * .35);
  }

  vec3 c = base;                                          // corredores: vazio soma a lâmpada; com alguém na porta troca a foto inteira do lado
  if (luzE > 0. && p.x < 1800.) {
    float b = temE * (1. - smoothstep(940., 1140., p.x)), l = min(1., luzE * 1.06);
    vec3 vazio = c + foto(corE, vec2(p.x / 1800., uv.y)) * luzE * (1. - smoothstep(1500., 1800., p.x)); c = b > 0. ? mix(vazio, mix(c, foto(bichoE, vec2(p.x / 1150., p.y / H)), l), b) : vazio;
  }
  if (luzD > 0. && p.x > 1800.) {
    float b = temD * smoothstep(2460., 2660., p.x), l = min(1., luzD * 1.06);
    vec3 vazio = c + foto(corD, vec2((p.x - 1800.) / 1800., uv.y)) * luzD * smoothstep(1800., 2100., p.x); c = b > 0. ? mix(vazio, mix(c, foto(bichoD, vec2((p.x - 2450.) / 1150., p.y / H)), l), b) : vazio;
  }
  vec2 o; float f = lamina(p, a, 1.9, vec2(.47, 1.6), porE, 0., o); if (f > 0. && p.x < 1150.) c = mix(c, foto(fechaE, o) * (vMesa * .65 + vTeto * .35) + foto(visorE, o) * luzE, f);
  f = lamina(p, a, 2., vec2(.53, 1.67), porD, 2450., o); if (f > 0. && p.x > 2450.) c = mix(c, foto(fechaD, o) * (vMesa * .65 + vTeto * .35) + foto(visorD, o) * luzD, f);
  if (vApagao > 0. && p.x < 1150.) c += foto(apagao, vec2(p.x / 1150., p.y / H)) * vApagao * (1. - smoothstep(800., 1100., p.x));

  if (vaga.z > 0.) {                                      // o vaga-lume que entra no escuro clareia um palmo de parede
    float e = dot(p - vaga.xy, p - vaga.xy); c += vaga.z * (vec3(.72, 1., .2) * (1.8 * exp(-e / 10.) + .09 * exp(-e / 700.)) + (A + T) * vec3(.42, .8, .16) * .5 * exp(-e / 15000.));
  }

  float d = p.y - 214., cone = d > 0. ? (1. - smoothstep(.45, 1., abs(p.x - 2118.) / (46. + d * .66))) * exp(-d / 380.) * vTeto : 0.;     // o ar embaixo do prato de luz
  c += vec3(1., .8, .5) * cone * (.012 + .16 * (poeira(p, 47., 1.) + poeira(p * 1.3, 61., 4.) * .7));

  c *= brilho; c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); c += (acaso(gl_FragCoord.xy + fract(t) * 91.) - .5) / 255. * 1.6;
  cor = vec4(c, 1.);
}`;

// Contorno do vidro do monitor, medido na moldura
const TUBO = { x: 0.986, y: 0.555, hw: 0.8006, hh: 0.3955, n: 9, cy: 0.0341, curva: 0.034 };
export const DESCANSO = 0.045;                           // quanto da moldura aparece com o monitor abaixado

const FRAG_MONITOR = COMUM + `
uniform sampler2D moldura, imagem, letras; uniform float subida, chiado, pan, liga, falha, cega, viva, luz;
void main() {
  vec2 m = vec2(q.x, q.y - (1. - subida) * ${(1 - DESCANSO).toFixed(4)}); if (m.y < 0.) discard;
  vec3 c = texture(moldura, m).rgb; c *= mix(1.25, 1., smoothstep(0., .004, m.y));
  vec2 s = vec2((m.x * 2. - 1.) * ${TUBO.x}, (1. - 2. * m.y) * ${TUBO.y} - ${TUBO.cy}) / vec2(${TUBO.hw}, ${TUBO.hh});
  float b = pow(abs(s.x), 9.) + pow(abs(s.y), 9.);
  if (b < 1. && liga > 0.) {
    s *= 1. + ${TUBO.curva} * s.yx * s.yx; vec2 uv = vec2(s.x * .5 + .5, .5 - s.y * .5);
    float linha = floor(uv.y * 240.), rasgo = (acaso(vec2(linha, floor(t * 24.))) - .5) * (.0012 + falha * .06) + falha * .02 * sin(uv.y * 14. + t * 9.);
    vec2 iv = vec2((uv.x + rasgo - .5) * .87 + .5 + pan * .065, (uv.y - .5) * .97 + .5);
    vec3 i = vec3(texture(imagem, iv + vec2(.0011, 0.)).r, texture(imagem, iv).g, texture(imagem, iv - vec2(.0011, 0.)).b) * (1. - cega) * luz;
    float l = dot(i, vec3(.3, .59, .11)); i = mix(i, l * vec3(.96, 1.03, .95), .3 * (1. - viva)); i = pow(i, vec3(.82)) * 1.27 * brilho + .006;     // ganho automático de câmera no escuro
    float r = chuva(uv + rasgo, t), n = clamp(chiado, 0., 1.); i += (r - .5) * (.045 + .05 * l);
    i = mix(i, vec3(.93, 1.02, .97) * (r * .62 + .1 * acaso(vec2(linha, floor(t * 30.)))), n);
    float faixa = fract(uv.y - t * .11); i *= 1. + .07 * smoothstep(.0, .06, faixa) * (1. - smoothstep(.06, .16, faixa));
    vec4 e = texture(letras, uv + vec2(rasgo * .5, 0.)); i = mix(i, e.rgb / max(e.a, .001), e.a * (.92 - .25 * n));
    i *= .88 + .12 * sin(uv.y * 1506.); i *= 1. - .4 * smoothstep(.35, 1., b) - .1 * dot(s, s);
    c = c * .8 + i * liga;
  }
  cor = vec4(c, 1.);
}`;

const FRAG_IMAGEM = COMUM + `
uniform sampler2D imagem, outra; uniform float mistura, claro, chiado, zoom; uniform vec2 desvio;
void main() {
  vec2 uv = (q - .5) / zoom + .5 + desvio; vec3 c = mix(texture(imagem, uv).rgb, texture(outra, uv).rgb, mistura) * claro; c = pow(c, vec3(1. / brilho));
  float linha = acaso(vec2(floor(q.y * 270.), floor(t * 30.))), r = chuva(q + vec2(linha * .01, 0.), t), f = fract(q.y + t * .19);
  vec3 e = vec3(.94, 1.02, .97) * (r * .55 + .12 * linha) * (.8 + .35 * smoothstep(.0, .1, f) * (1. - smoothstep(.1, .3, f))) * (.85 + .15 * sin(q.y * 1700.));
  cor = vec4(mix(c, e, chiado) + (acaso(gl_FragCoord.xy) - .5) / 255., 1.);
}`;

export function criaTela(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('Este navegador não tem WebGL 2.');
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  let brilho = 1;

  function programa(frag) {
    const p = gl.createProgram();
    for (const [tipo, fonte] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
      const s = gl.createShader(tipo); gl.shaderSource(s, fonte); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; gl.useProgram(p); let unidade = 0;
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const { name, type } = gl.getActiveUniform(p, i), onde = gl.getUniformLocation(p, name);
      if (type === gl.SAMPLER_2D) { const n = unidade++; gl.uniform1i(onde, n); u[name] = (tex) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, tex); }; }
      else u[name] = type === gl.FLOAT ? (v) => gl.uniform1f(onde, v) : type === gl.FLOAT_VEC2 ? (v) => gl.uniform2fv(onde, v) : (v) => gl.uniform4fv(onde, v);
    }
    return (valores) => { gl.useProgram(p); u.brilho?.(brilho); for (const k in valores) u[k]?.(valores[k]); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  }

  function textura(fonte, { soma = false, tex = gl.createTexture() } = {}) {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, soma ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, fonte);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return tex;
  }

  const sala = programa(FRAG_SALA), monitor = programa(FRAG_MONITOR), imagem = programa(FRAG_IMAGEM);
  return {
    textura,
    joga(tex) { gl.deleteTexture(tex); },
    tamanho(w, h) { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } gl.viewport(0, 0, w, h); },
    clareia(v) { brilho = v; },
    sala, monitor, imagem,
  };
}

// ---------- do mouse para dentro da cena (mx e my de 0 a 1) ----------
export function naSala(mx, my, giro) {
  const x = (mx * 2 - 1) * VISTA, y = -(my * 2 - 1) * VISTA * 9 / 16;
  return { x: ((Math.atan(x) + giro) / PAN.abre + 0.5) * PAN.W, y: (1 - y / (Math.sqrt(1 + x * x) * PAN.tan)) * PAN.H / 2 };
}

export function noTubo(mx, my) {
  const sx = (mx * 2 - 1) * TUBO.x / TUBO.hw, sy = ((1 - 2 * my) * TUBO.y - TUBO.cy) / TUBO.hh;
  if (Math.abs(sx) ** TUBO.n + Math.abs(sy) ** TUBO.n >= 1) return null;
  return { x: sx * (1 + TUBO.curva * sy * sy) * 0.5 + 0.5, y: 0.5 - sy * (1 + TUBO.curva * sx * sx) * 0.5 };
}
