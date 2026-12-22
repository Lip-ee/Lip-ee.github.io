// Tudo que é desenhado pela placa de vídeo: a sala em panorama, o monitor de tubo e as imagens de tela cheia.
// A sala é a soma de várias fotos do mesmo lugar, cada uma com uma lâmpada só acesa. Somar na hora
// deixa cada lâmpada piscar, queimar ou apagar sozinha, com a sombra certa.

export const PAN = { W: 2800, H: 920, abre: 150 * Math.PI / 180 };
const VISTA = Math.tan(37 * Math.PI / 180);               // meia largura do que se vê de uma vez
export const GIRO = PAN.abre / 2 - Math.atan(VISTA) - 0.004;   // até onde a cabeça vira

const VERT = `#version 300 es
in vec2 p; out vec2 q;
void main() { q = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;

const COMUM = `#version 300 es
precision highp float; precision highp int; in vec2 q; out vec4 cor; uniform float t;
float acaso(vec2 p) {                                    // sorteio com inteiros: não repete desenho na estática
  uvec2 v = floatBitsToUint(p + .5); v ^= v >> 15u; v = v * 1664525u + 1013904223u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
  return float(v.x >> 8u) / 16777216.;
}
float chuva(vec2 uv, float t) { return acaso(floor(uv * vec2(620., 330.)) + floor(t * 30.) * vec2(17.3, 9.1)); }
`;

const FRAG_SALA = COMUM + `
uniform sampler2D mesa, teto, corE, corD, fechaE, fechaD, rua, botoes, vento, apagao, relogios;
uniform float hora, giro, vMesa, vTeto, vRua, vApagao, porE, porD, luzE, luzD, colE, colD, pas;
uniform vec4 botao; uniform vec2 treme;
vec3 le(sampler2D s, vec2 p, vec2 orig, vec2 tam) { return texture(s, (p - orig) / tam).rgb; }
float dentro(vec2 p, vec2 a, vec2 b) { return float(all(greaterThanEqual(p, a)) && all(lessThan(p, b))); }
vec3 bt(vec2 p, float x0, float n) { vec2 f = (p - vec2(x0, 330.)) / vec2(200., 240.); vec2 m = smoothstep(vec2(0.), vec2(.09), f) * smoothstep(vec2(0.), vec2(.09), 1. - f); if (m.x * m.y <= 0.) return vec3(0.); return texture(botoes, vec2((n + f.x) / 4., f.y)).rgb * m.x * m.y; }
// porta de aço que desce: enquanto anda, a folha é a da porta fechada, deslocada para cima
void porta(sampler2D fecha, vec2 p, float x0, float dx, float f, float luz, float col, inout vec3 base, inout vec3 cor) {
  if (f <= 0. || p.x < x0 || p.x >= x0 + 600.) return;
  float d = (1. - f) * 800.; vec2 l = vec2(p.x - x0, p.y + d); float vao = step(x0 + 72., p.x) * step(p.x, x0 + 458.);
  if (dx > 0.) vao = step(x0 + 142., p.x) * step(p.x, x0 + 528.);
  bool folha = f >= 1. || (vao > 0. && p.y > 108. && l.y < 915.);
  if (!folha) return;
  base = texture(fecha, vec2(l.x / 1800., l.y / 920.)).rgb * vMesa + texture(fecha, vec2((l.x + 600.) / 1800., l.y / 920.)).rgb * vTeto;
  float cx = p.x - x0 - 150.; cor = cx >= 0. && cx < 300. && l.y > 200. ? texture(fecha, vec2((1200.5 + col * 300. + min(cx, 298.5)) / 1800., l.y / 920.)).rgb * luz : vec3(0.);
}
void main() {
  vec2 s = (q + treme) * 2. - 1.; float x = s.x * ${VISTA.toFixed(5)}, y = -s.y * ${(VISTA * 9 / 16).toFixed(5)};
  vec2 p = vec2(((atan(x) + giro) / ${PAN.abre.toFixed(5)} + .5) * 2800., (1. - y / (sqrt(1. + x * x) * .43)) * 460.);
  vec2 uv = p / vec2(2800., 920.); vec3 a = texture(mesa, uv).rgb, b = texture(teto, uv).rgb;
  vec2 w = p - vec2(1620., 420.);
  if (w.x >= 1. && w.y >= 1. && w.x < 299. && w.y < 379. && vMesa + vTeto > 0.) {        // hélice: três fotos girando, borradas
    vec3 ma = vec3(0.), mb = vec3(0.);
    for (int k = 0; k < 3; k++) { float f = .24 + (float(k) == pas ? .28 : 0.); ma += texture(vento, vec2((w.x + float(k) * 300.) / 900., w.y / 760.)).rgb * f; mb += texture(vento, vec2((w.x + float(k) * 300.) / 900., (w.y + 380.) / 760.)).rgb * f; }
    vec2 e = smoothstep(vec2(0.), vec2(26.), w) * (1. - smoothstep(vec2(272., 300.), vec2(299., 379.), w));     // some aos poucos na foto parada
    a = mix(a, ma, e.x * e.y); b = mix(b, mb, e.x * e.y);
  }
  vec2 r = p - vec2(1520., 245.); bool rel = r.x >= 1. && r.y >= 1. && r.x < 169. && r.y < 169.;     // relógio da parede, na hora certa
  if (rel) { a = le(relogios, r + vec2(hora * 170., 0.), vec2(0.), vec2(1020., 510.)); b = le(relogios, r + vec2(hora * 170., 170.), vec2(0.), vec2(1020., 510.)); }
  vec3 base = a * vMesa + b * vTeto, ce = vec3(0.), cd = vec3(0.);
  if (luzE > 0. && p.x < 1300.) ce = le(corE, p, vec2(0.), vec2(1400., 920.)) * luzE;
  if (luzD > 0. && p.x >= 1500.) cd = (rel ? le(relogios, r + vec2(hora * 170., 340.), vec2(0.), vec2(1020., 510.)) : le(corD, p, vec2(1500., 0.), vec2(1400., 920.))) * luzD;
  porta(fechaE, p, 280., 0., porE, luzE, colE, base, ce); porta(fechaD, p, 1920., 1., porD, luzD, colD, base, cd);
  vec3 c = base + ce + cd + texture(rua, uv).rgb * vRua * (.15 + .85 * smoothstep(58., 68., length(r - 85.)));     // no escuro não dá para ler a hora
  c += bt(p, 760., 0.) * botao.x + bt(p, 760., 1.) * botao.y + bt(p, 1840., 2.) * botao.z + bt(p, 1840., 3.) * botao.w;
  if (vApagao > 0.) c += le(apagao, p, vec2(280., 0.), vec2(600., 920.)) * dentro(p, vec2(281., 0.), vec2(879., 920.)) * (1. - smoothstep(800., 879., p.x)) * vApagao;
  c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); c += (acaso(gl_FragCoord.xy + fract(t) * 91.) - .5) / 255. * 1.6;
  cor = vec4(c, 1.);
}`;

// Contorno do vidro: o mesmo cálculo usado para modelar a moldura (ferramentas/estudio/telas.js)
const TUBO = { x: 0.986, y: 0.555, hw: 0.8006, hh: 0.3955, n: 9, cy: 0.0341, curva: 0.034 };
export const DESCANSO = 0.045;                           // quanto da moldura aparece com o monitor abaixado

const FRAG_MONITOR = COMUM + `
uniform sampler2D moldura, imagem, letras; uniform float subida, chiado, pan, liga, falha, cega;
void main() {
  vec2 m = vec2(q.x, q.y - (1. - subida) * ${(1 - DESCANSO).toFixed(4)}); if (m.y < 0.) discard;
  vec3 c = texture(moldura, m).rgb; c *= mix(1.25, 1., smoothstep(0., .004, m.y));
  vec2 s = vec2((m.x * 2. - 1.) * ${TUBO.x}, (1. - 2. * m.y) * ${TUBO.y} - ${TUBO.cy}) / vec2(${TUBO.hw}, ${TUBO.hh});
  float b = pow(abs(s.x), 9.) + pow(abs(s.y), 9.);
  if (b < 1. && liga > 0.) {
    s *= 1. + ${TUBO.curva} * s.yx * s.yx; vec2 uv = vec2(s.x * .5 + .5, .5 - s.y * .5);
    float linha = floor(uv.y * 240.), rasgo = (acaso(vec2(linha, floor(t * 24.))) - .5) * (.0016 + falha * .06) + falha * .02 * sin(uv.y * 14. + t * 9.);
    vec2 iv = vec2((uv.x + rasgo - .5) * .86 + .5 + pan * .07, (uv.y - .5) * .96 + .5);
    vec3 i = (texture(imagem, iv).rgb * 2. + texture(imagem, iv + vec2(.0016, 0.)).rgb + texture(imagem, iv - vec2(.0016, 0.)).rgb) * .25 * (1. - cega);
    float l = dot(i, vec3(.3, .59, .11)); i = mix(i, l * vec3(.95, 1.03, .96), .72); i = pow(i, vec3(.72)) * 1.1 + .006;   // ganho automático de câmera no escuro
    float r = chuva(uv + rasgo, t), n = clamp(chiado, 0., 1.); i += (r - .5) * (.055 + .05 * l);
    i = mix(i, vec3(.93, 1.02, .97) * (r * .62 + .1 * acaso(vec2(linha, floor(t * 30.)))), n);
    float faixa = fract(uv.y - t * .11); i *= 1. + .07 * smoothstep(.0, .06, faixa) * (1. - smoothstep(.06, .16, faixa));
    vec4 e = texture(letras, uv + vec2(rasgo * .5, 0.)); i = mix(i, e.rgb / max(e.a, .001), e.a * (.9 - .25 * n));
    i *= .84 + .16 * sin(uv.y * 1506.); i *= 1. - .45 * smoothstep(.35, 1., b) - .12 * dot(s, s);
    c = c * .8 + i * liga;
  }
  cor = vec4(c, 1.);
}`;

const FRAG_IMAGEM = COMUM + `
uniform sampler2D imagem, outra; uniform float mistura, claro, chiado, zoom; uniform vec2 desvio;
void main() {
  vec2 uv = (q - .5) / zoom + .5 + desvio; vec3 c = mix(texture(imagem, uv).rgb, texture(outra, uv).rgb, mistura) * claro;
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
    return (valores) => { gl.useProgram(p); for (const k in valores) u[k]?.(valores[k]); gl.drawArrays(gl.TRIANGLES, 0, 3); };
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
    tamanho(w, h) { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } gl.viewport(0, 0, w, h); },
    sala, monitor, imagem,
  };
}

// ---------- do mouse para dentro da cena (mx e my de 0 a 1) ----------
export function naSala(mx, my, giro) {
  const x = (mx * 2 - 1) * VISTA, y = -(my * 2 - 1) * VISTA * 9 / 16;
  return { x: ((Math.atan(x) + giro) / PAN.abre + 0.5) * PAN.W, y: (1 - y / (Math.sqrt(1 + x * x) * 0.43)) * PAN.H / 2 };
}

export function noTubo(mx, my) {
  const sx = (mx * 2 - 1) * TUBO.x / TUBO.hw, sy = ((1 - 2 * my) * TUBO.y - TUBO.cy) / TUBO.hh;
  if (Math.abs(sx) ** TUBO.n + Math.abs(sy) ** TUBO.n >= 1) return null;
  return { x: sx * (1 + TUBO.curva * sy * sy) * 0.5 + 0.5, y: 0.5 - sy * (1 + TUBO.curva * sx * sx) * 0.5 };
}
