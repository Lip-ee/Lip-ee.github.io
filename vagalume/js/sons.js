// O som do jogo. Tudo em som/ é gravação de banco livre (ver CREDITOS.md).
// Cada barulho tem um lugar em volta do vigia: quando a cabeça gira, o som gira junto (de fone, dá para saber de onde veio).

const varias = (nome, n) => Array.from({ length: n }, (_, k) => nome + (k + 1));
const ARQUIVOS = ['ventilador', 'reator', 'fundo', 'noite', 'chuvisco', 'batidas', 'botao', 'carimbo', 'clique', 'galo', 'lingua', 'luz_desliga', 'luz_liga', 'monitor_desce', 'monitor_sobe',
  'panela1', 'panela2', 'porta_abre', 'porta_fecha', 'rangido1', 'rangido2', 'respira', 'sino',
  'amb_palco', 'amb_salao', 'amb_deposito', 'amb_banheiros', 'amb_cozinha', 'amb_corredor', 'amb_teatrinho', 'amb_rua', 'amb_chuva', 'tensao', 'fita',
  ...['urso', 'coelho', 'galinha', 'celeste'].flatMap((q) => varias('passo_' + q, 3)), 'corrida_celeste', 'susto_urso', 'susto_coelho', 'susto_galinha', 'susto_celeste',
  ...varias('longe_triangulo', 2), ...varias('longe_sanfona', 3), ...varias('longe_zabumba', 2), 'cadeira', 'pratos', 'copo', 'cano', 'telefone', 'cachorro', 'trovao', 'caminhao', 'rojao', 'criancas',
  ...varias('madeira', 3), ...varias('cabo', 2), ...varias('servo', 2), 'respiro_perto', ...varias('papel', 2), 'caneta', 'ponto', 'fita_liga', 'fita_desliga', 'chave', 'enrolar', 'onibus', 'lampada', 'porta_cano',
  ...[48, 55, 60, 67, 72, 79, 84].map((n) => 'nota_sanfona_' + n), 'triangulo_aberto', 'triangulo_fechado', 'zabumba_grave', 'zabumba_estalo'];

export const gravacoes = {};
export const totalDeSons = ARQUIVOS.length;
let ctx = null, geral, eco, teto, mudo = false, volume = 0.9;
const lacos = {};

export async function carregaSons(avanca) {
  const leitor = new OfflineAudioContext(2, 44100, 44100);   // decodifica sem precisar do clique do jogador
  const fila = [...ARQUIVOS];
  await Promise.all([1, 2, 3, 4, 5, 6].map(async () => {
    while (fila.length) {
      const nome = fila.shift(), r = await fetch(`som/${nome}.ogg`);
      if (!r.ok) throw new Error(`Falta som/${nome}.ogg`);
      gravacoes[nome] = await leitor.decodeAudioData(await r.arrayBuffer()); avanca();
    }
  }));
}

// O navegador só libera som depois do primeiro clique. Sem som o jogo continua: nada aqui pode travar o clique.
export function acorda() {
  if (ctx) { if (ctx.state === 'suspended' && !parado) ctx.resume(); return; }
  try {
    const novo = new AudioContext();
    geral = novo.createGain(); geral.gain.value = mudo ? 0 : volume;
    const limite = novo.createDynamicsCompressor();
    limite.threshold.value = -8; limite.ratio.value = 12; limite.attack.value = 0.002; limite.release.value = 0.2;
    const metade = novo.createGain(); metade.gain.value = 0.5;                  // a curva do teto só aceita de -1 a 1
    teto = novo.createWaveShaper(); teto.curve = curvaDoTeto();
    geral.connect(limite).connect(metade).connect(teto).connect(novo.destination);
    eco = novo.createConvolver(); eco.buffer = corredorVazio(novo); eco.connect(geral);
    ctx = novo;
  } catch (e) { console.error('som:', e); }
}
export const placa = () => (ctx ? { ctx, geral, eco, teto } : null);

// O limitador demora 2 milésimos para agir, e a batida do passo e do susto passa antes disso. Aqui ela encosta no teto macio em vez de rachar.
// Até 0.6 o som sai igual; dali em diante vai sendo segurado e nunca chega a 1.
function curvaDoTeto() {
  return Float32Array.from({ length: 4097 }, (_, i) => {
    const x = (i / 2048 - 1) * 2, v = Math.abs(x);
    return v < 0.6 ? x : Math.sign(x) * (0.6 + 0.37 * Math.tanh((v - 0.6) / 0.37));
  });
}

const acerta = () => { if (ctx) geral.gain.setTargetAtTime(mudo ? 0 : volume, ctx.currentTime, 0.05); };
export function alternaMudo() { mudo = !mudo; acerta(); return mudo; }
export function poeVolume(v) { volume = v; mudo = false; acerta(); }          // de 0 a 1

let parado = false;
export function pausa(sim) { parado = sim; if (ctx) { if (sim) ctx.suspend(); else ctx.resume(); } }

// Resposta de um corredor comprido de azulejo: batidas soltas no começo, cauda que vai ficando abafada.
// Tem que ser feita na taxa do aparelho (44100, 48000, 96000...): o eco não aceita outra.
function corredorVazio(ctx) {
  const taxa = ctx.sampleRate, n = Math.round(taxa * 2.4), b = ctx.createBuffer(2, n, taxa), passo = 44100 / taxa;
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let grave = 0;
    for (let i = 0; i < n; i++) {
      const t = i / taxa, abafa = 1 - (1 - (0.55 * Math.exp(-t * 2.2) + 0.035)) ** passo;
      grave += ((Math.random() * 2 - 1) - grave) * abafa;
      d[i] = grave * Math.exp(-t * 2.6) * Math.min(1, t * 60) * 0.5;
    }
    for (let k = 0; k < 9; k++) { const i = Math.floor((0.011 + k * k * 0.0021 + Math.random() * 0.004) * taxa); d[i] += (k % 2 ? -1 : 1) * 0.5 / (k + 1); }
  }
  return b;
}

// ---------- onde o som está ----------
// pan: -1 é a porta da esquerda, 0 o guichê em frente, 1 a porta da direita
// Passo é grave, e som grave quase não muda de um ouvido para o outro. Por isso o ouvido de longe ainda perde um tanto (a "sombra" da cabeça).
const SOMBRA = 0.72, laterais = new Set();
let olhando = 0;
const sombra = (l) => SOMBRA * Math.sin(l.onde - olhando);
function poeNoLugar(fonte, fim, pan) {
  const p = ctx.createPanner(), l = ctx.createStereoPanner(), a = pan * 1.5;
  p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0;
  p.channelCount = 1; p.channelCountMode = 'explicit';     // um canal só: quem decide o lado é o lugar, não a gravação
  p.positionX.value = Math.sin(a) * 2; p.positionY.value = 0; p.positionZ.value = -Math.cos(a) * 2;
  l.onde = a; l.pan.value = sombra(l); laterais.add(l); fonte.onended = () => laterais.delete(l);
  return fim.connect(p).connect(l);
}
export function vira(giro) {
  olhando = giro;
  if (!ctx) return;
  for (const l of laterais) l.pan.setTargetAtTime(sombra(l), ctx.currentTime, 0.03);
  const o = ctx.listener;
  if (o.forwardX) { o.forwardX.setTargetAtTime(Math.sin(giro), ctx.currentTime, 0.03); o.forwardZ.setTargetAtTime(-Math.cos(giro), ctx.currentTime, 0.03); } else o.setOrientation(Math.sin(giro), 0, -Math.cos(giro), 0, 1, 0);
}

// vol: volume; pan: onde; taxa: velocidade; eco: quanto vai para o corredor;
// abafa: corta acima desta frequência (som atrás de parede); de/dura: trecho da gravação
const NADA = { para() {} };
export function toca(nome, { vol = 1, pan = 0, taxa = 1, eco: e = 0, abafa = 0, de = 0, dura, espera = 0 } = {}) {
  if (!ctx || parado) return NADA;
  const fonte = ctx.createBufferSource(), ganho = ctx.createGain(), t = ctx.currentTime + espera;
  fonte.buffer = gravacoes[nome]; fonte.playbackRate.value = taxa; ganho.gain.value = vol;
  let fim = fonte;
  if (abafa) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = abafa; fim = fonte.connect(f); }
  fim = fim.connect(ganho); if (pan) fim = poeNoLugar(fonte, fim, pan);
  fim.connect(geral);
  if (e) { const manda = ctx.createGain(); manda.gain.value = e; fim.connect(manda).connect(eco); }
  if (dura) { ganho.gain.setValueAtTime(vol, t + Math.max(0, dura - 0.15)); ganho.gain.linearRampToValueAtTime(0, t + dura); }
  fonte.start(t, de, dura ? dura * taxa : undefined);
  return { para(em = 0.05) { ganho.gain.cancelScheduledValues(ctx.currentTime); ganho.gain.setTargetAtTime(0, ctx.currentTime, em); fonte.stop(ctx.currentTime + em * 6); } };
}
export const umDe = (nome, n) => nome + (1 + Math.floor(Math.random() * n));

// Passos de alguém: n passadas indo de um ponto ao outro. Cada bicho pisa do seu jeito.
const PISA = { urso: [0.74, 0.05, 1.25], coelho: [0.52, 0.16, 1], galinha: [0.25, 0.07, 1.6], celeste: [0.17, 0.06, 0.95] };
export function passos(quem, n, [pan0, vol0], [pan1, vol1], { espera = 0 } = {}) {
  const [ritmo, manca, forca] = PISA[quem];
  let t = espera;
  for (let i = 0; i < n; i++) {
    const k = n > 1 ? i / (n - 1) : 1, v = vol0 + (vol1 - vol0) * k;
    toca(umDe('passo_' + quem, 3), { vol: v * forca * (0.8 + Math.random() * 0.35), pan: pan0 + (pan1 - pan0) * k, taxa: 0.92 + Math.random() * 0.14, eco: 0.75 - v * 0.35, abafa: 420 + v * v * 7500, espera: t });
    t += ritmo * (0.92 + Math.random() * 0.16) + (i % 2 ? manca : 0);          // cada um manca um pouco
  }
  return t;
}

// Som contínuo. Chamar de novo com o mesmo nome só muda o volume. arquivo: quando o nome do laço não é o da gravação.
export function laco(nome, vol, { em = 0.4, taxa = 1, pan = 0, abafa = 0, arquivo = nome } = {}) {
  if (!ctx) return;
  let l = lacos[nome];
  if (!l) {
    if (vol === 0) return;
    const fonte = ctx.createBufferSource(), ganho = ctx.createGain();
    fonte.buffer = gravacoes[arquivo]; fonte.loop = true; fonte.playbackRate.value = taxa; ganho.gain.value = 0;
    let fim = fonte;
    if (abafa) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = abafa; fim = fim.connect(f); }
    fim = fim.connect(ganho); if (pan) fim = poeNoLugar(fonte, fim, pan);
    fim.connect(geral); fonte.start(0, Math.random() * fonte.buffer.duration);
    l = lacos[nome] = { fonte, ganho, vol: 0, taxa };
  }
  if (l.vol !== vol) { l.vol = vol; l.ganho.gain.cancelScheduledValues(ctx.currentTime); l.ganho.gain.setTargetAtTime(vol, ctx.currentTime, em); }
  if (l.taxa !== taxa) { l.taxa = taxa; l.fonte.playbackRate.setTargetAtTime(taxa, ctx.currentTime, em); }
}

export function calaTudo(em = 0.15) { for (const nome of Object.keys(lacos)) laco(nome, 0, { em }); }

// Motor perdendo a força quando a energia acaba
export function motoresParam() {
  for (const nome of ['ventilador', 'reator']) laco(nome, 0, { em: nome === 'reator' ? 0.02 : 0.9, taxa: 0.12 });
}
