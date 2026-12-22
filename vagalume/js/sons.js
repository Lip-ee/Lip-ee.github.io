// Os sons. Tudo em som/ é gravação de banco livre (ver CREDITOS.md). A caixinha de música é a única
// coisa tocada aqui dentro: cada nota imita a lâmina de metal, com o estalo do pino, e a corda vai acabando.

const ARQUIVOS = ['ventilador', 'reator', 'fundo', 'noite', 'chuvisco', 'batidas', 'botao', 'carimbo', 'clique', 'corrida',
  'galo', 'grito_coelho', 'grito_galinha', 'grito_raposa', 'grito_urso', 'lingua', 'luz_desliga', 'luz_liga', 'monitor_desce',
  'monitor_sobe', 'panela1', 'panela2', 'passos', 'porta_abre', 'porta_fecha', 'rangido1', 'rangido2', 'respira', 'risada', 'sino'];

const TAXA = 44100;
const gravacoes = {};
let ctx = null, geral, eco, mudo = false;
const lacos = {};

export async function carregaSons(avanca) {
  const leitor = new OfflineAudioContext(2, TAXA, TAXA);   // decodifica sem precisar do clique do jogador
  await Promise.all(ARQUIVOS.map(async (nome) => {
    const r = await fetch(`som/${nome}.ogg`);
    gravacoes[nome] = await leitor.decodeAudioData(await r.arrayBuffer());
    avanca();
  }));
}

// O navegador só libera som depois do primeiro clique
export function acorda() {
  if (ctx) return;
  ctx = new AudioContext();
  geral = ctx.createGain();
  geral.gain.value = mudo ? 0 : 0.9;
  const limite = ctx.createDynamicsCompressor();
  limite.threshold.value = -8; limite.ratio.value = 12; limite.attack.value = 0.002; limite.release.value = 0.2;
  geral.connect(limite).connect(ctx.destination);
  eco = ctx.createConvolver();
  eco.buffer = corredorVazio();
  eco.connect(geral);
}

export function alternaMudo() {
  mudo = !mudo;
  if (ctx) geral.gain.setTargetAtTime(mudo ? 0 : 0.9, ctx.currentTime, 0.05);
  return mudo;
}

// Resposta de um corredor comprido de azulejo: batidas soltas no começo, cauda que vai ficando abafada
function corredorVazio() {
  const taxa = ctx.sampleRate, n = taxa * 2.4, b = ctx.createBuffer(2, n, taxa);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let grave = 0;
    for (let i = 0; i < n; i++) {
      const t = i / taxa, abafa = 0.55 * Math.exp(-t * 2.2) + 0.035;
      grave += ((Math.random() * 2 - 1) - grave) * abafa;
      d[i] = grave * Math.exp(-t * 2.6) * Math.min(1, t * 60) * 0.5;
    }
    for (let k = 0; k < 9; k++) { const i = Math.floor((0.011 + k * k * 0.0021 + Math.random() * 0.004) * taxa); d[i] += (k % 2 ? -1 : 1) * 0.5 / (k + 1); }
  }
  return b;
}

// vol: volume; pan: -1 esquerda a 1 direita; taxa: velocidade; eco: quanto vai para o corredor;
// abafa: corta acima desta frequência (som atrás de parede); de/dura: trecho da gravação
export function toca(nome, { vol = 1, pan = 0, taxa = 1, eco: e = 0, abafa = 0, de = 0, dura, espera = 0 } = {}) {
  if (!ctx) return { para() {} };
  const fonte = ctx.createBufferSource(), ganho = ctx.createGain(), lado = ctx.createStereoPanner(), t = ctx.currentTime + espera;
  fonte.buffer = gravacoes[nome];
  fonte.playbackRate.value = taxa;
  ganho.gain.value = vol;
  lado.pan.value = pan;
  let fim = fonte;
  if (abafa) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = abafa; fim = fonte.connect(f); }
  fim.connect(ganho).connect(lado).connect(geral);
  if (e) { const manda = ctx.createGain(); manda.gain.value = e; lado.connect(manda).connect(eco); }
  if (dura) { ganho.gain.setValueAtTime(vol, t + Math.max(0, dura - 0.15)); ganho.gain.linearRampToValueAtTime(0, t + dura); }
  fonte.start(t, de, dura ? dura * taxa : undefined);
  return { para(em = 0.05) { ganho.gain.setTargetAtTime(0, ctx.currentTime, em); fonte.stop(ctx.currentTime + em * 6); } };
}

// Som contínuo. Chamar de novo com o mesmo nome só muda o volume.
export function laco(nome, vol, { em = 0.4, taxa = 1 } = {}) {
  if (!ctx) return;
  let l = lacos[nome];
  if (!l) {
    if (vol === 0) return;
    const fonte = ctx.createBufferSource(), ganho = ctx.createGain();
    fonte.buffer = gravacoes[nome]; fonte.loop = true; fonte.playbackRate.value = taxa; ganho.gain.value = 0;
    fonte.connect(ganho).connect(geral); fonte.start(0, Math.random() * fonte.buffer.duration);
    l = lacos[nome] = { fonte, ganho, vol: 0, taxa };
  }
  if (l.vol !== vol) { l.vol = vol; l.ganho.gain.cancelScheduledValues(ctx.currentTime); l.ganho.gain.setTargetAtTime(vol, ctx.currentTime, em); }
  if (l.taxa !== taxa) { l.taxa = taxa; l.fonte.playbackRate.setTargetAtTime(taxa, ctx.currentTime, em); }
}

export function calaTudo(em = 0.15) { for (const nome of Object.keys(lacos)) laco(nome, 0, { em }); paraCaixinha(); }

// Motor perdendo a força quando a energia acaba
export function motoresParam() {
  for (const nome of ['ventilador', 'reator']) laco(nome, 0, { em: nome === 'reator' ? 0.02 : 0.9, taxa: 0.12 });
  laco('fundo', 0.12, { em: 1.5 });
}

// ---------- caixinha de música ----------
// Valsa em ré menor escrita para este jogo. [nota MIDI, tempos]
const VALSA = [[69, 1], [74, 1], [72, 1], [70, 2], [67, 1], [69, 1], [65, 1], [62, 1], [64, 3], [67, 1], [70, 1], [69, 1], [65, 2], [62, 1], [61, 1], [64, 1], [69, 1], [62, 3],
  [77, 1], [76, 1], [74, 1], [72, 2], [69, 1], [70, 1], [74, 1], [70, 1], [69, 3], [67, 1], [65, 1], [64, 1], [62, 1], [58, 1], [64, 1], [61, 2], [57, 1], [62, 3]];
const ACORDES = [[50, 57, 65], [55, 58, 62], [50, 57, 65], [45, 57, 61], [55, 58, 62], [50, 57, 65], [45, 57, 61], [50, 57, 65],
  [50, 57, 65], [53, 57, 60], [55, 58, 62], [50, 57, 65], [55, 58, 62], [46, 58, 62], [45, 57, 61], [50, 57, 65]];
const laminas = {};

function lamina(midi) {
  if (laminas[midi]) return laminas[midi];
  const f = 440 * 2 ** ((midi + 12 - 69) / 12) * (1 + (Math.random() - 0.5) * 0.006), n = Math.floor(TAXA * 2.6), b = ctx.createBuffer(1, n, TAXA), d = b.getChannelData(0);
  // modos de uma lâmina presa numa ponta, mais o batimento do pente vizinho
  const modos = [[1, 0.5, 2.1], [1.0035, 0.22, 1.7], [2.01, 0.07, 3.6], [6.27, 0.16, 9], [17.55, 0.05, 30]];
  for (const [r, forca, cai] of modos) { if (f * r > 19000) continue; const w = 2 * Math.PI * f * r / TAXA; for (let i = 0; i < n; i++) d[i] += Math.sin(w * i) * forca * Math.exp(-cai * i / TAXA); }
  let s = 0;
  for (let i = 0; i < 700; i++) { s += ((Math.random() * 2 - 1) - s) * 0.4; d[i] += s * 0.3 * Math.exp(-i / 130); }   // o pino raspando
  for (let i = 0; i < 60; i++) d[i] *= i / 60;
  for (let i = 0; i < 2000; i++) d[n - 1 - i] *= i / 2000;
  return (laminas[midi] = b);
}

let caixa = null;
export function tocaCaixinha() {
  if (!ctx || caixa) return;
  const saida = ctx.createGain(), f = ctx.createBiquadFilter(), lado = ctx.createStereoPanner(), manda = ctx.createGain();
  saida.gain.value = 0.42; f.type = 'lowpass'; f.frequency.value = 5200; lado.pan.value = -0.45; manda.gain.value = 0.55;
  saida.connect(f).connect(lado).connect(geral); lado.connect(manda).connect(eco);
  const notas = [];
  let t = 0;
  for (const [m, dur] of VALSA) { notas.push([t, m, 1]); t += dur; }
  ACORDES.forEach((ac, k) => ac.forEach((m, j) => notas.push([k * 3 + j, m, j ? 0.3 : 0.5])));
  notas.sort((a, b) => a[0] - b[0]);
  const c = caixa = { saida, quando: ctx.currentTime + 0.1, i: 0, tempo: 0, dt: 0.5, relogio: 0 };
  const agenda = () => {
    while (c.quando < ctx.currentTime + 0.6) {
      const [em, m, v] = notas[c.i % notas.length], prox = notas[(c.i + 1) % notas.length][0], salto = prox >= em ? prox - em : 48 - em;
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = lamina(m); g.gain.value = v * (0.75 + Math.random() * 0.3);
      s.connect(g).connect(saida); s.start(c.quando + Math.random() * 0.018);
      c.quando += salto * c.dt; c.dt *= 1 + salto * 0.004; c.i++;       // a corda acabando: cada vez mais devagar
    }
  };
  agenda();
  c.relogio = setInterval(agenda, 200);
}

export function paraCaixinha() {
  if (!caixa) return;
  clearInterval(caixa.relogio);
  caixa.saida.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
  caixa = null;
}
