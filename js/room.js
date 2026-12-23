// O quarto em 3D onde o site abre. Computador → portfolio, TV → Debugando, videogame → tela de jogos.
//
// A luz foi calculada no Blender e gravada em textura (ver tools/quarto). Cada fonte de luz é um canal separado,
// então aqui só se escolhe a cor e a força de cada uma: dá pra apagar o abajur ou mudar o LED ao vivo
// sem nenhuma luz ou sombra calculada pelo navegador. É isso que deixa o quarto bonito e leve ao mesmo tempo.

import * as THREE from 'three';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';
import { drawEditor, drawStudio, drawTerminal } from './room-screens.js';

const BASE = 'assets/quarto/';
const UPLOADS = 'UUmAKwgC87-_oe1J3BfDS15g'; // playlist de uploads do Debugando: sempre começa no vídeo mais novo
const MONITOR = { w: 0.531, h: 0.299 }; // tela de 24" 16:9, em metros
const PAIR_X = 1.22;
const TV = { w: 1.3, h: 0.731, x: 0.2165, z: 2.95 };
const WINDOW = { x: 3.025, y: 1.575, w: 0.95, h: 1.25 };
const H = 2.6;

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const rand = (a, b) => a + Math.random() * (b - a);

/* ---------- Luzes: cor e força de cada canal ---------- */

const LIGHTS = ['sol', 'amb', 'globo', 'led1', 'tv', 'pc', 'monitores', 'luminaria', 'led2'];
const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

const NIGHT = { sol: lin('#8fa8ff', 0.32), amb: lin('#5a50a0', 0.42), globo: lin('#ffb070'), tv: lin('#9db4ff'), monitores: lin('#8fb0ff'), luminaria: lin('#ffc98a') };
const DAY = { sol: lin('#ffd9a0', 2.6), amb: lin('#dfe8ff', 0.95), globo: lin('#ffb070', 0.25), tv: lin('#9db4ff', 0.5), monitores: lin('#8fb0ff', 0.6), luminaria: lin('#ffc98a', 0.3) };

// Temas do LED: [fita do teto, fita da mesa e do rack]
export const THEMES = [
  { id: 'dracula', led: ['#a97bff', '#ff5fae'] },
  { id: 'oceano', led: ['#3f8cff', '#2fe0d0'] },
  { id: 'mata', led: ['#4dff9a', '#c8ff4d'] },
  { id: 'brasa', led: ['#ff7a3d', '#ff3d5a'] },
  { id: 'stark', led: ['#ff3b30', '#ffb52e'] },
];

/* ---------- Arquivos ---------- */

// quarto.bin: cabeçalho JSON + números inteiros, com gzip. O próprio navegador descompacta.
async function loadGeometry() {
  const res = await fetch(BASE + 'quarto.bin');
  if (!res.ok) throw new Error('quarto.bin ' + res.status);
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const size = new DataView(buf).getUint32(0, true);
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size)));
  const base = 4 + size;

  // Desfaz a diferença entre vizinhos (guardada em bytes separados: baixo e alto).
  function read(offset, count, stride, bytes) {
    const n = count * stride;
    const src = new Uint8Array(buf, base + offset, n * bytes);
    const out = bytes === 1 ? new Uint8Array(n) : bytes === 2 ? new Uint16Array(n) : new Uint32Array(n);
    for (let c = 0; c < stride; c++) {
      let acc = 0;
      for (let i = 0; i < count; i++) {
        const k = i * stride + c;
        let z = 0;
        for (let b = 0; b < bytes; b++) z |= src[b * n + k] << (8 * b);
        acc += (z >>> 1) ^ -(z & 1);
        out[k] = acc;
      }
    }
    return out;
  }

  const geometry = {};
  for (const [name, m] of Object.entries(info.malhas)) {
    const g = new THREE.BufferGeometry();
    for (const [attr, a] of Object.entries(m.at)) {
      if (a.t === 'q') {
        const q = read(a.o, m.v, a.n, 2);
        const f = new Float32Array(q.length);
        for (let i = 0; i < q.length; i++) f[i] = a.min[i % a.n] + (q[i] / a.q) * a.esc[i % a.n];
        g.setAttribute(attr, new THREE.BufferAttribute(f, a.n));
      } else {
        const q = read(a.o, m.v, a.n, 1);
        g.setAttribute(attr, new THREE.BufferAttribute(a.t === 'i8' ? new Int8Array(q.buffer) : q, a.n, true));
      }
    }
    const idx = read(m.io, m.i, 1, m.it === 'u16' ? 2 : 4);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.userData.groups = m.gr;
    geometry[name] = g;
  }
  return { info, geometry };
}

async function loadTexture(file, { srgb = true, repeat = false, aniso = 4 } = {}) {
  const res = await fetch(BASE + file);
  if (!res.ok) throw new Error(file + ' ' + res.status);
  // createImageBitmap decodifica fora da linha principal: a página não engasga ao carregar.
  const bmp = await createImageBitmap(await res.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const t = new THREE.Texture(bmp);
  t.flipY = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

/* ---------- Shaders ---------- */

const OUT = `
  gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 400.0;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

// Luz somada por cima (halos, raio, poeira): soma só a cor e não toca no alfa, porque fora do quarto o canvas é transparente.
const ADD = {
  transparent: true, depthWrite: false, toneMapped: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
};

// Modo leve: a soma das luzes fica pronta numa textura, e cada pixel lê uma vez em vez de três.
const MIXED = `
  uniform sampler2D luzPronta;
  vec3 luz(vec2 uv, float x) { return texture2D(luzPronta, uv).rgb; }`;

const BAKED = `
  uniform sampler2D luzA, luzB, luzC;
  uniform vec3 cor[9], corReator;
  vec3 luz(vec2 uv, float x) {
    vec3 a = texture2D(luzA, uv).rgb, b = texture2D(luzB, uv).rgb, c = texture2D(luzC, uv).rgb;
    a *= a; b *= b; c *= c;
    return a.r * cor[0] + a.g * cor[1] + a.b * cor[2] + b.r * cor[3] + b.g * cor[4] + b.b * cor[5] + c.r * cor[6] + c.g * mix(cor[7], corReator, smoothstep(1.9, 2.5, x)) + c.b * cor[8];
  }`;

const NOISE = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }`;

/* ---------- O quarto ---------- */

export async function createRoom({ stage, tip, labels, onAction, onEvent = () => {} }) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = matchMedia('(max-width: 767px)').matches;
  const saveData = Boolean(navigator.connection?.saveData);

  // Que placa desenha? Forte começa no máximo. Sem placa (o processador desenhando) entra o modo leve:
  // texturas menores, sem suavização de borda nem camadas de brilho, luz somada uma vez só e descanso quando ninguém mexe.
  const probe = document.createElement('canvas').getContext('webgl2');
  const card = (probe && probe.getParameter(probe.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? probe.RENDERER)) || '';
  probe?.getExtension('WEBGL_lose_context')?.loseContext();
  const software = /swiftshader|llvmpipe|software|basic render/i.test(card);
  const strong = /nvidia|geforce|radeon rx|apple m\d/i.test(card) && !small;

  const renderer = new THREE.WebGLRenderer({ antialias: !software, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.35;

  const css = new CSS3DRenderer();
  css.domElement.className = 'room-css';
  renderer.domElement.className = 'room-gl';

  const suffix = small || software ? '-p' : '';
  const fine = software ? 1 : small ? 4 : 8; // filtro das texturas vistas de lado: bonito, mas caro pro processador
  const [{ info, geometry }, luzA, luzB, luzC, cor, piso, reboco, nogueira, quadros, tapete] = await Promise.all([
    loadGeometry(),
    ...['a', 'b', 'c'].map((k) => loadTexture(`luz-${k}${suffix}.avif`, { srgb: false, aniso: software ? 1 : 2 })),
    loadTexture(`cor${suffix}.webp`, { aniso: fine }),
    loadTexture('piso.webp', { repeat: true, aniso: fine }),
    loadTexture('reboco.webp', { repeat: true, aniso: software ? 1 : 4 }),
    loadTexture('nogueira.webp', { repeat: true, aniso: fine }),
    loadTexture('quadros.webp', { aniso: fine }),
    loadTexture('tapete.webp', { repeat: true, aniso: fine }),
    document.fonts.load('700 30px "JetBrains Mono"').catch(() => {}),
  ]);
  stage.append(css.domElement, renderer.domElement);

  const scene = new THREE.Scene();
  const world = new THREE.Group(); // tudo aqui dentro aparece também no reflexo do piso
  scene.add(world);
  const cssScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40);
  const time = { value: 0 };

  /* ---------- Estado das luzes ---------- */

  const state = {
    day: 0, // 0 = noite, 1 = dia (anda aos poucos)
    dayTarget: 0,
    on: Object.fromEntries(LIGHTS.map((k) => [k, false])),
    level: Object.fromEntries(LIGHTS.map((k) => [k, 0])),
    theme: 0,
    led: THEMES[0].led.map((c) => new THREE.Color(c)),
    pcColor: new THREE.Color(),
    ledSweep: 0,
  };
  const lightColor = LIGHTS.map(() => new THREE.Color(0));
  const lightUniform = { value: lightColor.map((c) => new THREE.Vector3()) };
  const raw = Object.fromEntries(LIGHTS.map((k) => [k, new THREE.Color(0)])); // cor sem a escala do mapa, pra sondas e brilhos
  const max = info.luzMax;

  const reactorUniform = { value: new THREE.Vector3() };
  const mixTarget = software ? new THREE.WebGLRenderTarget(768, 1536, { type: THREE.HalfFloatType, depthBuffer: false }) : null;
  const LIGHT = software ? MIXED : BAKED;
  const baked = { luzPronta: { value: mixTarget?.texture ?? null }, corReator: reactorUniform, luzA: { value: luzA }, luzB: { value: luzB }, luzC: { value: luzC }, cor: lightUniform };

  // Refaz a soma só quando alguma luz mudou de verdade (modo leve)
  const mixer = software && (() => {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { ...baked, luzPronta: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `varying vec2 vUv; ${BAKED} void main() { gl_FragColor = vec4(luz(vUv, 0.0), 1.0); }`,
    }));
    quad.frustumCulled = false;
    const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const seen = LIGHTS.map(() => new THREE.Vector3(-1, 0, 0));
    let when = -1e9;
    return (now) => {
      const change = lightUniform.value.reduce((m, v, i) => Math.max(m, v.distanceTo(seen[i]) / (0.3 + v.length())), 0);
      if (change < 0.02 || now - when < 220) return change >= 0.02;
      when = now;
      lightUniform.value.forEach((v, i) => seen[i].copy(v));
      renderer.setRenderTarget(mixTarget);
      renderer.render(quad, flat);
      renderer.setRenderTarget(null);
      return true;
    };
  })();

  /* ---------- Casca: piso, paredes, madeira e quadros ---------- */

  const reflection = { value: null };
  const mirror = { value: 0 };
  const screen = { value: new THREE.Vector2(1, 1) };

  const shellMaterial = (map, defines = {}) =>
    new THREE.ShaderMaterial({
      defines,
      uniforms: { ...baked, map: { value: map }, reflexo: reflection, espelho: mirror, tela: screen },
      vertexShader: `
        attribute vec2 uv1; varying vec2 vUv, vLuz; varying vec3 vPos, vN;
        void main() { vUv = uv; vLuz = vec2(uv1.x, 0.5 + uv1.y * 0.5); vPos = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform sampler2D map, reflexo; uniform float espelho; uniform vec2 tela;
        varying vec2 vUv, vLuz; varying vec3 vPos, vN; ${LIGHT}
        void main() {
          vec3 base = texture2D(map, vUv).rgb;
          vec3 c = base * luz(vLuz, vPos.x);
          #ifdef PISO
            if (espelho > 0.0 && vN.y > 0.5) {
              // reflexo borrado: quanto mais áspera a tábua, mais espalhado
              vec2 uv = gl_FragCoord.xy / tela; float veio = dot(base, vec3(0.333));
              vec2 torto = (vec2(veio, texture2D(map, vUv.yx * 1.7).g) - 0.22) * 0.035;
              vec3 r = textureLod(reflexo, uv + torto, 1.6).rgb * 0.4 + textureLod(reflexo, uv + torto + vec2(0.004, 0.007), 2.6).rgb * 0.3 + textureLod(reflexo, uv + torto - vec2(0.005, 0.004), 3.4).rgb * 0.3;
              float f = pow(1.0 - clamp(dot(normalize(cameraPosition - vPos), vec3(0, 1, 0)), 0.0, 1.0), 3.0);
              c += r * (0.14 + 0.75 * f) * (0.65 + veio * 1.6) * espelho;
            }
          #endif
          gl_FragColor = vec4(c, 1.0); ${OUT}
        }`,
    });
  const shell = geometry.casca;
  const shellMaterials = [shellMaterial(piso, { PISO: 1 }), shellMaterial(reboco), shellMaterial(nogueira), shellMaterial(quadros), shellMaterial(tapete)];
  let floor;
  for (const [g, start, count] of shell.userData.groups) {
    const part = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(shell.attributes)) part.setAttribute(k, a);
    part.setIndex(shell.index);
    part.setDrawRange(start, count);
    const m = new THREE.Mesh(part, shellMaterials[g]);
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    world.add(m);
    if (g === 0) floor = m;
  }

  /* ---------- Móveis: uma malha só ---------- */

  const furniture = new THREE.Mesh(
    geometry.moveis,
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { ...baked, map: { value: cor } },
      vertexShader: `varying vec2 vUv, vLuz; varying float vX; void main() { vUv = uv; vX = position.x; vLuz = vec2(uv.x, uv.y * 0.5); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv, vLuz; varying float vX; ${LIGHT}
        void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb * luz(vLuz, vX), 1.0); ${OUT} }`,
    }),
  );
  furniture.frustumCulled = false;
  world.add(furniture);

  /* ---------- Coisas que se mexem: luz vinda de seis lados (sonda) ---------- */

  function probeLight(name) {
    const sides = { value: Array.from({ length: 6 }, () => new THREE.Vector3()) };
    const table = info.sondas[name];
    return {
      sides,
      update() {
        sides.value.forEach((v, i) => {
          v.set(0, 0, 0);
          for (const k of LIGHTS) {
            const w = table[k][i];
            v.x += raw[k].r * w;
            v.y += raw[k].g * w;
            v.z += raw[k].b * w;
          }
        });
      },
    };
  }
  const PROBE = `
    uniform vec3 lados[6];
    vec3 sonda(vec3 n) {
      vec3 q = n * n;
      return q.x * (n.x > 0.0 ? lados[0] : lados[1]) + q.y * (n.y > 0.0 ? lados[2] : lados[3]) + q.z * (n.z > 0.0 ? lados[4] : lados[5]);
    }`;
  const cubeLight = probeLight('cubo');

  /* ---------- Cubo mágico ---------- */

  const cube = createCube(cubeLight, PROBE);
  cube.group.position.fromArray(info.cubo);
  cube.group.rotation.y = 0.42;
  world.add(cube.group);

  /* ---------- Brilhos: LEDs, globo, reator, telas ---------- */

  const glowMaterials = {};
  function emissive(key, gain) {
    const m = new THREE.ShaderMaterial({
      uniforms: { cor: { value: new THREE.Color() }, avanco: { value: 1 } },
      vertexShader: `varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 cor; uniform float avanco; varying vec3 vPos;
        void main() { float d = max(vPos.x, vPos.z) / 4.0; vec3 c = cor * smoothstep(avanco, avanco - 0.06, d); gl_FragColor = vec4(c + 0.012, 1.0); ${OUT} }`,
    });
    glowMaterials[key] ??= [];
    glowMaterials[key].push({ m, gain });
    return m;
  }
  const lamps = { teto_f: ['led1', 7], teto_e: ['led1', 7], mesa: ['led2', 7], rack: ['led2', 7], globo: ['globo', 3.4], reator_luz: ['reator', 5], reator_nucleo: ['reator', 6], ps_led: ['ps', 4] };
  for (const [name, [key, gain]] of Object.entries(lamps)) if (geometry[name]) world.add(new THREE.Mesh(geometry[name], emissive(key, gain)));

  // Halo em volta das luzes: barato e dá cara de câmera de verdade (no lugar de um bloom caro)
  const halos = [];
  const haloMaterial = (color, shape) =>
    new THREE.ShaderMaterial({
      ...ADD,
      uniforms: { cor: { value: color } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 cor; varying vec2 vUv; void main() { float d = ${shape}; gl_FragColor = vec4(cor * d * d, 1.0); }`,
    });
  function halo(key, x, y, z, size, gain) {
    const color = new THREE.Color();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), haloMaterial(color, 'max(0.0, 1.0 - length(vUv))'));
    m.position.set(x, y, z);
    halos.push({ m, key, gain, color, face: true, at: m.position.clone() });
    scene.add(m);
  }
  function strip(key, x, y, z, w, h, rotY, gain) {
    if (software) return;
    const color = new THREE.Color();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), haloMaterial(color, 'max(0.0, 1.0 - abs(vUv.y)) * smoothstep(1.0, 0.93, abs(vUv.x))'));
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    halos.push({ m, key, gain, color });
    scene.add(m);
  }
  const [gx, gy, gz] = [2.94, info.info.tableTop + 0.175, 0.36];
  halo('globo', gx, gy, gz, 0.95, 0.5);
  halo('reator', ...info.reator, 0.5, 0.5);
  halo('luminaria', ...info.lum, 0.4, 0.5);
  strip('led1', 2, H - 0.06, 0.05, 4, 0.34, 0, 0.22);
  strip('led1', 0.05, H - 0.06, 2, 4, 0.34, Math.PI / 2, 0.22);
  strip('led2', 0.06, 0.06, 2.78, 2.1, 0.3, Math.PI / 2, 0.2);

  // Monitores
  const canvasTexture = (w, h, draw) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    draw(ctx, w, h);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { tex, ctx, canvas };
  };
  const { botY: bottomY, topY, midY, tvY, cabTop } = info.info;
  const screens = [];
  function monitor(tex, w, h, x, y, z, rot = 0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: 0 }));
    m.position.set(x + Math.sin(rot) * 0.0128, y, z + Math.cos(rot) * 0.0128);
    m.rotation.y = rot;
    world.add(m);
    screens.push(m);
  }
  const terminal = canvasTexture(576, 1024, (c, w, h) => drawTerminal(c, w, h, 0));
  monitor(canvasTexture(1024, 576, drawEditor).tex, MONITOR.w, MONITOR.h, PAIR_X, bottomY, 0.24);
  monitor(canvasTexture(1024, 576, drawStudio).tex, MONITOR.w, MONITOR.h, PAIR_X, topY, 0.24);
  monitor(terminal.tex, MONITOR.h, MONITOR.w, PAIR_X - (MONITOR.w + 0.02) / 2 - (MONITOR.h + 0.02) / 2 + 0.012, midY, 0.255, 0.28);

  // Teclado com onda RGB por baixo das teclas
  const keys = new THREE.Mesh(
    new THREE.PlaneGeometry(0.325, 0.128),
    new THREE.ShaderMaterial({
      uniforms: { t: time, forca: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float t, forca; varying vec2 vUv;
        void main() { vec3 c = 0.5 + 0.5 * cos(6.2831 * (vUv.x * 0.9 + vUv.y * 0.25 - t * 0.22 + vec3(0.0, 0.33, 0.67))); gl_FragColor = vec4(c * c * forca * 1.6, 1.0); ${OUT} }`,
    }),
  );
  keys.rotation.x = -Math.PI / 2;
  keys.position.set(1.16, 0.7815, 0.65);
  world.add(keys);

  /* ---------- PC aquário: ventoinhas, memórias e vidro ---------- */

  const pc = createPc(time);
  pc.group.position.set(1.8, 0.772, 0.3);
  pc.group.rotation.y = -0.25;
  world.add(pc.group);

  /* ---------- Janela, raio de luz, poeira e vapor ---------- */

  const dayUniform = { value: 0 };
  const windowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(WINDOW.w, WINDOW.h),
    new THREE.ShaderMaterial({
      uniforms: { t: time, dia: dayUniform },
      vertexShader: `varying vec2 vUv; varying vec3 vDir; void main() { vUv = uv; vDir = position + vec3(${WINDOW.x}, ${WINDOW.y}, -0.075) - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float t, dia; varying vec2 vUv; varying vec3 vDir; ${NOISE}
        // uma camada de prédios com janelas acesas
        vec4 predios(vec2 p, float n, float alt, vec3 parede, float acesas) {
          float x = p.x * n, id = floor(x), h = alt * (0.45 + 0.75 * hash(vec2(id, n)));
          if (p.y > h) return vec4(0.0);
          vec2 j = vec2(fract(x) * 5.0, p.y * n * 5.5), c = floor(j), f = fract(j);
          float quem = hash(c + id * 17.0), viva = step(1.0 - acesas, quem) * step(0.1, sin(t * 0.13 * quem * 6.0 + quem * 90.0) + 0.95);
          float vao = step(0.22, f.x) * step(f.x, 0.78) * step(0.25, f.y) * step(f.y, 0.75) * step(0.5, c.x) * step(c.x, 3.5);
          return vec4(parede + vao * viva * mix(vec3(1.0, 0.72, 0.36), vec3(0.5, 0.85, 1.0), step(0.9, hash(c * 3.1 + id))) * 1.5, 1.0);
        }
        void main() {
          // paralaxe: cada camada anda diferente conforme a câmera gira, então parece fundo de verdade
          vec2 d = vDir.xy / -vDir.z - vec2(-0.95, -0.74); vec2 p = vUv;
          vec2 ceu = p + d * 0.42;
          vec3 noite = mix(vec3(0.16, 0.06, 0.26), vec3(0.012, 0.014, 0.06), smoothstep(0.1, 0.95, ceu.y));
          vec2 g = floor(ceu * 90.0); float e = step(0.985, hash(g)); noite += e * (0.5 + 0.5 * sin(t * 2.0 + hash(g + 3.0) * 40.0)) * smoothstep(0.3, 0.7, ceu.y);
          vec2 l = (ceu - vec2(0.66, 0.74)) * vec2(0.76, 1.0); float r = length(l);
          noite += vec3(1.0, 0.95, 0.82) * (smoothstep(0.066, 0.060, r) * (0.8 + 0.25 * noise(ceu * 40.0)) + 0.16 * exp(-r * 9.0));
          float nuvem = smoothstep(0.52, 0.85, noise(ceu * vec2(3.0, 7.0) + t * 0.02) * 0.65 + noise(ceu * vec2(8.0, 17.0) + t * 0.03) * 0.35);
          vec3 claro = mix(vec3(0.72, 0.86, 1.0), vec3(0.16, 0.42, 0.88), smoothstep(0.0, 1.0, ceu.y)); claro = mix(claro, vec3(1.0), nuvem);
          claro += vec3(1.0, 0.85, 0.6) * (smoothstep(0.075, 0.05, r) * 2.0 + 0.45 * exp(-r * 6.0));
          vec3 c = mix(noite + nuvem * vec3(0.05, 0.03, 0.09), claro, dia);
          float acesas = mix(0.42, 0.06, dia);
          vec4 a = predios(p + d * 0.30 + vec2(3.0, 0.0), 7.0, 0.50, mix(vec3(0.05, 0.03, 0.10), vec3(0.50, 0.60, 0.76), dia), acesas); c = mix(c, a.rgb, a.a);
          a = predios(p + d * 0.16 + vec2(7.0, 0.0), 4.2, 0.34, mix(vec3(0.018, 0.012, 0.04), vec3(0.30, 0.36, 0.50), dia), acesas); c = mix(c, a.rgb, a.a);
          c += smoothstep(0.03, 0.0, abs(fract((vUv.x * 0.8 + vUv.y * 0.5) * 1.1 + 0.2) - 0.5) - 0.06) * 0.035 * (0.4 + dia); // brilho do vidro
          gl_FragColor = vec4(c, 1.0); ${OUT}
        }`,
    }),
  );
  windowMesh.position.set(WINDOW.x, WINDOW.y, -0.075);
  world.add(windowMesh);

  // Raio de luz entrando pela janela (fatias transparentes na direção do sol/lua)
  const sun = new THREE.Vector3(2.6 - 5.2, 0.2 - 5.2, 1.4 + 5).normalize();
  const beam = (() => {
    const slices = software ? 0 : small ? 4 : 7;
    const pos = [], uv = [], index = [];
    for (let i = 0; i < slices; i++) {
      const x = WINDOW.x + ((i + 0.5) / slices - 0.5) * (WINDOW.w - 0.14);
      for (const [v, y] of [[0, WINDOW.y - WINDOW.h / 2 + 0.05], [1, WINDOW.y + WINDOW.h / 2 - 0.05]]) {
        const reach = y / -sun.y;
        pos.push(x, y, 0.02, x + sun.x * reach, 0.01, 0.02 + sun.z * reach);
        uv.push(0, v, 1, v);
      }
      const k = i * 4;
      index.push(k, k + 1, k + 3, k, k + 3, k + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    const color = { value: new THREE.Color() };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...ADD, side: THREE.DoubleSide,
      uniforms: { cor: color, t: time },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 cor; uniform float t; varying vec2 vUv; ${NOISE}
        void main() { float a = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.82, vUv.y) * pow(1.0 - vUv.x, 1.3) * (0.65 + 0.5 * noise(vec2(vUv.x * 3.0 - t * 0.05, vUv.y * 5.0 + t * 0.03))); gl_FragColor = vec4(cor * a * ${(1 / Math.max(slices, 1)).toFixed(3)}, 1.0); }`,
    }));
    m.frustumCulled = false;
    scene.add(m);
    return color.value;
  })();

  const dust = (() => {
    const n = reduced || software ? 0 : small ? 40 : 110;
    const p = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      p.set([rand(0.3, 3.9), rand(0.2, 2.4), rand(0.2, 3.9)], i * 3);
      s[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
    const color = { value: new THREE.Color() };
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      ...ADD,
      uniforms: { t: time, cor: color, px: { value: 1 } },
      vertexShader: `attribute float seed; uniform float t, px; varying float vA;
        void main() {
          vec3 p = position; float k = seed * 6.283;
          p += vec3(sin(t * 0.11 + k * 3.0), sin(t * 0.17 + k * 5.0) * 0.6, cos(t * 0.13 + k * 7.0)) * 0.22;
          vA = (0.35 + 0.65 * sin(t * 0.7 + k * 9.0)) * smoothstep(0.0, 0.3, p.y);
          vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = px * (0.010 + 0.012 * seed) / -v.z;
        }`,
      fragmentShader: `uniform vec3 cor; varying float vA; void main() { float d = max(0.0, 1.0 - length(gl_PointCoord * 2.0 - 1.0)); gl_FragColor = vec4(cor * d * max(vA, 0.0), 1.0); }`,
    }));
    m.frustumCulled = false;
    scene.add(m);
    return m.material.uniforms;
  })();

  const steam = new THREE.Mesh(
    new THREE.PlaneGeometry(0.11, 0.3),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { t: time, cor: { value: new THREE.Color() } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float t; uniform vec3 cor; varying vec2 vUv; ${NOISE}
        void main() {
          vec2 p = vUv; p.x += (noise(vec2(p.y * 3.0 - t * 0.5, 1.0)) - 0.5) * 0.7 * p.y;
          float a = noise(vec2(p.x * 5.0, p.y * 4.0 - t * 0.6)) * noise(vec2(p.x * 9.0 + 4.0, p.y * 6.0 - t * 0.9));
          a = smoothstep(0.16, 0.6, a) * smoothstep(0.5, 0.12, abs(p.x - 0.5)) * smoothstep(0.0, 0.12, p.y) * smoothstep(1.0, 0.35, p.y);
          gl_FragColor = vec4(cor, a * 0.55); ${OUT}
        }`,
    }),
  );
  steam.position.set(0.83, 0.98, 0.66);
  if (!software) scene.add(steam);

  // Sombra macia embaixo do cubo
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.62),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { forca: { value: 0.75 } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float forca; varying vec2 vUv; void main() { float d = length(max(abs(vUv) - 0.36, 0.0)); gl_FragColor = vec4(0.0, 0.0, 0.0, forca * pow(max(0.0, 1.0 - d * 1.7), 2.2)); }`,
    }),
  );
  blob.rotation.set(-Math.PI / 2, 0, 0.42);
  blob.position.set(info.cubo[0], 0.003, info.cubo[2]);
  scene.add(blob);

  // Relógio com a hora de verdade
  const clock = new THREE.Group();
  clock.position.set(0.0385, 2.05, 3.0);
  clock.rotation.y = Math.PI / 2;
  const hands = [[0.011, 0.075, 0x1b1c22], [0.007, 0.108, 0x1b1c22], [0.003, 0.115, 0xff4d5e]].map(([w, l, c], i) => {
    const g = new THREE.PlaneGeometry(w, l);
    g.translate(0, l / 2 - 0.014, 0);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c }));
    m.position.z = i * 0.0012;
    clock.add(m);
    return m;
  });
  world.add(clock);
  function setClock() {
    const d = new Date();
    const s = d.getSeconds() + (reduced ? 0 : d.getMilliseconds() / 1000);
    const m = d.getMinutes() + s / 60;
    [((d.getHours() % 12) + m / 60) / 12, m / 60, s / 60].forEach((k, i) => (hands[i].rotation.z = -k * Math.PI * 2));
  }

  /* ---------- TV com o canal tocando ---------- */

  // "Buraco" no canvas: pixels transparentes deixam o vídeo (iframe atrás do canvas) aparecer.
  const tvPlane = new THREE.PlaneGeometry(TV.w, TV.h);
  const hole = new THREE.Mesh(tvPlane, new THREE.MeshBasicMaterial({ color: 0, opacity: 0, transparent: false, blending: THREE.NoBlending, toneMapped: false }));
  hole.position.set(TV.x, tvY, TV.z);
  hole.rotation.y = Math.PI / 2;
  scene.add(hole);
  const tvMirror = new THREE.Mesh(tvPlane, new THREE.MeshBasicMaterial({ color: 0 })); // no reflexo do piso, a TV é só um clarão
  tvMirror.position.copy(hole.position);
  tvMirror.rotation.copy(hole.rotation);
  tvMirror.visible = false;
  world.add(tvMirror);

  const tvEl = document.createElement('div');
  tvEl.className = 'room-tv';
  tvEl.innerHTML = '<div class="room-tv-card"><img src="assets/games/debugando-tile.jpg" alt="" width="250" height="250">Debugando</div>';
  const tvObj = new CSS3DObject(tvEl);
  tvObj.position.copy(hole.position);
  tvObj.rotation.y = Math.PI / 2;
  tvObj.scale.setScalar(TV.w / 1280);
  cssScene.add(tvObj);
  let iframe = null;
  function startVideo() {
    if (iframe || saveData) return;
    iframe = document.createElement('iframe');
    iframe.src = `https://www.youtube-nocookie.com/embed/videoseries?list=${UPLOADS}&autoplay=1&mute=1&controls=0&loop=1&playsinline=1&rel=0&enablejsapi=1`;
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
    iframe.title = 'Debugando';
    iframe.tabIndex = -1;
    // Só mostra o vídeo quando o player responde. Com o YouTube bloqueado (empresa, bloqueador), fica o cartão do canal.
    const hello = setInterval(() => iframe.contentWindow?.postMessage('{"event":"listening"}', '*'), 500);
    const answer = (e) => {
      if (e.source !== iframe.contentWindow || !e.origin.includes('youtube')) return;
      clearInterval(hello);
      removeEventListener('message', answer);
      iframe.classList.add('is-ready');
    };
    addEventListener('message', answer);
    setTimeout(() => clearInterval(hello), 20000);
    tvEl.append(iframe);
  }
  const video = (func) => iframe?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args: '' }), '*');

  /* ---------- Coisas clicáveis ---------- */

  const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
  const box = (w, h, d, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hitMaterial);
    m.position.set(x, y, z);
    m.updateMatrixWorld();
    return m;
  };
  function marker(color) {
    const g = new THREE.OctahedronGeometry(0.07, 0);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { cor: { value: new THREE.Color(color) } },
      vertexShader: `varying vec3 vN; void main() { vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 cor; varying vec3 vN; void main() { gl_FragColor = vec4(cor * (0.55 + 0.75 * max(0.0, dot(normalize(vN), normalize(vec3(0.5, 0.8, 0.6))))), 1.0);
        #include <colorspace_fragment>
      }`,
    }));
    scene.add(m);
    return m;
  }
  const [cx, , cz] = info.cubo;
  const targets = [
    { id: 'pc', hits: [box(1.35, 0.85, 0.75, 1.25, 1.14, 0.42)], mark: marker('#50fa7b'), at: [PAIR_X, topY + 0.36, 0.3] },
    { id: 'tv', hits: [box(0.2, TV.h + 0.08, TV.w + 0.08, 0.2, tvY, TV.z)], mark: marker('#ff5555'), at: [0.3, tvY + TV.h / 2 + 0.24, TV.z] },
    { id: 'console', hits: [box(0.34, 0.5, 0.3, 0.27, cabTop + 0.22, 2.02)], mark: marker('#f1fa8c'), at: [0.27, cabTop + 0.62, 2.02] },
    // segredinhos: sem marcador, quem mexe descobre
    { id: 'cubo', play: true, hits: [box(0.42, 0.45, 0.42, cx, 0.2, cz)] },
    { id: 'lampada', play: true, hits: [box(0.3, 0.42, 0.3, gx, gy - 0.02, gz)] },
    { id: 'luminaria', play: true, hits: [box(0.36, 0.5, 0.34, 0.33, 1.02, 0.54)] },
    { id: 'janela', play: true, hits: [box(WINDOW.w, WINDOW.h, 0.12, WINDOW.x, WINDOW.y, 0)] },
    { id: 'reator', play: true, hits: [box(0.24, 0.26, 0.2, ...info.reator)] },
    { id: 'led', play: true, hits: [box(4, 0.2, 0.12, 2, H - 0.06, 0.04), box(0.12, 0.2, 4, 0.04, H - 0.06, 2)] },
  ];
  const solids = targets.flatMap((t) => t.hits.map((h) => ((h.userData.target = t), h)));

  /* ---------- Câmera ---------- */

  const look = new THREE.Vector3(1.85, 0.80, 1.87);
  // Vista inicial. Deitado: perto e baixo, na altura de quem está no quarto; janela estreita afasta pra não cortar os lados.
  // Em pé (celular): mais do alto, com o quarto inteiro.
  const home = () => (camera.aspect < 1
    ? { az: 0.761, el: 0.494, zoom: 1 }
    : { az: 0.75, el: 0.197, zoom: Math.max(1, 1.546 * Math.min(1, camera.aspect / 1.72)) });
  const orbit = { az: 0, el: 0, zoom: 1, azT: 0, elT: 0, zoomT: 1, touched: false };
  const zoomBy = (k) => {
    orbit.touched = true;
    orbit.zoomT = clamp(orbit.zoomT * k, 1, 2.2);
  };
  const spherical = (az, el) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  function overview() {
    const { az, el } = home();
    const v = THREE.MathUtils.degToRad(camera.fov);
    const h = 2 * Math.atan(Math.tan(v / 2) * camera.aspect);
    const portrait = camera.aspect < 1;
    const dist = (portrait ? 3.1 : 2.86) / Math.sin(Math.min(v, h) / 2) / orbit.zoom;
    // No celular (em pé) o quarto sobe um pouco pra deixar espaço pros botões embaixo.
    const target = look.clone();
    if (portrait) target.y -= 0.35;
    const near = clamp((orbit.zoom - 1) / 1.2, 0, 1);
    target.lerp(new THREE.Vector3(1.7, 0.75, 1.6), near * 0.6);
    return { pos: target.clone().addScaledVector(spherical(az + orbit.az, el + orbit.el), dist), target };
  }
  // Pontos de zoom: o monitor de baixo (portfolio) e a TV (onde aparece a tela do videogame).
  const FOCUS = {
    pc: () => {
      const target = new THREE.Vector3(PAIR_X, bottomY, 0.25);
      return { pos: target.clone().add(new THREE.Vector3(0, 0.02, 0.62)), target };
    },
    console: () => {
      const target = new THREE.Vector3(TV.x, tvY, TV.z);
      return { pos: target.clone().add(new THREE.Vector3(1.55, 0.05, 0)), target };
    },
  };

  const cam = { pos: new THREE.Vector3(), target: new THREE.Vector3() };
  let tween = null;
  let mode = 'overview';
  const pointer = new THREE.Vector2(); // -1..1
  const sway = new THREE.Vector2();

  // `to` pode ser função: o destino acompanha a janela e o giro enquanto a câmera anda.
  function animateTo(to, duration) {
    return new Promise((resolve) => {
      if (reduced || !duration) {
        tween = null;
        const d = to();
        cam.pos.copy(d.pos);
        cam.target.copy(d.target);
        return resolve();
      }
      tween = { from: { pos: cam.pos.clone(), target: cam.target.clone() }, to, start: performance.now(), duration, resolve };
    });
  }

  /* ---------- Qualidade automática ---------- */

  // A imagem nunca fica abaixo da nitidez normal da tela (1x): borrão é pior que perder um reflexo.
  // Com folga, desenha até maior que a tela e reduz, o que deixa tudo mais fino.
  const screenDpr = Math.max(1, devicePixelRatio);
  const LEVELS = [
    { dpr: Math.min(screenDpr * 1.5, 2), mirror: 1 },
    { dpr: Math.min(screenDpr, 2), mirror: 1 },
    { dpr: Math.min(screenDpr, 1.5), mirror: 0.6 },
    { dpr: Math.min(screenDpr, 1.25), mirror: 0 },
    { dpr: 1, mirror: 0 },
  ];
  let level = software ? LEVELS.length - 1 : strong ? 0 : 1;
  let mirrorTarget = null;
  const quality = { times: [], last: 0, calm: 0, raised: -1e9, patience: 4000 };

  function resize() {
    const w = stage.clientWidth || innerWidth;
    const h = stage.clientHeight || innerHeight;
    const q = LEVELS[level];
    renderer.setPixelRatio(q.dpr);
    renderer.setSize(w, h);
    css.setSize(w, h);
    renderer.getDrawingBufferSize(screen.value);
    dust.px.value = screen.value.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (!orbit.touched) orbit.zoom = orbit.zoomT = home().zoom; // quem já mexeu no zoom fica com o seu
    mirrorTarget?.dispose();
    mirrorTarget = null;
    if (q.mirror) {
      const s = (small ? 0.3 : 0.4) * q.mirror;
      mirrorTarget = new THREE.WebGLRenderTarget(Math.round(screen.value.x * s), Math.round(screen.value.y * s), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    }
    reflection.value = mirrorTarget?.texture ?? null;
    mirror.value = mirrorTarget ? 1 : 0;
    cssDirty = true;
    quality.times.length = 0;
  }
  let cssDirty = true;
  addEventListener('resize', resize);
  resize();

  function watchQuality(now) {
    const q = quality;
    if (document.hidden || now - born < 900) return void (q.times.length = 0, (q.last = now));
    q.times.push(now - q.last);
    q.last = now;
    if (q.times.length < 60 && q.times.reduce((a, b) => a + b, 0) < 1200) return;
    // mediana: um engasgo isolado (outra aba, um vídeo começando) não derruba a qualidade
    const ms = q.times.sort((a, b) => a - b)[q.times.length >> 1];
    q.times.length = 0;
    if (ms > 23 && level < LEVELS.length - 1) {
      if (now - q.raised < 6000) q.patience = Math.min(q.patience * 2, 120000); // subiu e não aguentou: demora mais pra tentar de novo
      level = Math.min(level + (ms > 60 ? 2 : 1), LEVELS.length - 1);
      q.calm = now;
      resize();
    } else if (ms > 19) q.calm = now;
    else if (level > (small ? 1 : 0) && !software && now - q.calm > q.patience) {
      level--;
      q.raised = q.calm = now;
      resize();
    }
  }

  /* ---------- Entrada: tudo apagado, e o quarto vai ligando ---------- */

  const turnOn = (...names) => names.forEach((n) => (state.on[n] = true));
  const extra = { reator: 0, ps: 0, tela: [0, 0, 0] };
  const extraTarget = { reator: 0, ps: 0, tela: [0, 0, 0] };
  const steps = [
    [0, () => turnOn('sol', 'amb')],
    [350, () => ((extraTarget.tela[0] = 1), turnOn('monitores'))],
    [600, () => (extraTarget.tela[2] = 1)],
    [800, () => (extraTarget.tela[1] = 1)],
    [1050, () => turnOn('pc')],
    [1450, () => (turnOn('tv'), tvEl.classList.add('is-on'), (extraTarget.ps = 1))],
    [1850, () => ((state.sweeping = true), turnOn('led1', 'led2'))],
    [2500, () => turnOn('globo')],
    [2800, () => turnOn('luminaria')],
    [3100, () => (extraTarget.reator = 1)],
  ];
  let introTimers = [];
  function powerUp(instant) {
    introTimers.forEach(clearTimeout);
    if (instant) {
      steps.forEach(([, f]) => f());
      state.ledSweep = 1.1;
      LIGHTS.forEach((k) => (state.level[k] = 1));
    } else introTimers = steps.map(([ms, f]) => setTimeout(f, ms));
  }
  const intro = () => ({ pos: new THREE.Vector3(2.55, 1.62, 2.35), target: new THREE.Vector3(1.05, 1.02, 0.35) });
  let introCamera = !reduced && !software; // no modo leve a câmera já começa no lugar; as luzes acendem do mesmo jeito
  const first = introCamera ? intro() : overview();
  cam.pos.copy(first.pos);
  cam.target.copy(first.target);
  function startIntro() {
    if (reduced) {
      powerUp(true);
      animateTo(overview, 0);
    } else {
      powerUp(false);
      // começa colada na mesa e vai se afastando enquanto as luzes acendem
      setTimeout(() => {
        if (introCamera && mode === 'overview' && !tween) animateTo(overview, 3000);
        introCamera = false;
      }, 900);
    }
    // O YouTube é a parte mais pesada da página: só entra depois que o quarto está pronto.
    setTimeout(startVideo, reduced ? 1500 : 4000);
  }

  /* ---------- Brincadeiras ---------- */

  function setTheme(i) {
    state.theme = (i + THEMES.length) % THEMES.length;
    state.ledSweep = reduced ? 1.1 : 0; // a cor nova corre pela fita
    state.sweeping = true;
    onEvent('led', THEMES[state.theme].id);
  }
  function toggleDay() {
    state.dayTarget = state.dayTarget ? 0 : 1;
    onEvent('janela', state.dayTarget ? 'dia' : 'noite');
  }
  // Reator: o quarto apaga, ele puxa a energia toda e religa tudo em vermelho e dourado (de novo: volta ao normal)
  const reactor = {
    busy: false,
    fire() {
      const stark = THEMES.findIndex((t) => t.id === 'stark');
      const next = state.theme === stark ? 0 : stark;
      if (reduced) return setTheme(next);
      reactor.busy = true;
      const off = ['globo', 'led1', 'led2', 'tv', 'pc', 'monitores', 'luminaria'].filter((k) => state.on[k]);
      const at = (ms, f) => setTimeout(f, ms);
      off.forEach((k, i) => at(i * 45, () => (state.on[k] = false)));
      extraTarget.tela = [0, 0, 0];
      extraTarget.ps = 0;
      tvEl.classList.remove('is-on');
      at(350, () => (extraTarget.reator = 5));
      at(1500, () => {
        extra.reator = 11;
        extraTarget.reator = 1.6;
        setTheme(next);
        ['led1', 'led2'].forEach((k) => off.includes(k) && (state.on[k] = true));
      });
      at(2000, () => {
        off.forEach((k) => (state.on[k] = true));
        extraTarget.tela = [1, 1, 1];
        extraTarget.ps = 1;
        tvEl.classList.add('is-on');
      });
      at(2600, () => {
        extraTarget.reator = 1;
        reactor.busy = false;
      });
    },
  };
  function playWith(id) {
    if (id === 'lampada') (state.on.globo = !state.on.globo), onEvent(id, state.on.globo);
    else if (id === 'luminaria') (state.on.luminaria = !state.on.luminaria), onEvent(id, state.on.luminaria);
    else if (id === 'janela') toggleDay();
    else if (id === 'led') setTheme(state.theme + 1);
    else if (id === 'reator') {
      if (reactor.busy) return;
      reactor.fire();
      onEvent('reator');
    } else if (id === 'cubo') {
      if (cube.play(reduced)) onEvent('cubo');
    }
  }

  /* ---------- Interação ---------- */

  const raycaster = new THREE.Raycaster();
  const canvas = renderer.domElement;
  let hovered = null;
  let highlighted = null;

  function pick(e) {
    const r = canvas.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    return raycaster.intersectObjects(solids)[0]?.object.userData.target ?? null;
  }
  function showTip(t, e) {
    if (!t) return void (tip.hidden = true);
    tip.textContent = labels()[t.id];
    tip.hidden = false;
    tip.style.transform = `translate(${Math.min(e.clientX + 16, innerWidth - tip.offsetWidth - 8)}px, ${e.clientY + 14}px)`;
  }

  // Arrastar gira o quarto; a roda (ou dois dedos) aproxima.
  const drags = new Map();
  let moved = 0;
  let pinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    drags.set(e.pointerId, [e.clientX, e.clientY]);
    if (drags.size === 1) moved = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    if (mode !== 'overview') return;
    const from = drags.get(e.pointerId);
    if (from) {
      const dx = e.clientX - from[0];
      const dy = e.clientY - from[1];
      drags.set(e.pointerId, [e.clientX, e.clientY]);
      moved += Math.abs(dx) + Math.abs(dy);
      if (drags.size === 2) {
        const [a, b] = [...drags.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) zoomBy(d / pinch);
        pinch = d;
      } else if (moved > 8) {
        orbit.azT = clamp(orbit.azT - dx * 0.0045, -0.62, 0.62);
        orbit.elT = clamp(orbit.elT + dy * 0.0035, 0.15 - home().el, 0.91 - home().el);
        canvas.style.cursor = 'grabbing';
        tip.hidden = true;
      }
      return;
    }
    if (e.pointerType === 'touch') return;
    hovered = pick(e);
    canvas.style.cursor = hovered ? 'pointer' : 'grab';
    showTip(hovered, e);
  });
  function release(e) {
    const mine = drags.delete(e.pointerId);
    pinch = 0;
    canvas.style.cursor = 'grab';
    if (!mine || e.type === 'pointercancel' || moved > 8 || mode !== 'overview') return;
    const t = pick(e);
    tip.hidden = true;
    if (!t) return;
    if (t.play) playWith(t.id);
    else onAction(t.id);
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => {
    hovered = null;
    tip.hidden = true;
  });
  canvas.addEventListener('wheel', (e) => {
    if (mode !== 'overview') return;
    e.preventDefault();
    zoomBy(Math.exp(-e.deltaY * 0.0012));
  }, { passive: false });

  /* ---------- Loop ---------- */

  let running = true;
  let last = performance.now();
  let termOffset = 0;
  let termTimer = 0;
  const tmp = new THREE.Color();
  const right = new THREE.Vector3();
  const lastCam = new THREE.Vector3();
  const lastTarget = new THREE.Vector3();
  const tvHues = ['#9db4ff', '#c9b0ff', '#8fd6ff', '#ffd0b0'].map((c) => new THREE.Color(c));

  function updateLights(dt, t) {
    state.day = damp(state.day, state.dayTarget, 2.2, dt);
    dayUniform.value = state.day;
    if (state.sweeping) state.ledSweep = Math.min(state.ledSweep + dt * 1.5, 1.1);
    const theme = THEMES[state.theme];
    state.led.forEach((c, i) => c.lerp(tmp.set(theme.led[i]), 1 - Math.exp(-4 * dt)));
    state.pcColor.setHSL((software ? Math.floor(t / 6) * 0.17 : t * 0.07) % 1, 0.95, 0.55);

    LIGHTS.forEach((k, i) => {
      const target = state.on[k] ? 1 : 0;
      state.level[k] = damp(state.level[k], target, k === 'sol' || k === 'amb' ? 1.6 : 7, dt);
      const c = raw[k];
      if (k === 'led1') c.copy(state.led[0]).multiplyScalar(1 - state.day * 0.72);
      else if (k === 'led2') c.copy(state.led[1]).multiplyScalar(1 - state.day * 0.72);
      else if (k === 'pc') c.copy(state.pcColor).multiplyScalar(1.5 - state.day * 0.7);
      else c.copy(NIGHT[k]).lerp(DAY[k], state.day);
      if (k === 'tv' && !software) {
        // o clarão da TV muda como se o vídeo trocasse de cena
        const s = t * 0.45;
        c.multiply(tmp.copy(tvHues[Math.floor(s) % 4]).lerp(tvHues[(Math.floor(s) + 1) % 4], clamp((s % 1) * 6, 0, 1))).multiplyScalar(1.15 + Math.sin(t * 7) * 0.08 + Math.sin(t * 2.3) * 0.12);
      }
      c.multiplyScalar(state.level[k]);
      lightUniform.value[i].set(c.r, c.g, c.b).multiplyScalar(max[k]);
    });
    cubeLight.update();

    extra.reator = damp(extra.reator, extraTarget.reator, 3, dt);
    extra.ps = damp(extra.ps, extraTarget.ps, 5, dt);
    raw.reator = (raw.reator ?? new THREE.Color()).set('#8fe3ff').multiplyScalar(extra.reator * (0.85 + 0.15 * Math.sin(t * 1.8)));
    reactorUniform.value.set(raw.reator.r, raw.reator.g, raw.reator.b).multiplyScalar(max.luminaria);
    raw.ps = (raw.ps ?? new THREE.Color()).set('#4aa3ff').multiplyScalar(extra.ps * (0.8 + 0.2 * Math.sin(t * 1.3)));
    for (const [key, list] of Object.entries(glowMaterials)) {
      for (const { m, gain } of list) {
        m.uniforms.cor.value.copy(raw[key]).multiplyScalar(gain);
        if (key.startsWith('led')) m.uniforms.avanco.value = state.ledSweep * 1.06;
      }
    }
    for (const h of halos) h.color.copy(raw[h.key]).multiplyScalar(h.gain);
    screens.forEach((s, i) => {
      extra.tela[i] = damp(extra.tela[i], extraTarget.tela[i], 9, dt);
      s.material.color.setScalar(extra.tela[i]);
    });
    keys.material.uniforms.forca.value = state.level.pc * (1 - state.day * 0.5);
    pc.update(dt, t, state.level.pc, reduced);
    tvMirror.material.color.copy(raw.tv).multiplyScalar(0.9);
    beam.copy(raw.sol).multiplyScalar(THREE.MathUtils.lerp(0.55, 0.16, state.day));
    dust.cor.value.copy(raw.globo).multiplyScalar(0.35).add(tmp.copy(raw.led1).multiplyScalar(0.25)).add(tmp.copy(raw.sol).multiplyScalar(0.3)).multiplyScalar(0.8);
    steam.material.uniforms.cor.value.copy(raw.monitores).multiplyScalar(0.35).add(tmp.copy(raw.luminaria).multiplyScalar(0.3)).add(tmp.copy(raw.amb).multiplyScalar(0.8));
  }

  // Sem placa: com ninguém mexendo e nada mudando, desenha poucas vezes por segundo e devolve o processador pra pessoa.
  let awake = 0;
  let drawn = 0;
  if (software) for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown']) addEventListener(type, () => (awake = performance.now()), { passive: true });

  function frame(now) {
    if (!running) return;
    if (software && !tween && !cube.busy && now - awake > 700 && now - drawn < 160) return void requestAnimationFrame(frame);
    drawn = now;
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    time.value += dt;
    const t = time.value;

    orbit.az = damp(orbit.az, orbit.azT, 7, dt);
    orbit.el = damp(orbit.el, orbit.elT, 7, dt);
    orbit.zoom = damp(orbit.zoom, orbit.zoomT, 7, dt);
    if (tween) {
      const k = Math.min((now - tween.start) / tween.duration, 1);
      const e = ease(k);
      const to = tween.to();
      cam.pos.lerpVectors(tween.from.pos, to.pos, e);
      cam.target.lerpVectors(tween.from.target, to.target, e);
      if (k === 1) {
        const done = tween.resolve;
        tween = null;
        done();
      }
    } else if (mode === 'overview' && !introCamera) {
      const o = overview();
      cam.pos.copy(o.pos);
      cam.target.copy(o.target);
    }
    // Balanço suave seguindo o mouse (só na vista geral)
    const free = mode === 'overview' && !reduced;
    sway.x = damp(sway.x, free ? pointer.x : 0, 3, dt);
    sway.y = damp(sway.y, free ? pointer.y : 0, 3, dt);
    right.subVectors(cam.target, cam.pos).cross(camera.up).normalize();
    camera.position.copy(cam.pos).addScaledVector(right, sway.x * 0.4);
    camera.position.y -= sway.y * 0.28;
    camera.lookAt(cam.target);
    camera.updateMatrixWorld();

    updateLights(dt, t);
    cube.update(dt, t, hovered?.id === 'cubo');
    blob.material.uniforms.forca.value = 0.78 - cube.lift * 1.6;
    setClock();

    termTimer += dt;
    if (termTimer > 0.9) {
      termTimer = 0;
      drawTerminal(terminal.ctx, terminal.canvas.width, terminal.canvas.height, ++termOffset);
      terminal.tex.needsUpdate = true;
    }

    for (const h of halos) {
      if (!h.face) continue;
      // sempre de frente e um pouco à frente da lâmpada, senão ela corta o próprio halo
      h.m.quaternion.copy(camera.quaternion);
      h.m.position.subVectors(camera.position, h.at).setLength(0.15).add(h.at);
    }
    steam.rotation.y = Math.atan2(camera.position.x - steam.position.x, camera.position.z - steam.position.z);
    for (const tg of targets) {
      if (!tg.mark) continue;
      const active = tg === hovered || tg.id === highlighted;
      if (!reduced) tg.mark.rotation.y += dt * (active ? 5 : 1.6);
      tg.mark.position.set(tg.at[0], tg.at[1] + (reduced ? 0 : Math.sin(t * 2.2 + tg.at[1] * 3) * 0.035), tg.at[2]);
      tg.size = damp(tg.size ?? 0, mode === 'overview' && !tween ? (active ? 1.5 : 1) : 0, 8, dt);
      tg.mark.scale.set(tg.size, tg.size * 1.8, tg.size);
      tg.mark.visible = tg.size > 0.01;
    }

    if (mixer && mixer(now)) awake = now;

    // Reflexo: o quarto de cabeça pra baixo, pequeno e borrado. O piso lê no mesmo ponto da tela.
    if (mirrorTarget) {
      world.scale.y = -1;
      floor.visible = false;
      tvMirror.visible = true;
      renderer.setRenderTarget(mirrorTarget);
      renderer.clear();
      renderer.render(world, camera);
      renderer.setRenderTarget(null);
      world.scale.y = 1;
      floor.visible = true;
      tvMirror.visible = false;
    }
    renderer.render(scene, camera);
    // O vídeo só precisa ser reposicionado quando a câmera anda.
    if (cssDirty || lastCam.distanceToSquared(camera.position) > 1e-8 || lastTarget.distanceToSquared(cam.target) > 1e-8) {
      css.render(cssScene, camera);
      lastCam.copy(camera.position);
      lastTarget.copy(cam.target);
      cssDirty = false;
    }
    watchQuality(now);
    requestAnimationFrame(frame);
  }
  // Compila os shaders antes do primeiro quadro, pra não travar na hora da entrada.
  await renderer.compileAsync(scene, camera).catch(() => {});
  const born = performance.now();
  last = born;
  startIntro();
  requestAnimationFrame(frame);

  return {
    async enter(view = 'pc') {
      mode = 'focus';
      tip.hidden = true;
      await animateTo(FOCUS[view], 1100);
      if (mode !== 'focus') return;
      running = false; // o quarto fica parado (e desfocado) atrás da janela
      video('pauseVideo');
    },
    exit() {
      mode = 'overview';
      powerUp(true);
      if (!running) {
        running = true;
        last = performance.now();
        requestAnimationFrame(frame);
      }
      video('playVideo');
      return animateTo(overview, 1100);
    },
    // Vai direto pra dentro do computador (link direto pra um arquivo, por exemplo).
    jumpIn() {
      mode = 'focus';
      powerUp(true);
      animateTo(FOCUS.pc, 0);
      setTimeout(() => mode === 'focus' && (running = false), 400);
    },
    highlight(id) {
      highlighted = id;
    },
    nextTheme: () => setTheme(state.theme + 1),
    toggleDay,
    // Usado pelos testes de desempenho.
    get stats() {
      return { level, dpr: LEVELS[level].dpr, mirror: Boolean(mirrorTarget) };
    },
  };
}

/* ---------- PC aquário ---------- */

function createPc(time) {
  const group = new THREE.Group();
  const W = 0.25, HH = 0.46, D = 0.44;
  const basic = () => new THREE.MeshBasicMaterial({ color: 0xffffff });
  const spots = [];
  for (let i = 0; i < 3; i++) spots.push({ p: [0.022, 0.034, -0.135 + i * 0.135], r: [-Math.PI / 2, 0, 0], hue: i * 0.1 }); // embaixo
  for (let i = 0; i < 3; i++) spots.push({ p: [0.022, 0.10 + i * 0.13, -D / 2 + 0.026], r: [0, 0, 0], hue: 0.35 + i * 0.1 }); // atrás
  const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(0.052, 0.0055, 8, 36), basic(), 6);
  const blade = new THREE.BufferGeometry();
  {
    const pos = [], index = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const at = (r, da) => [Math.cos(a + da) * r, Math.sin(a + da) * r, 0];
      const k = pos.length / 3;
      pos.push(...at(0.010, -0.3), ...at(0.010, 0.5), ...at(0.046, 0.62), ...at(0.046, 0.05));
      index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    blade.setIndex(index);
  }
  const bladeMaterial = basic();
  bladeMaterial.side = THREE.DoubleSide;
  const blades = new THREE.InstancedMesh(blade, bladeMaterial, 6);
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), basic(), 6);
  const m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  spots.forEach((f, i) => rings.setMatrixAt(i, m.compose(v.fromArray(f.p), q.setFromEuler(e.fromArray(f.r)), s)));
  const barSpots = [0, 1, 2, 3].map((i) => ({ p: [-W / 2 + 0.032, HH * 0.68 + 0.054, 0.045 + i * 0.013], s: [0.027, 0.010, 0.0075], hue: i * 0.06 }));
  barSpots.push({ p: [0.0065, HH * 0.42 + 0.004, -0.02], s: [0.003, 0.010, 0.28], hue: 0.2 }, { p: [-W / 2 + 0.051, HH * 0.68, -0.02], s: [0.003, 0.045, 0.045], hue: 0.5 });
  barSpots.forEach((b, i) => bars.setMatrixAt(i, m.compose(v.fromArray(b.p), q.identity(), s.fromArray(b.s))));
  s.set(1, 1, 1);
  const glassMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; void main() { float r = smoothstep(0.02, 0.0, abs(vUv.x + vUv.y * 0.55 - 0.95) - 0.10) * 0.10 + smoothstep(0.01, 0.0, abs(vUv.x + vUv.y * 0.55 - 0.72) - 0.02) * 0.06; gl_FragColor = vec4(vec3(0.75, 0.82, 1.0), r + 0.025);
        #include <colorspace_fragment>
    }`,
  });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.01, HH - 0.03), glassMaterial);
  front.position.set(0, HH / 2, D / 2 - 0.002);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(D - 0.01, HH - 0.03), glassMaterial);
  side.position.set(W / 2 - 0.002, HH / 2, 0);
  side.rotation.y = Math.PI / 2;
  front.renderOrder = side.renderOrder = 2;
  group.add(rings, blades, bars, front, side);

  let spin = 0, speed = 0;
  return {
    group,
    update(dt, t, power, reduced) {
      speed = damp(speed, power > 0.4 && !reduced ? 13 : 0, 0.8, dt);
      spin += speed * dt;
      spots.forEach((f, i) => {
        blades.setMatrixAt(i, m.compose(v.fromArray(f.p), q.setFromEuler(e.set(f.r[0], f.r[1], spin)), s));
        c.setHSL((t * 0.07 + f.hue) % 1, 1, 0.56).multiplyScalar(power);
        rings.setColorAt(i, c);
        blades.setColorAt(i, c.multiplyScalar(0.16));
      });
      barSpots.forEach((b, i) => bars.setColorAt(i, c.setHSL((t * 0.07 + b.hue) % 1, 1, 0.6).multiplyScalar(power)));
      blades.instanceMatrix.needsUpdate = rings.instanceColor.needsUpdate = blades.instanceColor.needsUpdate = bars.instanceColor.needsUpdate = true;
    },
  };
}

/* ---------- Cubo mágico: embaralha e se resolve sozinho ---------- */

function createCube(light, probe) {
  const S = 0.104; // tamanho de cada pecinha
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);
  const cells = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) cells.push(new THREE.Vector3(x, y, z));
  const g = new THREE.BoxGeometry(S * 0.985, S * 0.985, S * 0.985);
  g.setAttribute('casa', new THREE.InstancedBufferAttribute(new Float32Array(cells.flatMap((c) => c.toArray())), 3));
  const uniforms = { lados: light.sides, brilho: { value: 0 } };
  const mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `attribute vec3 casa; varying vec2 vUv; varying vec3 vN, vCor, vV; varying float vFora;
      void main() {
        vUv = uv * 2.0 - 1.0; float lado = dot(casa, normal); vFora = step(0.5, lado);
        // cores oficiais: branco em cima, amarelo embaixo, vermelho/laranja, azul/verde
        vCor = normal.y > 0.5 ? vec3(0.95) : normal.y < -0.5 ? vec3(0.95, 0.72, 0.02) : normal.x > 0.5 ? vec3(0.72, 0.03, 0.05) : normal.x < -0.5 ? vec3(0.95, 0.24, 0.02) : normal.z > 0.5 ? vec3(0.01, 0.42, 0.11) : vec3(0.01, 0.13, 0.62);
        mat4 m = modelMatrix * instanceMatrix; vN = normalize(mat3(m) * normal); vec4 w = m * vec4(position, 1.0); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `uniform float brilho; varying vec2 vUv; varying vec3 vN, vCor, vV; varying float vFora; ${probe}
      void main() {
        vec2 q = abs(vUv) - 0.62; float d = length(max(q, 0.0)) - 0.22, adesivo = smoothstep(0.03, -0.03, d) * vFora;
        vec3 n = normalize(vN), v = normalize(vV); vec3 base = mix(vec3(0.012), vCor, adesivo);
        float quina = smoothstep(1.0, 0.86, max(abs(vUv.x), abs(vUv.y)));
        vec3 c = base * (sonda(n) * mix(0.5, 1.0, quina) * 1.15 + 0.10 + brilho * 0.9) + sonda(reflect(-v, n)) * (0.02 + 0.10 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0));
        gl_FragColor = vec4(c, 1.0); ${OUT}
      }`,
  }), 26);
  mesh.frustumCulled = false;
  inner.add(mesh);

  const pos = cells.map((c) => c.clone());
  const rot = cells.map(() => new THREE.Quaternion());
  const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  let queue = [];
  let move = null;
  const api = { group, lift: 0 };

  function write() {
    cells.forEach((_, i) => {
      p.copy(pos[i]);
      q.copy(rot[i]);
      if (move?.time && Math.round(pos[i].getComponent(move.axis)) === move.layer) {
        const turn = new THREE.Quaternion().setFromAxisAngle(AXES[move.axis], move.dir * (Math.PI / 2) * ease(Math.min(move.k, 1)));
        p.applyQuaternion(turn);
        q.premultiply(turn);
      }
      mesh.setMatrixAt(i, m.compose(v.copy(p).multiplyScalar(S), q, one));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
  function commit({ axis, layer, dir }) {
    const turn = new THREE.Quaternion().setFromAxisAngle(AXES[axis], dir * (Math.PI / 2));
    cells.forEach((_, i) => {
      if (Math.round(pos[i].getComponent(axis)) !== layer) return;
      pos[i].applyQuaternion(turn).round();
      rot[i].premultiply(turn).normalize();
    });
  }
  write();

  // Embaralha 14 giros e resolve fazendo o caminho de volta. Devolve false se já estiver girando.
  api.play = (instant) => {
    if (move || queue.length) return false;
    const mix = [];
    while (mix.length < 14) {
      const n = { axis: Math.floor(Math.random() * 3), layer: Math.floor(Math.random() * 3) - 1, dir: Math.random() < 0.5 ? 1 : -1 };
      const prev = mix.at(-1);
      if (!prev || prev.axis !== n.axis) mix.push(n);
    }
    if (instant) return (uniforms.brilho.value = 0.6), true;
    queue = [...mix.map((n) => ({ ...n, time: 0.09 })), { wait: 0.35 }, ...mix.toReversed().map((n, i) => ({ ...n, dir: -n.dir, time: 0.24 - i * 0.009 })), { shine: true }];
    return true;
  };
  api.update = (dt, t, hover) => {
    const busy = (api.busy = Boolean(move || queue.length) || api.lift > 0.004);
    const turning = Boolean(move || queue.length);
    api.lift = damp(api.lift, turning ? 0.26 : hover ? 0.07 : 0, 6, dt);
    inner.position.y = api.lift + (turning ? Math.sin(t * 3) * 0.01 : 0);
    inner.rotation.y = turning ? inner.rotation.y + dt * 1.1 : damp(inner.rotation.y, Math.round(inner.rotation.y / (Math.PI / 2)) * (Math.PI / 2) + (hover ? 0.25 : 0), 5, dt);
    uniforms.brilho.value = damp(uniforms.brilho.value, 0, 1.6, dt);
    if (!move && queue.length) {
      move = queue.shift();
      move.k = 0;
      if (move.shine) (uniforms.brilho.value = 1.4), (move = null);
    }
    if (!move) return;
    move.k += dt / (move.time ?? move.wait);
    if (move.k >= 1) {
      if (move.time) commit(move);
      move = null;
    }
    write();
  };
  return api;
}
