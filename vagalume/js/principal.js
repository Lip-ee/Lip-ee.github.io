// Começo de tudo: carrega, escuta mouse e teclado e passa de uma tela para a outra.
// As regras da noite estão em noite.js; a dos animatrônicos, em animatronicos.js; o que se ouve, em ambiente.js.

import { CAMERAS } from './regras.js';
import { Noite } from './noite.js';
import { Sala } from './sala.js';
import { Ambiente } from './ambiente.js';
import { noTubo } from './tela.js';
import * as fotos from './imagens.js';
import { tela, textura } from './imagens.js';
import { desenhaMonitor, preparaCameras, cameraNoPonto } from './monitor.js';
import { RECADOS, HOLERITES, ABERTURA, FINAIS } from './recados.js';
import * as som from './sons.js';
import { tocaXote, paraXote, paraCaixinha } from './musica.js';
import * as cartao from './cartao.js';

const DEBUG = new URLSearchParams(location.search).has('debug');
const palco = document.getElementById('palco'), cena = document.getElementById('cena'), papel = document.getElementById('papel');
const PRONTAS = { urso: 3, coelho: 4, galinha: 4, raposa: 4 };   // níveis com que a escala especial abre na primeira vez

// ---------- progresso salvo ----------
const novoCartao = () => ({ aberta: 1, feitas: [], niveis: { ...PRONTAS }, viuFesta: false });
const progresso = { ...novoCartao(), ajustes: { volume: 8, sensivel: 5, brilho: 5 } }, ajustes = progresso.ajustes;
try { const { ajustes: a, ...resto } = JSON.parse(localStorage.getItem('vagalume') || '{}'); Object.assign(progresso, resto); Object.assign(ajustes, a); } catch { /* cartão ilegível: começa outro */ }
const salva = () => { try { localStorage.setItem('vagalume', JSON.stringify(progresso)); } catch { /* sem espaço ou proibido */ } };
function aplicaAjustes() { som.poeVolume((ajustes.volume / 8) ** 1.6 * 0.9); tela()?.clareia(0.6 + ajustes.brilho * 0.08); }

// ---------- estado ----------
let estado = 'carga', desde = 0, agora = 0, velocidade = 1;
let noite = null, sala = new Sala(), ambiente = null, carga = 0;
let folha = '', folhaDe = '';                             // papel por cima de tudo: 'pausa' ou 'regulagem'
let mx = 0.5, my = 0.5, naBorda = false, sobre = null, carimbar = 0, rasgar = false;
let subida = 0, chiado = 0, falha = 0, recado = 0, recadoAberto = false;
let quemPegou = null, feitos = new Set(), confere = 0;
let filme = null;                                         // cenas em sequência: abertura e finais
let sabe = {};                                            // o que o jogador já fez (para as dicas da 1ª noite)
let olhar = { nome: '', ate: 3 };                         // no título: quem se mexe quando você não espera

function vai(novo) { estado = novo; desde = agora; feitos = new Set(); ultimaChave = ''; }
const passou = () => agora - desde;
function umaVez(nome, quando, faz) { if (passou() >= quando && !feitos.has(nome)) { feitos.add(nome); faz(); } }

// ---------- telas ----------
function abreMenu() {
  som.calaTudo(); som.vira(0); paraCaixinha(); fotos.desarmaTudo(); fotos.ligaMenu();
  som.laco('amb_palco', 0.3, { em: 1.2 }); som.laco('fundo', 0.2, { em: 1.2 }); tocaXote('titulo', { em: 2 });
  noite = null; folha = ''; rasgar = false; vai('menu');
}

function comeca(numero, { hora = 0, semRecado = false } = {}) {
  sala = new Sala();
  noite = new Noite(numero, { escolhidos: progresso.niveis, horaInicial: hora, avisa: ouve });
  ambiente = new Ambiente(noite, sala);
  carimbar = 0; subida = 0; chiado = 0; falha = 0; recado = 0; recadoAberto = false; naBorda = true; folha = ''; sabe = {};
  som.calaTudo(); paraXote(); paraCaixinha(); fotos.desarmaTudo(); fotos.desligaMenu(); preparaCameras(noite, 0);
  if (hora || semRecado) return entraNaSala();
  if (numero === 1) passaFilme(ABERTURA, () => vai('abertura')); else vai('abertura');
}

function entraNaSala() {
  recadoAberto = estado === 'abertura' && !!RECADOS[noite.numero];
  ambiente.comeca(); if (recadoAberto) som.toca('papel1', { vol: 0.5 });
  vai(recadoAberto ? 'recado' : 'noite');
}

function passaFilme(cenas, depois) {
  filme = { cenas, depois, n: -1, antes: null }; vai('filme'); seguinte();
}
function seguinte() {
  const f = filme; f.antes = f.n >= 0 ? f.cenas[f.n][0] : null; f.n++;
  if (f.n >= f.cenas.length) { const { depois } = f; filme = null; depois(); return; }
  vai('filme'); const s = f.cenas[f.n][3];
  if (f.cenas[f.n + 1]) fotos.pede(f.cenas[f.n + 1][0]);
  if (s === 'xote') tocaXote('festa', { em: 0.8 }); else if (s === 'silencio') { paraXote(0.02); som.toca('luz_desliga', { vol: 0.8, taxa: 0.6 }); som.laco('fundo', 0.3, { em: 1 }); } else if (s) som.toca(s, { vol: 0.8, espera: 0.7 });
}

function venceu() {
  const n = noite.numero;
  if (n < 7) { if (!progresso.feitas.includes(n)) progresso.feitas.push(n); progresso.aberta = Math.max(progresso.aberta, n + 1); }
  salva(); carimbar = n < 7 ? n : 0;
}

function depoisDasSeis() {
  const n = noite.numero, tudoVinte = Object.values(progresso.niveis).every((v) => v === 20);
  som.calaTudo();
  const recibo = () => { if (HOLERITES[n] && (n !== 7 || tudoVinte)) { vai('recibo'); som.toca('carimbo', { vol: 0.9, espera: 0.5 }); } else abreMenu(); };
  if (FINAIS[n]) passaFilme(FINAIS[n], recibo); else recibo();
}

// ---------- o que a noite avisa ----------
function ouve(evento, d = {}) {
  ambiente?.ouve(evento, d);
  if (evento === 'andou' && noite?.monitor && (d.de === noite.camera || d.para === noite.camera)) falha = 1 + Math.random() * 1.4;
  else if (evento === 'monitor') { if (d.erguido) { chiado = 1; sabe.monitor = true; } }
  else if (evento === 'camera') chiado = 1;
  else if (evento === 'luz') sabe.luz = true;
  else if (evento === 'seis') { som.calaTudo(0.5); paraCaixinha(); paraXote(); venceu(); vai('seis'); }
  else if (evento === 'pegou') { quemPegou = d.quem; som.calaTudo(0.02); paraCaixinha(); paraXote(0.01); fotos.armaSusto(d.quem); vai('susto'); }
}

// ---------- mouse e teclado ----------
function lugarDoMouse(e) { const r = papel.getBoundingClientRect(); mx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); my = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)); }
const jogando = () => estado === 'noite' && !folha;
function mexeMonitor() { if (jogando() && !recadoAberto && (subida === 0 || subida === 1)) noite.mexeMonitor(); }
function telaCheia() { if (document.fullscreenElement) document.exitFullscreen(); else palco.requestFullscreen?.().catch(() => {}); }

function abreFolha(qual) { folhaDe = folha; folha = qual; som.toca('papel2', { vol: 0.45 }); if (noite) som.pausa(true); }
function fechaFolha() { folha = folhaDe; folhaDe = ''; if (!folha) som.pausa(false); }
function clicaNaFolha(nome) {
  if (!nome) return;
  if (nome === 'pronto' || nome === 'volta') return fechaFolha();
  if (nome === 'regulagem') { folhaDe = 'pausa'; folha = 'regulagem'; return; }
  if (nome === 'larga') { folha = folhaDe = ''; som.pausa(false); return abreMenu(); }
  if (nome === 'cheia') return telaCheia();
  const [qual, v] = nome.split('_'); ajustes[qual] = qual === 'volume' && +v === 1 && ajustes.volume === 1 ? 0 : +v; aplicaAjustes(); salva(); som.toca('caneta', { vol: 0.6, dura: 0.3 });
}

function clica() {
  som.acorda();
  const nome = cartao.alvoEm(mx * papel.width, my * papel.height);
  if (folha) return clicaNaFolha(nome);
  if (estado === 'entrar') { aplicaAjustes(); return abreMenu(); }
  if (estado === 'filme' && passou() > 0.5) return seguinte();
  if (estado === 'abertura' && passou() > 0.6) return entraNaSala();
  if (estado === 'menu' && nome) {
    if (nome === 'rasga') { if (rasgar) { Object.assign(progresso, novoCartao()); salva(); carimbar = 0; som.toca('papel2', { vol: 0.9 }); } else som.toca('clique', { vol: 0.4 }); rasgar = !rasgar; return; }
    rasgar = false;
    if (nome === 'regulagem') return abreFolha('regulagem');
    som.toca('ponto', { vol: 0.8 });
    if (nome === 'escala') vai('escala'); else comeca(+nome.slice(5));
  } else if (estado === 'escala' && nome) {
    if (nome === 'volta') { som.toca('clique', { vol: 0.5 }); vai('menu'); }
    else if (nome === 'vintes') { for (const q in progresso.niveis) progresso.niveis[q] = 20; salva(); som.toca('clique', { vol: 0.6 }); }
    else if (nome === 'bate') { som.toca('ponto', { vol: 0.8 }); comeca(7); }
    else mudaNivel(nome.split('_')[1], nome.startsWith('mais') ? 1 : -1);
  } else if ((estado === 'recado' || recadoAberto) && nome === 'guarda') { som.toca('papel2', { vol: 0.5 }); recadoAberto = false; if (estado === 'recado') vai('noite'); }
  else if (estado === 'recibo' && passou() > 1) abreMenu();
  else if (estado === 'fim' && nome) { if (nome === 'denovo') { const n = noite.numero; som.toca('ponto', { vol: 0.8 }); comeca(n, { semRecado: true }); } else abreMenu(); }
  else if (jogando()) clicaNaSala();
}

function mudaNivel(q, mais) { if (!(q in progresso.niveis)) return; progresso.niveis[q] = Math.max(0, Math.min(20, progresso.niveis[q] + mais)); salva(); som.toca('clique', { vol: 0.35, taxa: 1.2 }); }

function clicaNaSala() {
  if (subida === 1) { const p = noTubo(mx, my), c = p && cameraNoPonto(p); if (c) noite.trocaCamera(c); return; }
  if (subida > 0) return;
  const a = sala.alvo(mx, my);
  if (a?.tipo === 'porta') noite.mexePorta(a.lado);
  else if (a?.tipo === 'luz') noite.mexeLuz(a.lado);
  else if (!a || noite.apagao) return;
  else if (a.tipo === 'recado' && RECADOS[noite.numero]) { recadoAberto = true; recado = 0; som.toca('papel1', { vol: 0.5 }); }
  else if (a.tipo === 'chapeu') som.toca('lingua', { vol: 0.5, pan: 0.3 });
  else if (a.tipo === 'gnomo') som.toca('triangulo_fechado', { vol: 0.4, pan: 0.15, taxa: 1.3 });
  else if (a.tipo === 'telefone') ambiente.mexeTelefone();
  else if (a.tipo === 'radio') ambiente.mexeRadio();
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
  else if (k === 'f') telaCheia();
  else if (k === 'escape') { if (folha) fechaFolha(); else if (['noite', 'recado'].includes(estado)) abreFolha('pausa'); else if (estado === 'escala') vai('menu'); else if (estado === 'filme') seguinte(); }
  else if (!jogando() || recadoAberto) return;
  else if (k === ' ') { e.preventDefault(); mexeMonitor(); }
  else if (noite.monitor) { if (/^\d$/.test(k)) noite.trocaCamera(Object.keys(CAMERAS)[(+k + 9) % 10]); }
  else if (k === 'a') noite.mexePorta('E'); else if (k === 'd') noite.mexePorta('D');
  else if (k === 'q') noite.mexeLuz('E'); else if (k === 'e') noite.mexeLuz('D');
});
// trocou de janela no meio do turno: o relógio para
addEventListener('blur', () => { if (estado === 'noite' && !folha && !DEBUG) abreFolha('pausa'); });

// ---------- um quadro ----------
let ultimaChave = '';
function pinta(chave, faz) {                                    // os papéis só são redesenhados quando algo muda
  chave = [estado, chave, papel.width, folha, folha && [sobre, ajustes.volume, ajustes.sensivel, ajustes.brilho, !!document.fullscreenElement]].join('|');
  if (chave === ultimaChave) return;
  ultimaChave = chave; cartao.limpa(papel.width / 1920); faz();
  if (folha === 'pausa') cartao.desenhaPausa(sobre); else if (folha) cartao.desenhaRegulagem(ajustes, !!document.fullscreenElement, sobre);
}
const suave = (a, b) => { const k = Math.max(0, Math.min(1, (passou() - a) / (b - a))); return Math.round(k * k * (3 - 2 * k) * 60) / 60; };
const foto = (nome, op = {}) => tela().imagem({ imagem: textura(nome, op.reserva), outra: textura(op.outra || nome, nome), mistura: op.mistura || 0, claro: op.claro ?? 1, chiado: op.chiado || 0, zoom: op.zoom || 1, desvio: op.desvio || [0, 0], t: agora % 100 });

// Chama os sustos para a placa de vídeo quando o dono chega perto, e dispensa quando ele vai embora
function confereSustos() {
  const { coelho, galinha, raposa, urso } = noite.bichos, em = (b, ...l) => l.includes(b.lugar);
  const perto = { coelho: em(coelho, 'tanque', 'porta', 'dentro'), galinha: em(galinha, 'despensa', 'porta', 'dentro'), raposa: raposa.fase >= 2, urso: em(urso, 'despensa', 'dentro') || !!noite.apagao || noite.energia < 3 };
  for (const [q, sim] of Object.entries(perto)) if (sim) fotos.armaSusto(q); else fotos.desarmaSusto(q);
  if (raposa.fase >= 2) for (let k = 0; k < 8; k++) fotos.pede('cam_varanda_raposa' + k);          // a corrida na varanda não pode engasgar
}

function dica() {
  if (noite.numero !== 1 || noite.hora > 1) return '';
  if (Math.abs(sala.giro) > 0.35) sabe.gira = true;
  if (!sabe.gira) return 'Leve o mouse até a beirada da tela para olhar as portas';
  if (!sabe.luz) return 'Perto da porta: botão branco acende o lado de fora, vermelho fecha';
  if (!sabe.monitor) return 'Encoste o mouse na borda de baixo, ou aperte espaço: câmeras';
  return '';
}

// Título: a banda respira no escuro, sessenta quadros para lá e para cá. Um quadro por vez: misturar dois vizinhos deixava o pelo dobrado.
let bandaAntes = 'menu_00';
function banda(claro) {
  const n = fotos.MENU_QUADROS - 1, volta = 2 * n, q = (i) => { const r = ((i % volta) + volta) % volta; return 'menu_' + String(r > n ? volta - r : r).padStart(2, '0'); };
  const k = Math.floor(agora * 20);
  for (let i = 0; i < 10; i++) if (!fotos.pronta(q(k + i))) fotos.pede(q(k + i));
  if (fotos.pronta(q(k))) bandaAntes = q(k);
  foto(bandaAntes, { claro, reserva: 'menu_00' });
}

const TELAS = {
  carga() {                                                     // a fachada vai acendendo conforme o jogo carrega
    const luz = carga * (Math.random() < 0.08 ? 0.55 : 1); foto('ab_fachada', { claro: 0.05 + luz * 0.95 });
    pinta(Math.round(carga * 100), () => cartao.desenhaCarga(carga, false));
  },
  entrar() { foto('ab_fachada', { claro: Math.random() < 0.02 ? 0.8 : 1, zoom: 1 + Math.min(20, passou()) * 0.002 }); pinta('', () => cartao.desenhaCarga(1, true)); },

  menu() {
    if (agora > olhar.ate) { olhar = olhar.nome || Math.random() < 0.35 ? { nome: '', ate: agora + 5 + Math.random() * 9 } : { nome: Math.random() < 0.65 ? 'menu_olha' : 'menu_some', ate: agora + 0.12 + Math.random() * 0.3 }; if (olhar.nome) som.toca('lampada', { vol: 0.25, pan: 0.3 }); else { fotos.pede('menu_olha'); fotos.pede('menu_some'); } }
    const claro = suave(0, 1.6) * (Math.random() < 0.012 ? 0.6 : 0.97 + Math.random() * 0.03);
    if (olhar.nome && fotos.pronta(olhar.nome) && passou() > 4) foto(olhar.nome, { claro }); else banda(claro);
    const k = carimbar ? suave(0.9, 1.05) : 0;
    if (carimbar) umaVez('carimbo', 1.03, () => som.toca('carimbo', { vol: 1 }));
    pinta([sobre, k, carimbar, progresso.aberta, progresso.feitas, rasgar, progresso.viuFesta].join(), () => { cartao.desenhaMenu(progresso, sobre, carimbar, rasgar); if (carimbar && k > 0) cartao.carimbaMenu(carimbar, k); });
  },
  escala() { banda(0.2); pinta([sobre, Object.values(progresso.niveis)].join(), () => cartao.desenhaEscala(progresso.niveis, sobre)); },

  filme() {
    const [nome, dura, texto] = filme.cenas[filme.n], k = suave(0, 1.1), z = 1.02 + passou() * 0.006;
    if (filme.antes && k < 1) foto(filme.antes, { outra: nome, mistura: k, zoom: 1.03 }); else foto(nome, { claro: filme.antes ? 1 : k, zoom: z });
    const v = Math.min(suave(1, 1.8), 1 - suave(dura - 0.8, dura)); pinta(v, () => cartao.desenhaLegenda(texto, v, true));
    if (passou() > dura) seguinte();
  },
  abertura() {
    const some = 1 - suave(3.2, 3.9); foto('ab_ponto', { claro: 0.62 * some * suave(0, 0.5), zoom: 1.12 });
    umaVez('ponto', 0.7, () => som.toca('ponto', { vol: 0.9 }));
    const k = Math.min(suave(0.6, 0.9), some); pinta(k, () => cartao.desenhaAbertura(noite.numero, k));
    if (passou() > 4) entraNaSala();
  },

  recado(dt) { TELAS.noite(dt, true); },
  noite(dt, lendo = false) {
    if (folha) dt = 0;
    if (!lendo && dt) {
      let falta = dt * velocidade;
      while (falta > 0 && !noite.fim) { const p = Math.min(0.1, falta); noite.passa(p); falta -= p; }
      if (estado !== 'noite') return;
      ambiente.passa(dt);
    }
    if ((confere -= dt) <= 0) { confere = 0.3; confereSustos(); preparaCameras(noite, agora % 1000); }
    subida = noite.monitor ? Math.min(1, subida + dt / 0.24) : Math.max(0, subida - dt / 0.2);
    chiado = Math.max(0, chiado - dt * 3.2); falha = Math.max(0, falha - dt);
    recado = recadoAberto ? Math.min(1, recado + dt * 3.2) : 0;
    if (dt) sala.passa(dt, noite, mx, noite.monitor || recadoAberto, 0.4 + ajustes.sensivel * 0.12);
    const s = subida * subida * (3 - 2 * subida);
    if (s < 1) sala.desenha(noite, agora % 1000);
    if (!noite.apagao || s > 0) {
      const virou = desenhaMonitor(noite, { subida: s, chiado: falha > 0 ? 0.9 : 0.045 + chiado, falha: falha > 0 ? 0.7 : chiado * 0.6, t: agora % 1000, dt });
      if (virou === 'comeca') { tocaXote('radio', { em: 0.02 }); if (!progresso.viuFesta) { progresso.viuFesta = true; salva(); } } else if (virou === 'acaba') { paraXote(0.02); chiado = 1; }
    }
    const r = Math.round((1 - (1 - recado) ** 3) * 40) / 40, d = lendo || recadoAberto ? '' : dica();
    pinta([noite.hora, Math.ceil(noite.energia), noite.consumo, s > 0, !!noite.apagao, recadoAberto, r, d, recadoAberto && sobre].join(), () => {
      if (s === 0) cartao.desenhaAvisos(noite, d);
      if (recadoAberto) cartao.desenhaRecado(noite.numero, r, sobre);
    });
  },

  susto() {
    // um instante de escuro e silêncio, e aí ele vem
    const ultimo = `susto_${quemPegou}_${fotos.SUSTO_QUADROS - 1}`;
    if (!feitos.has('grito')) {
      if (passou() < 0.38 || (!fotos.pronta(ultimo) && passou() < 2.5)) { foto('ab_fachada', { claro: 0 }); pinta('', () => {}); return; }
      feitos.add('grito'); desde = agora; som.toca(quemPegou === 'raposa' ? 'susto_celeste' : 'susto_' + quemPegou, { vol: quemPegou === 'galinha' ? 2.2 : 1.5 });
    }
    const t = passou(), N = fotos.SUSTO_QUADROS, q = Math.floor(t * 25), n = q < N ? q : N - 4 + [0, 2, 1, 3][q % 4], forte = Math.min(1, t * 2);
    if (t < 1.22) foto(`susto_${quemPegou}_${String(n).padStart(2, '0')}`, { zoom: 1.05 + t * 0.05, desvio: [(Math.random() - 0.5) * 0.02 * forte, (Math.random() - 0.5) * 0.026 * forte], claro: 1.1 + Math.random() * 0.15, chiado: t > 1.08 ? 0.35 : 0 });
    else { foto('ab_fachada', { claro: 0, chiado: 1 }); umaVez('chuvisco', 0, () => { som.laco('chuvisco', 0.5, { em: 0.01 }); fotos.desarmaTudo(); fotos.pede('fim_' + quemPegou); }); }
    pinta('', () => {});
    if (t > 2.9) { som.laco('chuvisco', 0.04, { em: 0.6 }); som.laco('fundo', 0.35, { em: 2 }); vai('fim'); }
  },
  fim() {
    const k = suave(0.4, 1.8); foto('fim_' + quemPegou, { claro: k * 1.25, chiado: 0.05 + (1 - suave(0, 0.8)) * 0.85, zoom: 1.03 + Math.min(14, passou()) * 0.003 });
    pinta([k, sobre].join(), () => cartao.desenhaFim(quemPegou, noite.hora, k, sobre));
  },
  seis() {
    const virou = passou() > 2.6, dia = suave(4.4, 7.4), k = suave(2.9, 4), fecha = 1 - suave(9.6, 10.6);
    foto(virou ? 'seis_1' : 'seis_0', { outra: virou ? 'seis_2' : 'seis_0', mistura: dia, claro: suave(0.2, 1.8) * fecha, zoom: 1.03 + Math.min(12, passou()) * 0.004 });
    umaVez('tique', 2.6, () => som.toca('clique', { vol: 0.7, taxa: 0.8 })); umaVez('sino', 2.9, () => som.toca('sino', { vol: 0.9, eco: 0.25 })); umaVez('galo', 6.2, () => som.toca('galo', { vol: 0.4, pan: -0.2, eco: 0.5 }));
    pinta(k * fecha, () => cartao.desenhaSeis(k * fecha));
    if (passou() > 10.8) depoisDasSeis();
  },
  recibo() { foto('seis_2', { claro: 0.3 * suave(0, 1), zoom: 1.1 }); pinta(sobre, () => cartao.desenhaRecibo(noite.numero, sobre)); },
};

function olhaMouse() {
  sobre = cartao.alvoEm(mx * papel.width, my * papel.height);
  let mao = !!sobre || estado === 'entrar';
  if (jogando() && !recadoAberto) { const p = subida === 1 ? noTubo(mx, my) : null; mao = subida === 1 ? !!(p && cameraNoPonto(p)) : subida === 0 && !noite.apagao && !!sala.alvo(mx, my); }
  papel.style.cursor = mao ? 'pointer' : 'default';
}

let antes = 0;
function quadro(ms) {
  requestAnimationFrame(quadro);
  const dt = Math.max(0, Math.min(0.1, (ms - antes) / 1000)); antes = ms; agora += dt;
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
  get sala() { return sala; }, get subida() { return subida; }, get folha() { return folha; }, get ambiente() { return ambiente; }, progresso, fotos, som,
  get velocidade() { return velocidade; }, set velocidade(v) { velocidade = v; },
  comeca, abreMenu, vira(g) { sala.giro = g; }, mouse(x, y) { mx = x; my = y; }, clica(x, y) { mx = x; my = y; clica(); }, filme(n) { passaFilme(n ? FINAIS[n] : ABERTURA, abreMenu); },
  mexe(quem) { const b = noite.bichos[quem]; b.presa = 0; if (quem === 'urso') b.anda(noite); else b.age(noite); },
};

async function liga() {
  cartao.abreCartao(papel);
  await Promise.all(['400 40px Caprasimo', '700 40px "Courier Prime"', '400 40px "Courier Prime"', '400 40px VT323'].map((f) => document.fonts.load(f)));
  await fotos.abreTela(cena); aplicaAjustes();
  ajusta(); addEventListener('resize', ajusta); requestAnimationFrame(quadro);
  let feito = 0; const avanca = () => { carga = ++feito / (fotos.totalDeImagens + som.totalDeSons); };
  await Promise.all([fotos.carregaImagens(avanca), som.carregaSons(avanca)]);
  if (DEBUG) (await import('./teste.js')).abre(window.__jogo);
  vai('entrar');
}
liga().catch((e) => { console.error(e); cartao.limpa(papel.width / 1920); document.getElementById('erro').textContent = 'O jogo não abriu: ' + e.message; });
