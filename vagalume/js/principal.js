// Começo de tudo: carrega, escuta mouse e teclado e passa de uma tela para a outra.
// As regras da noite estão em noite.js; a dos animatrônicos, em animatronicos.js.

import { CAMERAS } from './regras.js';
import { Noite } from './noite.js';
import { Sala } from './sala.js';
import { noTubo } from './tela.js';
import { carregaImagens, totalDeImagens, tela, textura, SUSTO_QUADROS } from './imagens.js';
import { desenhaMonitor, cameraNoPonto } from './monitor.js';
import { RECADOS, HOLERITES } from './recados.js';
import * as som from './sons.js';
import * as cartao from './cartao.js';

const DEBUG = new URLSearchParams(location.search).has('debug');
const palco = document.getElementById('palco'), cena = document.getElementById('cena'), papel = document.getElementById('papel');
const PRONTAS = { urso: 3, coelho: 4, galinha: 4, raposa: 4 };   // níveis com que a escala especial abre na primeira vez

// ---------- progresso salvo ----------
const progresso = { aberta: 1, feitas: [], niveis: { ...PRONTAS } };
try { Object.assign(progresso, JSON.parse(localStorage.getItem('vagalume') || '{}')); } catch { /* cartão ilegível: começa outro */ }
const salva = () => { try { localStorage.setItem('vagalume', JSON.stringify(progresso)); } catch { /* sem espaço ou proibido */ } };

// ---------- estado ----------
let estado = 'carga', desde = 0, agora = 0, velocidade = 1;
let noite = null, sala = new Sala(), carga = 0;
let mx = 0.5, my = 0.5, naBorda = false, sobre = null, carimbar = 0;
let subida = 0, chiado = 0, falha = 0, recado = 0, recadoAberto = false;
let quemPegou = null, panela = 4, ambiente = 20, feitos = new Set();
let menuFoto = 0, menuAte = 3;

function vai(novo) { estado = novo; desde = agora; feitos = new Set(); ultimaChave = ''; }
const passou = () => agora - desde;
function umaVez(nome, quando, faz) { if (passou() >= quando && !feitos.has(nome)) { feitos.add(nome); faz(); } }

// ---------- telas ----------
function abreMenu() {
  som.calaTudo(); som.laco('fundo', 0.4, { em: 1.2 }); som.laco('noite', 0.16, { em: 1.2 });
  noite = null; vai('menu');
}

function comeca(numero, { hora = 0, semRecado = false } = {}) {
  noite = new Noite(numero, { escolhidos: progresso.niveis, horaInicial: hora, avisa: ouve });
  sala = new Sala(); carimbar = 0; subida = 0; chiado = 0; falha = 0; recado = 0; recadoAberto = false; naBorda = true;
  som.calaTudo();
  if (hora || semRecado) return entraNaSala();
  vai('abertura');
}

function entraNaSala() {
  som.laco('ventilador', 0.34, { em: 0.8 }); som.laco('fundo', 0.42, { em: 2 }); som.laco('noite', 0.07, { em: 2 }); som.laco('reator', 0.02);
  recadoAberto = estado === 'abertura' && !!RECADOS[noite.numero];
  vai(recadoAberto ? 'recado' : 'noite');
}

function venceu() {
  const n = noite.numero;
  if (n < 7) { if (!progresso.feitas.includes(n)) progresso.feitas.push(n); progresso.aberta = Math.max(progresso.aberta, n + 1); }
  salva();
  carimbar = n < 7 ? n : 0;
}

function depoisDasSeis() {
  const n = noite.numero, tudoVinte = Object.values(progresso.niveis).every((v) => v === 20);
  som.calaTudo();
  if (HOLERITES[n] && (n !== 7 || tudoVinte)) { vai('recibo'); som.toca('carimbo', { vol: 0.9, espera: 0.5 }); } else abreMenu();
}

// ---------- o que a noite avisa ----------
const LADO = { E: -0.85, D: 0.85 };
const ONDE = { palco: [0, 0.1], salao: [0, 0.16], deposito: [-0.35, 0.2], teatrinho: [-0.4, 0.2], banheiros: [0.4, 0.2], cozinha: [0.5, 0.2], corredorA: [-0.6, 0.4], cantoA: [-0.8, 0.62], corredorB: [0.6, 0.4], cantoB: [0.8, 0.62], porta: [0, 0.75], dentro: [0, 0.25] };

function ouve(evento, d = {}) {
  if (evento === 'andou') {
    const b = noite.bichos[d.quem], naPorta = d.para === 'porta' || d.de === 'porta';
    const pan = naPorta ? LADO[b.lado] : ONDE[d.para][0], vol = d.de === 'porta' ? 0.55 : ONDE[d.para][1];
    // o urso não faz passo: dele só se ouve a risada
    if (d.quem !== 'urso' && d.para !== 'dentro') som.toca('passos', { vol: vol * 1.5, pan, taxa: d.quem === 'galinha' ? 1.12 : 0.92, eco: 0.7, abafa: 500 + vol * 4200, de: Math.random() * 3, dura: 2.6 });
    if (noite.monitor && (d.de === noite.camera || d.para === noite.camera)) falha = 1.2 + Math.random() * 1.6;
  } else if (evento === 'cortina') som.toca('rangido2', { vol: 0.12, pan: -0.4, eco: 0.8, abafa: 1200 });
  else if (evento === 'corrida') som.toca('corrida', { vol: 1.1, pan: -0.8, eco: 0.55 });
  else if (evento === 'bateu') { som.toca('batidas', { vol: 1.2, pan: -0.8, eco: 0.35 }); sala.bate(1); }
  else if (evento === 'risada') som.toca('risada', { vol: 0.35 + ONDE[d.lugar][1] * 0.6, pan: ONDE[d.lugar][0], taxa: 0.78, eco: 1, abafa: 700 + ONDE[d.lugar][1] * 1800 });
  else if (evento === 'porta') { som.toca('botao', { vol: 0.5, pan: LADO[d.lado] }); som.toca(d.fechada ? 'porta_fecha' : 'porta_abre', { vol: d.fechada ? 0.95 : 0.7, pan: LADO[d.lado], eco: 0.22 }); if (d.fechada) sala.bate(0.45); }
  else if (evento === 'luz') {
    som.toca(d.acesa ? 'luz_liga' : 'luz_desliga', { vol: 0.6, pan: LADO[d.lado] });
    const b = d.lado === 'E' ? noite.bichos.coelho : noite.bichos.galinha;
    if (d.acesa && b.lugar === 'porta' && !b.visto) { b.visto = true; som.toca('batidas', { vol: 0.75, pan: LADO[d.lado], taxa: 0.55, eco: 0.9, dura: 1.3 }); som.toca('rangido1', { vol: 0.8, pan: LADO[d.lado], taxa: 0.7, eco: 0.8 }); }
    if (b.lugar !== 'porta') b.visto = false;
  } else if (evento === 'emperrado') som.toca('clique', { vol: 0.8, pan: LADO[d.lado], taxa: 0.75 });
  else if (evento === 'monitor') { som.toca(d.erguido ? 'monitor_sobe' : 'monitor_desce', { vol: 0.7 }); if (d.erguido) chiado = 1; }
  else if (evento === 'camera') { chiado = 1; som.toca('clique', { vol: 0.5 }); som.toca('chuvisco', { vol: 0.4, dura: 0.22, de: Math.random() * 10 }); }
  else if (evento === 'apagou') { som.motoresParam(); som.toca('luz_desliga', { vol: 1, taxa: 0.55, eco: 0.5 }); som.toca('porta_abre', { vol: 0.8, taxa: 0.8, eco: 0.5, espera: 0.25 }); som.laco('noite', 0.12, { em: 3 }); }
  else if (evento === 'apagao') {
    if (d.fase === 'caixinha') { som.toca('passos', { vol: 1, pan: -0.8, taxa: 0.72, eco: 0.8, dura: 3.2 }); som.tocaCaixinha(); }
    else { som.paraCaixinha(); som.laco('fundo', 0, { em: 0.5 }); som.toca('passos', { vol: 1.2, pan: -0.4, taxa: 0.66, eco: 0.3, espera: 1.4, de: 2, dura: 2.4 }); }
  } else if (evento === 'seis') { som.calaTudo(0.5); venceu(); vai('seis'); }
  else if (evento === 'pegou') { quemPegou = d.quem; som.calaTudo(0.02); som.toca('grito_' + d.quem, { vol: 1.5 }); vai('susto'); }
}

// Barulhos que dependem de onde cada um está
function barulhos(dt) {
  const { galinha, urso } = noite.bichos, ouvindo = noite.monitor && noite.camera === 'cozinha';
  if (galinha.lugar === 'cozinha' && !noite.apagao) {
    panela -= dt;
    if (panela < 0) { panela = 4 + Math.random() * 7; som.toca(Math.random() < 0.5 ? 'panela1' : 'panela2', { vol: ouvindo ? 0.9 : 0.22, pan: ouvindo ? 0 : 0.55, eco: ouvindo ? 0.15 : 0.8, abafa: ouvindo ? 0 : 1100 }); }
  }
  if (urso.lugar === 'cozinha' && ouvindo && Math.random() < dt * 0.12) som.toca('risada', { vol: 0.6, taxa: 0.7, abafa: 1500, eco: 0.4 });
  const dentro = Object.values(noite.bichos).some((b) => b.lugar === 'dentro');
  som.laco('respira', dentro && noite.monitor ? 0.75 : 0, { em: 0.6 });
  if (noite.apagao) return;
  som.laco('chuvisco', noite.monitor ? (falha > 0 ? 0.3 : 0.022) : 0, { em: 0.05 });
  som.laco('reator', noite.luzes.E || noite.luzes.D ? 0.26 : 0.02, { em: 0.03 });
  ambiente -= dt;                                             // e de vez em quando a casa estala, longe
  if (ambiente < 0) { ambiente = 28 + Math.random() * 55; som.toca(Math.random() < 0.5 ? 'rangido1' : 'rangido2', { vol: 0.3, pan: Math.random() * 1.6 - 0.8, taxa: 0.6 + Math.random() * 0.3, abafa: 650, eco: 1 }); }
}

// ---------- mouse e teclado ----------
function lugarDoMouse(e) { const r = papel.getBoundingClientRect(); mx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); my = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)); }
const jogando = () => estado === 'noite';
function mexeMonitor() { if (jogando() && !recadoAberto && (subida === 0 || subida === 1)) noite.mexeMonitor(); }

function clica() {
  som.acorda();
  if (estado === 'entrar') return abreMenu();
  const nome = cartao.alvoEm(mx * papel.width, my * papel.height);
  if (estado === 'menu' && nome) {
    if (nome === 'apaga') { Object.assign(progresso, { aberta: 1, feitas: [], niveis: { ...PRONTAS } }); salva(); carimbar = 0; ultimaChave = ''; som.toca('carimbo', { vol: 0.5, taxa: 1.5 }); return; }
    som.toca('carimbo', { vol: 0.8 });
    if (nome === 'escala') vai('escala'); else comeca(+nome.slice(5));
  } else if (estado === 'escala' && nome) {
    if (nome === 'volta') { som.toca('clique', { vol: 0.5 }); abreMenu(); }
    else if (nome === 'vintes') { for (const q in progresso.niveis) progresso.niveis[q] = 20; salva(); som.toca('clique', { vol: 0.6 }); }
    else if (nome === 'bate') { som.toca('carimbo', { vol: 0.8 }); comeca(7); }
    else mudaNivel(nome.split('_')[1], nome.startsWith('mais') ? 1 : -1);
  } else if ((estado === 'recado' || recadoAberto) && nome === 'guarda') { som.toca('clique', { vol: 0.3, taxa: 0.7 }); recadoAberto = false; if (estado === 'recado') vai('noite'); }
  else if (estado === 'recibo' && passou() > 1) abreMenu();
  else if (estado === 'fim' && passou() > 0.8) abreMenu();
  else if (jogando()) clicaNaSala();
}

function mudaNivel(q, mais) { if (!(q in progresso.niveis)) return; progresso.niveis[q] = Math.max(0, Math.min(20, progresso.niveis[q] + mais)); salva(); som.toca('clique', { vol: 0.35, taxa: 1.2 }); }

function clicaNaSala() {
  if (subida === 1) { const p = noTubo(mx, my), c = p && cameraNoPonto(p); if (c) noite.trocaCamera(c); return; }
  if (subida > 0) return;
  const a = sala.alvo(mx, my);
  if (a?.tipo === 'porta') noite.mexePorta(a.lado);
  else if (a?.tipo === 'luz') noite.mexeLuz(a.lado);
  else if (a?.tipo === 'recado' && RECADOS[noite.numero] && !noite.apagao) { recadoAberto = true; recado = 0; som.toca('clique', { vol: 0.3, taxa: 0.7 }); }
  else if (a?.tipo === 'chapeu') som.toca('lingua', { vol: 0.5, pan: -0.3 });
}

addEventListener('mousemove', (e) => {
  lugarDoMouse(e);
  if (my > 0.955) { if (!naBorda) { naBorda = true; mexeMonitor(); } } else if (my < 0.92) naBorda = false;
});
addEventListener('mousedown', (e) => { if (e.button || e.target.closest?.('#teste')) return; lugarDoMouse(e); clica(); });
addEventListener('wheel', (e) => { if (estado !== 'escala') return; const q = Object.keys(progresso.niveis)[Math.floor((mx * 1920 - 128) / 418)]; mudaNivel(q, e.deltaY < 0 ? 1 : -1); }, { passive: true });
addEventListener('keydown', (e) => {
  if (e.repeat || e.target.closest?.('#teste')) return;
  const k = e.key.toLowerCase();
  if (k === 'm') som.alternaMudo();
  else if (k === 'f') { if (document.fullscreenElement) document.exitFullscreen(); else palco.requestFullscreen?.(); }
  else if (k === 'escape' && noite && !['susto', 'seis'].includes(estado)) abreMenu();
  else if (!jogando() || recadoAberto) return;
  else if (k === ' ') { e.preventDefault(); mexeMonitor(); }
  else if (noite.monitor) { if (/^\d$/.test(k)) noite.trocaCamera(Object.keys(CAMERAS)[(+k + 9) % 10]); }
  else if (k === 'a') noite.mexePorta('E'); else if (k === 'd') noite.mexePorta('D');
  else if (k === 'q') noite.mexeLuz('E'); else if (k === 'e') noite.mexeLuz('D');
});

// ---------- um quadro ----------
let ultimaChave = '';
function pinta(chave, faz) {                                    // os papéis só são redesenhados quando algo muda
  chave = `${estado}|${chave}|${papel.width}`;
  if (chave === ultimaChave) return;
  ultimaChave = chave; cartao.limpa(papel.width / 1920); faz();
}
const suave = (a, b) => { const k = Math.max(0, Math.min(1, (passou() - a) / (b - a))); return Math.round(k * k * (3 - 2 * k) * 60) / 60; };
const foto = (nome, op = {}) => tela().imagem({ imagem: textura(nome), outra: textura(op.outra || nome), mistura: op.mistura || 0, claro: op.claro ?? 1, chiado: op.chiado || 0, zoom: op.zoom || 1, desvio: op.desvio || [0, 0], t: agora % 100 });

const TELAS = {
  carga() { pinta(Math.round(carga * 100), () => cartao.desenhaCarga(carga, false)); },
  entrar() { pinta('', () => cartao.desenhaCarga(1, true)); },

  menu() {
    if (agora > menuAte) { menuFoto = menuFoto ? 0 : 1 + Math.floor(Math.random() * 2); menuAte = agora + (menuFoto ? 0.07 + Math.random() * 0.16 : 2 + Math.random() * 7); }
    foto('menu_' + menuFoto, { claro: suave(0, 1.2) * (Math.random() < 0.015 ? 0.6 : 0.97 + Math.random() * 0.03) });
    const k = carimbar ? suave(0.9, 1.05) : 0;
    if (carimbar) umaVez('carimbo', 1.03, () => som.toca('carimbo', { vol: 1 }));
    pinta([sobre, k, carimbar, progresso.aberta, progresso.feitas].join(), () => { cartao.desenhaMenu(progresso, sobre, carimbar); if (carimbar && k > 0) cartao.carimbaMenu(carimbar, k); });
  },
  escala() { foto('menu_0', { claro: 0.16 }); pinta([sobre, Object.values(progresso.niveis)].join(), () => cartao.desenhaEscala(progresso.niveis, sobre)); },

  abertura() {
    foto('menu_0', { claro: 0 });
    const k = Math.min(suave(0.3, 0.9), 1 - suave(2.4, 3.1));
    pinta(k, () => cartao.desenhaAbertura(noite.numero, k));
    if (passou() > 3.3) entraNaSala();
  },
  recado(dt) { TELAS.noite(dt, true); },
  noite(dt, lendo = false) {
    if (!lendo) {
      let falta = dt * velocidade;
      while (falta > 0 && !noite.fim) { const p = Math.min(0.1, falta); noite.passa(p); falta -= p; }
      if (!jogando()) return;
      barulhos(dt);
    }
    subida = noite.monitor ? Math.min(1, subida + dt / 0.24) : Math.max(0, subida - dt / 0.2);
    chiado = Math.max(0, chiado - dt * 3.2); falha = Math.max(0, falha - dt);
    recado = recadoAberto ? Math.min(1, recado + dt * 3.2) : 0;
    sala.passa(dt, noite, mx, noite.monitor || recadoAberto);
    const s = subida * subida * (3 - 2 * subida);
    if (s < 1) sala.desenha(noite, agora % 1000);
    if (!noite.apagao || s > 0) desenhaMonitor(noite, { subida: s, chiado: falha > 0 ? 0.9 : 0.045 + chiado, falha: falha > 0 ? 0.7 : chiado * 0.6, t: agora % 1000 });
    const r = Math.round((1 - (1 - recado) ** 3) * 40) / 40;
    pinta([noite.hora, Math.ceil(noite.energia), noite.consumo, s > 0, !!noite.apagao, recadoAberto, r, sobre].join(), () => {
      if (s === 0) cartao.desenhaAvisos(noite);
      if (recadoAberto) cartao.desenhaRecado(noite.numero, r, sobre);
    });
  },

  susto() {
    const t = passou(), q = Math.floor(t * 26), n = q < SUSTO_QUADROS ? q : SUSTO_QUADROS - 4 + [0, 2, 1, 3][q % 4], forte = Math.max(0, 1 - t * 0.7);
    if (t < 0.95) foto(`susto_${quemPegou}_${n}`, { zoom: 1.04 + t * 0.16, desvio: [(Math.random() - 0.5) * 0.03 * forte, (Math.random() - 0.5) * 0.035 * forte], claro: 1.05 + Math.random() * 0.25, chiado: t > 0.8 ? 0.35 : 0 });
    else { foto('cam_deposito_vazio', { claro: 0, chiado: 1 }); umaVez('chuvisco', 0, () => som.laco('chuvisco', 0.55, { em: 0.01 })); }
    pinta('', () => {});
    if (t > 2.7) { som.laco('chuvisco', 0.05, { em: 0.6 }); som.laco('fundo', 0.35, { em: 2 }); vai('fim'); }
  },
  fim() {
    const k = suave(0.4, 1.8); foto('cam_deposito_encaram', { claro: k * 0.55, chiado: 0.13 + (1 - suave(0, 0.8)) * 0.8, zoom: 1.12 });
    pinta(k, () => cartao.desenhaFim(quemPegou, noite.hora, k));
  },
  seis() {
    const virou = passou() > 2.6, k = suave(2.9, 4.2);
    foto(virou ? 'relogio_1' : 'relogio_0', { claro: suave(0.2, 1.8) * (1 - suave(9.6, 10.6)), zoom: 1.02 + Math.min(12, passou()) * 0.004 });
    umaVez('tique', 2.6, () => som.toca('clique', { vol: 0.7, taxa: 0.8 })); umaVez('sino', 2.9, () => som.toca('sino', { vol: 0.9, eco: 0.25 })); umaVez('galo', 6.4, () => som.toca('galo', { vol: 0.4, pan: 0.5, eco: 0.5 }));
    pinta(k * (1 - suave(9.6, 10.6)), () => cartao.desenhaSeis(k * (1 - suave(9.6, 10.6))));
    if (passou() > 10.8) depoisDasSeis();
  },
  recibo() { foto('relogio_1', { claro: 0.22 * suave(0, 1), zoom: 1.1 }); pinta(sobre, () => cartao.desenhaRecibo(noite.numero, sobre)); },
};

function olhaMouse() {
  sobre = cartao.alvoEm(mx * papel.width, my * papel.height);
  let mao = !!sobre || estado === 'entrar';
  if (jogando() && !recadoAberto) { const p = subida === 1 ? noTubo(mx, my) : null; mao = subida === 1 ? !!(p && cameraNoPonto(p)) : subida === 0 && !!sala.alvo(mx, my); }
  papel.style.cursor = mao ? 'pointer' : 'default';
}

let antes = 0;
function quadro(ms) {
  requestAnimationFrame(quadro);
  const dt = Math.min(0.1, (ms - antes) / 1000); antes = ms; agora += dt;
  olhaMouse();
  TELAS[estado](dt);
}

function ajusta() {
  const w = Math.min(innerWidth, innerHeight * 16 / 9), h = w * 9 / 16, r = Math.min(1920, Math.round(w * devicePixelRatio)) & ~1;
  palco.style.width = w + 'px'; palco.style.height = h + 'px';
  papel.width = r; papel.height = Math.round(r * 9 / 16); ultimaChave = '';
  tela()?.tamanho(papel.width, papel.height);
}

// ---------- para o modo de teste e para quem quiser olhar por dentro ----------
window.__jogo = {
  get estado() { return estado; }, get noite() { return noite; }, get bichos() { return noite?.bichos; }, get energia() { return noite?.energia; }, get hora() { return noite?.hora; },
  get sala() { return sala; }, get subida() { return subida; }, progresso,
  get velocidade() { return velocidade; }, set velocidade(v) { velocidade = v; },
  comeca, abreMenu, vira(g) { sala.giro = g; }, mouse(x, y) { mx = x; my = y; }, clica(x, y) { mx = x; my = y; clica(); },
  mexe(quem) { const b = noite.bichos[quem]; b.presa = 0; if (quem === 'urso') b.anda(noite); else b.age(noite); },
};

async function liga() {
  cartao.abreCartao(papel);
  await Promise.all(['400 40px Caprasimo', '700 40px "Courier Prime"', '400 40px "Courier Prime"', '400 40px VT323'].map((f) => document.fonts.load(f)));
  ajusta(); addEventListener('resize', ajusta); requestAnimationFrame(quadro);
  let feito = 0; const avanca = () => { carga = ++feito / (totalDeImagens + 30); };
  await Promise.all([carregaImagens(cena, avanca), som.carregaSons(avanca)]);
  ajusta();
  if (DEBUG) (await import('./teste.js')).abre(window.__jogo);
  vai('entrar');
}
liga().catch((e) => { console.error(e); cartao.limpa(papel.width / 1920); document.getElementById('erro').textContent = 'O jogo não abriu: ' + e.message; });
