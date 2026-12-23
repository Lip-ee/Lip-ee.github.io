// As duas músicas do jogo, escritas para ele e tocadas aqui, nota por nota:
//   a valsa da caixinha, que toca quando a energia acaba (cada nota imita a lâmina de metal, e a corda vai acabando);
//   o "Xote do Vagalume", do trio da casa, com notas gravadas de sopro de palheta, triângulo e bumbo.

import { gravacoes, placa } from './sons.js';

// ---------- caixinha de música ----------
// Valsa em ré menor. [nota MIDI, tempos]
const VALSA = [[69, 1], [74, 1], [72, 1], [70, 2], [67, 1], [69, 1], [65, 1], [62, 1], [64, 3], [67, 1], [70, 1], [69, 1], [65, 2], [62, 1], [61, 1], [64, 1], [69, 1], [62, 3],
  [77, 1], [76, 1], [74, 1], [72, 2], [69, 1], [70, 1], [74, 1], [70, 1], [69, 3], [67, 1], [65, 1], [64, 1], [62, 1], [58, 1], [64, 1], [61, 2], [57, 1], [62, 3]];
const ACORDES = [[50, 57, 65], [55, 58, 62], [50, 57, 65], [45, 57, 61], [55, 58, 62], [50, 57, 65], [45, 57, 61], [50, 57, 65],
  [50, 57, 65], [53, 57, 60], [55, 58, 62], [50, 57, 65], [55, 58, 62], [46, 58, 62], [45, 57, 61], [50, 57, 65]];
const laminas = {};

function lamina(ctx, midi) {
  if (laminas[midi]) return laminas[midi];
  const taxa = ctx.sampleRate, f = 440 * 2 ** ((midi + 12 - 69) / 12) * (1 + (Math.random() - 0.5) * 0.006), n = Math.floor(taxa * 2.6), b = ctx.createBuffer(1, n, taxa), d = b.getChannelData(0);
  // modos de uma lâmina presa numa ponta, mais o batimento do pente vizinho
  const modos = [[1, 0.5, 2.1], [1.0035, 0.22, 1.7], [2.01, 0.07, 3.6], [6.27, 0.16, 9], [17.55, 0.05, 30]];
  for (const [r, forca, cai] of modos) { if (f * r > 19000) continue; const w = 2 * Math.PI * f * r / taxa; for (let i = 0; i < n; i++) d[i] += Math.sin(w * i) * forca * Math.exp(-cai * i / taxa); }
  const pino = Math.round(taxa * 0.016);
  let s = 0;
  for (let i = 0; i < pino; i++) { s += ((Math.random() * 2 - 1) - s) * 0.4; d[i] += s * 0.3 * Math.exp(-i / (pino * 0.19)); }   // o pino raspando
  const sobe = Math.round(taxa * 0.0014), desce = Math.round(taxa * 0.045);
  for (let i = 0; i < sobe; i++) d[i] *= i / sobe;
  for (let i = 0; i < desce; i++) d[n - 1 - i] *= i / desce;
  return (laminas[midi] = b);
}

let caixa = null;
export function tocaCaixinha() {
  const p = placa();
  if (!p || caixa) return;
  const { ctx, geral, eco } = p, saida = ctx.createGain(), f = ctx.createBiquadFilter(), lado = ctx.createStereoPanner(), manda = ctx.createGain();
  saida.gain.value = 0.42; f.type = 'lowpass'; f.frequency.value = 5200; lado.pan.value = -0.45; manda.gain.value = 0.55;
  saida.connect(f).connect(lado).connect(geral); lado.connect(manda).connect(eco);
  const notas = [];
  let t = 0;
  for (const [m, dur] of VALSA) { notas.push([t, m, 1]); t += dur; }
  ACORDES.forEach((ac, k) => ac.forEach((m, j) => notas.push([k * 3 + j, m, j ? 0.3 : 0.5])));
  notas.sort((a, b) => a[0] - b[0]);
  const c = caixa = { saida, ctx, quando: ctx.currentTime + 0.1, i: 0, dt: 0.5, relogio: 0 };
  const agenda = () => {
    while (c.quando < ctx.currentTime + 0.6) {
      const [em, m, v] = notas[c.i % notas.length], prox = notas[(c.i + 1) % notas.length][0], salto = prox >= em ? prox - em : 48 - em;
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = lamina(ctx, m); g.gain.value = v * (0.75 + Math.random() * 0.3);
      s.connect(g).connect(saida); s.start(c.quando + Math.random() * 0.018);
      c.quando += salto * c.dt; c.dt *= 1 + salto * 0.004; c.i++;       // a corda acabando: cada vez mais devagar
    }
  };
  agenda();
  c.relogio = setInterval(agenda, 200);
}
export function paraCaixinha() {
  if (!caixa) return;
  clearInterval(caixa.relogio); caixa.saida.gain.setTargetAtTime(0, caixa.ctx.currentTime, 0.06); caixa = null;
}

// ---------- Xote do Vagalume ----------
// Lá menor, dois por quatro. Cada letra vale meia batida: [nota, meias batidas]
const A = [[76, 2], [72, 1], [74, 1], [76, 2], [69, 2], [77, 2], [76, 1], [74, 1], [76, 4], [74, 2], [71, 1], [72, 1], [74, 2], [67, 2], [72, 1], [71, 1], [69, 1], [68, 1], [69, 4]];
const B = [[81, 2], [79, 1], [77, 1], [79, 2], [76, 2], [77, 2], [76, 1], [74, 1], [76, 2], [72, 2], [74, 1], [76, 1], [77, 1], [74, 1], [72, 2], [76, 2], [71, 1], [72, 1], [74, 1], [68, 1], [69, 4]];
const BAIXO_A = [45, 45, 50, 45, 43, 43, 40, 45], BAIXO_B = [41, 48, 50, 45, 50, 45, 40, 45];
const CIFRA = { 45: [60, 64], 50: [62, 65], 43: [59, 62], 40: [56, 64], 41: [60, 65], 48: [60, 67] };

// modo: 'festa' (o trio inteiro), 'radio' (longe, num alto-falante pequeno), 'titulo' (só a sanfona, devagar e falhando)
const MODOS = {
  festa: { batida: 0.30, vol: 0.5, falha: 0, bateria: 1, grave: 90, agudo: 9000, eco: 0.35 },
  radio: { batida: 0.33, vol: 0.34, falha: 0.02, bateria: 0.8, grave: 480, agudo: 2600, eco: 0.05 },
  titulo: { batida: 0.56, vol: 0.30, falha: 0.13, bateria: 0.12, grave: 160, agudo: 3200, eco: 0.8 },
};
const NOTAS = [48, 55, 60, 67, 72, 79, 84];
let banda = null;

export function tocaXote(modo, { em = 0.6 } = {}) {
  const p = placa();
  if (!p) return;
  if (banda?.modo === modo) return;
  paraXote();
  const { ctx, geral, eco } = p, m = MODOS[modo], saida = ctx.createGain(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), manda = ctx.createGain();
  hp.type = 'highpass'; hp.frequency.value = m.grave; lp.type = 'lowpass'; lp.frequency.value = m.agudo; manda.gain.value = m.eco;
  saida.gain.value = 0; saida.gain.setTargetAtTime(m.vol, ctx.currentTime, em);
  saida.connect(hp).connect(lp).connect(geral); lp.connect(manda).connect(eco);
  const b = banda = { modo, saida, ctx, relogio: 0, quando: ctx.currentTime + 0.15, meia: 0 };

  const som = (nome, quando, vol, taxa = 1, dura = 0) => {
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = gravacoes[nome]; s.playbackRate.value = taxa; g.gain.value = vol;
    if (dura) { g.gain.setValueAtTime(0, quando); g.gain.linearRampToValueAtTime(vol, quando + 0.025); g.gain.setValueAtTime(vol, quando + dura * 0.86); g.gain.linearRampToValueAtTime(0, quando + dura); }
    s.connect(g).connect(saida); s.start(quando); if (dura) s.stop(quando + dura + 0.05);
  };
  const sopro = (midi, quando, vol, dura) => { const n = NOTAS.reduce((a, c) => (Math.abs(c - midi) < Math.abs(a - midi) ? c : a)); som('nota_sanfona_' + n, quando, vol, 2 ** ((midi - n) / 12) * (1 + (Math.random() - 0.5) * 0.004), dura); };

  // a melodia vira uma lista de { meia batida: [nota, duração] }: parte A duas vezes, B uma, A uma
  const melodia = {}; let t = 0;
  for (const parte of [A, A, B, A]) for (const [n, d] of parte) { melodia[t] = [n, d]; t += d; }
  const total = t, baixos = [...BAIXO_A, ...BAIXO_A, ...BAIXO_B, ...BAIXO_A];

  const agenda = () => {
    while (b.quando < ctx.currentTime + 0.7) {
      const i = b.meia % total, q = b.quando, dt = m.batida, bx = baixos[Math.floor(i / 4)], falhou = Math.random() < m.falha;
      const nota = melodia[i];
      if (nota && !falhou) sopro(nota[0], q, 0.55, nota[1] * dt * 0.94);
      if (i % 4 === 0) sopro(bx + 12, q, 0.30, dt * 1.7);
      if (i % 4 === 2 || (i % 4 === 3 && modo !== 'titulo')) for (const n of CIFRA[bx]) sopro(n, q, 0.16, dt * 0.7);
      if (m.bateria > 0.3) {
        if (i % 4 === 0 || i % 8 === 3) som('zabumba_grave', q, 0.7 * m.bateria);
        if (i % 4 === 2) som('zabumba_estalo', q, 0.3 * m.bateria);
        for (const [k, nome, v] of [[0, 'triangulo_fechado', 0.16], [0.5, 'triangulo_fechado', 0.1]]) som(i % 2 && k ? 'triangulo_aberto' : nome, q + k * dt, v * m.bateria);
      } else if (i % 16 === 14) som('triangulo_aberto', q, 0.22);
      b.quando += dt * (falhou ? 1.6 : 1); b.meia++;
    }
  };
  agenda(); b.relogio = setInterval(agenda, 200);
}
export function paraXote(em = 0.12) {
  if (!banda) return;
  clearInterval(banda.relogio); const { saida, ctx } = banda; saida.gain.cancelScheduledValues(ctx.currentTime); saida.gain.setTargetAtTime(0, ctx.currentTime, em); setTimeout(() => saida.disconnect(), 3000); banda = null;
}
export const tocando = () => banda?.modo || null;
