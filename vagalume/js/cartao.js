// Tudo que é papel ou letra: o cartão de ponto (menu), a escala especial, os recados, o recibo, a regulagem e os avisos da sala.
// Desenha num canvas 2D por cima da cena, sempre em medidas de 1920 x 1080.

import { NOMES } from './regras.js';
import { papeis } from './imagens.js';
import { RECADOS, HOLERITES, DIAS } from './recados.js';

const CREME = '#d6c39a', TINTA = '#33241a', TOMATE = '#7a2217', MOSTARDA = '#c98a2b', VERDE = '#8d9a5c';
const TITULO = 'Caprasimo', TEXTO = '"Courier Prime"';
let g;
let alvos = [];                 // áreas clicáveis do quadro atual

export function abreCartao(canvas) { g = canvas.getContext('2d'); }
export function limpa(escala) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height); g.setTransform(escala, 0, 0, escala, 0, 0); alvos = []; }

// ---------- alvos do mouse ----------
function alvo(nome, x, y, w, h) {
  const m = g.getTransform(), e = m.inverse();
  alvos.push({ nome, dentro: (px, py) => { const lx = e.a * px + e.c * py + e.e, ly = e.b * px + e.d * py + e.f; return lx >= x && ly >= y && lx <= x + w && ly <= y + h; } });
}
export function alvoEm(px, py) { return alvos.findLast((a) => a.dentro(px, py))?.nome || null; }

// ---------- papel, letra e carimbo ----------
function letra(t, x, y, tam, cor = TINTA, { fonte = TEXTO, peso = 700, lado = 'left', apaga = 1, borda = 0 } = {}) {
  g.font = `${peso} ${tam}px ${fonte}`; g.fillStyle = cor; g.textAlign = lado; g.textBaseline = 'alphabetic'; g.globalAlpha = apaga;
  if (borda) { g.strokeStyle = 'rgba(7, 5, 3, 0.8)'; g.lineWidth = borda; g.lineJoin = 'round'; g.strokeText(t, x, y); }
  g.fillText(t, x, y); g.globalAlpha = 1;
}
function risco(x1, y1, x2, y2, cor = TINTA, larg = 2, apaga = 0.7) {
  g.globalAlpha = apaga; g.strokeStyle = cor; g.lineWidth = larg; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.globalAlpha = 1;
}
// marca-texto em cima da linha que está debaixo do mouse
function grifa(x, y, w, h) { g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.6; g.fillStyle = MOSTARDA; g.fillRect(x, y, w, h); g.restore(); }

// Folha com foto de papel de verdade, borda irregular e sombra na mesa
function folha(x, y, w, h, giro, corte = 0) {
  g.translate(x + w / 2, y + h / 2); g.rotate(giro * Math.PI / 180); g.translate(-w / 2, -h / 2);
  const torto = (k) => Math.sin(k * 12.9 + w) * 1.6;
  g.beginPath(); g.moveTo(0, 0);
  for (let k = 1; k <= 20; k++) g.lineTo(w * k / 20, torto(k)); for (let k = 1; k <= 20; k++) g.lineTo(w + torto(k + 30), h * k / 20);
  for (let k = 1; k <= 20; k++) g.lineTo(w * (1 - k / 20), h + torto(k + 60)); for (let k = 1; k <= 20; k++) g.lineTo(torto(k + 90), h * (1 - k / 20));
  g.closePath();
  g.save(); g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 26; g.shadowOffsetX = -9; g.shadowOffsetY = 14; g.fillStyle = '#8a7850'; g.fill(); g.restore();
  g.save(); g.clip(); const p = papeis.papel; g.drawImage(p, 0, corte * p.height, p.width, p.height * Math.min(1 - corte, (h / w) * (p.width / p.height)), -4, -4, w + 8, h + 8);
  g.globalCompositeOperation = 'screen'; g.fillStyle = 'rgba(214, 178, 112, 0.34)'; g.fillRect(-4, -4, w + 8, h + 8); g.restore();     // a luz da luminária em cima da folha
}
// Carimbo de borracha: tinta falhada, nunca reto
function carimbo(t, x, y, tam, giro, forca = 1, semente = 1) {
  const c = document.createElement('canvas'), k = c.getContext('2d'); k.font = `700 ${tam}px ${TEXTO}`; const w = k.measureText(t).width + tam * 0.7, h = tam * 1.35; c.width = w + 8; c.height = h + 8;
  k.font = `700 ${tam}px ${TEXTO}`; k.strokeStyle = k.fillStyle = TOMATE; k.lineWidth = tam * 0.08; k.strokeRect(5, 5, w - 2, h - 2); k.textBaseline = 'middle'; k.fillText(t, 4 + tam * 0.35, h / 2 + tam * 0.1);
  k.globalCompositeOperation = 'destination-out'; let s = semente * 9301; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < w * h / 34; i++) { k.globalAlpha = r() * 0.8; k.fillRect(r() * w, r() * h, 1 + r() * 2.4, 1 + r() * 2); }
  g.save(); g.translate(x, y); g.rotate(giro * Math.PI / 180); g.globalAlpha = 0.86 * forca; g.globalCompositeOperation = 'multiply'; g.drawImage(c, -c.width / 2, -c.height / 2); g.restore();
}
const guardados = new Map();     // o carimbo é sorteado uma vez só
function carimboFixo(chave, ...args) { if (!guardados.has(chave)) guardados.set(chave, args); carimbo(...guardados.get(chave)); }

function linhas(t, larg, tam) {
  g.font = `700 ${tam}px ${TEXTO}`; const l = ['']; for (const p of t.split(' ')) { const junto = l.at(-1) ? l.at(-1) + ' ' + p : p; if (l.at(-1) && g.measureText(junto).width > larg) l.push(p); else l[l.length - 1] = junto; }
  return l;
}
function paragrafo(t, x, y, larg, tam, alto) { for (const l of linhas(t, larg, tam)) { letra(l, x, y, tam); y += alto; } return y; }

// Tira de papel rasgada que serve de botão
function tira(nome, t, x, y, w, giro, corte, sobre) {
  g.save(); folha(x, y, w, 74, giro, corte);
  const cor = sobre === nome ? TOMATE : TINTA;
  letra(t, w / 2, 47, 30, cor, { lado: 'center' }); if (sobre === nome) risco(26, 58, w - 26, 58, cor);
  alvo(nome, 0, 0, w, 74); g.restore();
}

// ---------- menu ----------
const CARTAO = { x: 66, y: 330, w: 540, h: 716, giro: -1.6, linha: 178, passo: 56 };
export function desenhaMenu(progresso, sobre, novo, rasgar) {
  const c = CARTAO, w = c.w;
  g.save(); folha(c.x, c.y, w, c.h, c.giro);
  letra('CARTÃO DE PONTO', 34, 54, 30, TOMATE); letra('nº 0412', w - 34, 54, 22, TINTA, { lado: 'right', apaga: 0.75 });
  letra('Função: vigia', 34, 90, 22); letra('Entrada', 288, 128, 18, TINTA, { apaga: 0.75 }); letra('Saída', 408, 128, 18, TINTA, { apaga: 0.75 });
  risco(30, 104, w - 30, 104); risco(274, 112, 274, 492); risco(394, 112, 394, 492); risco(30, 138, w - 30, 138);
  for (let n = 1; n <= 6; n++) {
    const y = c.linha + (n - 1) * c.passo, aberta = n <= progresso.aberta, nome = 'noite' + n;
    if (aberta) { if (sobre === nome) grifa(30, y - 37, w - 60, 52); alvo(nome, 30, y - 37, w - 60, 52); letra('00:00', 288, y, 27); }
    letra(n === 6 ? 'Hora extra' : n + 'ª noite', 38, y, 27, n === 6 ? TOMATE : TINTA, { apaga: aberta ? 1 : 0.35 });
    if (n < 6) letra(DIAS[n], 172, y, 19, TINTA, { apaga: aberta ? 0.75 : 0.28 });
    if (progresso.feitas.includes(n) && novo !== n) carimboFixo('c' + n, '06:00', 452, y - 9, 27, (n * 37) % 11 - 5, 1, n + 3);
    risco(30, y + 16, w - 30, y + 16, TINTA, 1, 0.45);
  }
  const item = (nome, t, y, pode = true) => { letra(t, 38, y, 26, sobre === nome ? TOMATE : TINTA, { apaga: pode ? 1 : 0.35 }); if (!pode) return; g.font = `700 26px ${TEXTO}`; const l = g.measureText(t).width; alvo(nome, 30, y - 32, l + 20, 44); if (sobre === nome) risco(38, y + 7, 38 + l, y + 7, TOMATE, 3, 0.9); };
  item('escala', 'Escala especial', 540, progresso.aberta >= 7); item('regulagem', 'Regulagem', 588); item('rasga', rasgar ? 'Clique de novo para rasgar' : 'Segunda via', 636);
  if (sobre === 'rasga') letra('rasga este cartão e começa outro', 38, 676, 18, TOMATE);
  else if (progresso.viuFesta) letra('24/06/88, 00:12. Eu vi.', 38, 682, 20, '#2c3a56', { apaga: 0.85 });
  g.restore();
}
export function carimbaMenu(n, k) {    // o carimbo da noite que acabou de ser vencida desce no cartão
  const c = CARTAO; g.save(); g.translate(c.x + c.w / 2, c.y + c.h / 2); g.rotate(c.giro * Math.PI / 180); g.translate(-c.w / 2, -c.h / 2);
  const s = 1 + (1 - k) * 0.9; g.translate(452, c.linha + (n - 1) * c.passo - 9); g.scale(s, s); carimbo('06:00', 0, 0, 27, -4, k, n + 3); g.restore();
}

// ---------- regulagem (opções) e intervalo (pausa) ----------
const REGUA = [['volume', 'Volume'], ['sensivel', 'Giro da cabeça'], ['brilho', 'Brilho']];
export function desenhaRegulagem(ajustes, telaCheia, sobre) {
  g.save(); g.globalAlpha = 0.55; g.fillStyle = '#080503'; g.fillRect(0, 0, 1920, 1080); g.restore();
  alvos = []; g.save(); folha(560, 190, 800, 660, 0.9, 0.2);
  letra('Regulagem', 60, 96, 58, TOMATE, { fonte: TITULO, peso: 400 }); risco(60, 122, 740, 122);
  REGUA.forEach(([nome, t], i) => {
    const y = 200 + i * 92; letra(t, 60, y, 30);
    for (let k = 1; k <= 10; k++) {                       // dez casas, preenchidas a caneta
      const x = 372 + (k - 1) * 36; g.strokeStyle = TINTA; g.lineWidth = 2; g.globalAlpha = 0.8; g.strokeRect(x, y - 28, 25, 32); g.globalAlpha = 1;
      if (k <= ajustes[nome]) { g.strokeStyle = sobre === `${nome}_${k}` ? TOMATE : '#2c3a56'; g.lineWidth = 4; g.lineCap = 'round'; for (let r = 0; r < 4; r++) { g.beginPath(); g.moveTo(x + 3 + (k * 7 + r) % 3, y - 20 + r * 6.4); g.lineTo(x + 22 - (k * 5 + r * 3) % 4, y - 25 + r * 6.4 + (k + r) % 3); g.stroke(); } }
      alvo(`${nome}_${k}`, x - 5, y - 40, 36, 56);
    }
    risco(60, y + 26, 740, y + 26, TINTA, 1, 0.4);
  });
  const y = 200 + 3 * 92; letra('Tela cheia', 60, y, 30); letra(telaCheia ? 'sim' : 'não', 372, y, 30, sobre === 'cheia' ? TOMATE : '#2c3a56'); alvo('cheia', 360, y - 40, 120, 56); risco(60, y + 26, 740, y + 26, TINTA, 1, 0.4);
  letra('M corta o som. F troca a tela cheia. Esc para o relógio.', 60, 560, 20, TINTA, { apaga: 0.75 });
  letra('pronto', 740, 618, 30, sobre === 'pronto' ? TOMATE : TINTA, { lado: 'right' }); risco(634, 627, 740, 627, sobre === 'pronto' ? TOMATE : TINTA); alvo('pronto', 610, 580, 150, 60);
  g.restore();
}
export function desenhaPausa(sobre) {
  g.save(); g.globalAlpha = 0.6; g.fillStyle = '#080503'; g.fillRect(0, 0, 1920, 1080); g.restore(); alvos = [];
  letra('Intervalo', 148, 420, 104, CREME, { fonte: TITULO, peso: 400 }); letra('O relógio está parado. Os bonecos também.', 154, 474, 28, CREME, { apaga: 0.8 });
  tira('volta', 'Voltar ao turno', 150, 540, 330, -0.8, 0.1, sobre); tira('regulagem', 'Regulagem', 168, 636, 250, 0.9, 0.45, sobre); tira('larga', 'Largar o turno', 146, 734, 310, -0.5, 0.7, sobre);
}

// ---------- escala especial (7ª noite) ----------
export function desenhaEscala(niveis, sobre) {
  letra('Escala especial', 128, 166, 92, CREME, { fonte: TITULO, peso: 400 });
  letra('De 0 (parado) a 20 (não para). Use as setas ou a roda do mouse.', 134, 218, 26, CREME, { apaga: 0.8 });
  Object.keys(NOMES).forEach((q, i) => {
    g.save(); folha(128 + i * 418, 282 + [0, 14, -8, 10][i], 372, 560, [-1.4, 0.9, -0.5, 1.7][i], (i * 0.13) % 0.4);
    const f = papeis['ficha_' + q]; g.save(); g.translate(52, 46); g.fillStyle = '#d9cfb4'; g.fillRect(-10, -10, 200, 262); g.drawImage(f, 0, 0, 180, 240); g.restore();
    letra('Ficha', 254, 74, 21, TINTA, { apaga: 0.7 }); letra('nº ' + (i + 1), 254, 102, 21, TINTA, { apaga: 0.7 });
    letra(NOMES[q], 42, 344, 34, TOMATE); letra({ urso: 'sanfona', coelho: 'triângulo', galinha: 'zabumba', raposa: 'marionete' }[q], 42, 374, 23, TINTA, { apaga: 0.75 }); risco(40, 392, 332, 392);
    letra(String(niveis[q]).padStart(2, '0'), 186, 480, 78, TINTA, { lado: 'center' });
    for (const [s, nome] of [[-1, 'menos_'], [1, 'mais_']]) { const x = 186 + s * 108, y = 454; g.fillStyle = sobre === nome + q ? TOMATE : TINTA; g.beginPath(); g.moveTo(x + s * 22, y); g.lineTo(x - s * 13, y - 25); g.lineTo(x - s * 11, y + 24); g.closePath(); g.fill(); alvo(nome + q, x - 42, y - 46, 84, 92); }
    letra('nível', 186, 522, 21, TINTA, { lado: 'center', apaga: 0.7 }); g.restore();
  });
  tira('volta', 'Voltar', 132, 930, 176, 1.1, 0.1, sobre); tira('vintes', 'Tudo no 20', 1122, 936, 250, -0.8, 0.5, sobre); tira('bate', 'Bater o ponto', 1440, 926, 306, 0.7, 0.75, sobre);
}

// ---------- recado do Osvaldo ----------
export function desenhaRecado(numero, k, sobre) {
  const r = RECADOS[numero]; if (!r) return;
  const longo = numero === 1, tam = longo ? 25 : 27, alto = longo ? 33 : 36, vao = longo ? 13 : 18;
  const h = 150 + r.linhas.reduce((s, l) => s + linhas(l, 622, tam).length * alto + vao, 0) + 60;
  g.save(); folha(1010, (1080 - h) / 2 + (1 - k) * 900, 720, h, 1.3 + (1 - k) * 5);
  let y = 72; r.linhas.forEach((l, i) => { if (numero === 6 && i === 0) { letra(l, 50, y, 32, TOMATE); y += 52; } else y = paragrafo(l, 50, y, 622, tam, alto) + vao; });
  letra(r.de, 660, h - 74, 30, TINTA, { lado: 'right' });
  letra('guardar', 50, h - 34, 26, sobre === 'guarda' ? TOMATE : TINTA); risco(50, h - 26, 162, h - 26, sobre === 'guarda' ? TOMATE : TINTA); alvo('guarda', -900, -400, 2600, 2000); g.restore();
}

export function desenhaRecibo(numero, sobre) {
  const r = HOLERITES[numero]; g.save(); folha(250, 210, 860, 610, -2.1, 0.1);
  letra('PIZZARIA VAGALUME LTDA.', 56, 76, 26, TINTA, { apaga: 0.8 }); letra(r.titulo, 56, 134, 44, TOMATE); risco(56, 158, 804, 158);
  r.linhas.forEach(([a, b], i) => { const y = 218 + i * 58; letra(a, 56, y, 29); letra(b, 804, y, 29, TINTA, { lado: 'right' }); risco(56, y + 16, 804, y + 16, TINTA, 1, 0.4); });
  paragrafo(r.pe, 56, 510, 520, 26, 34); carimboFixo('r' + numero, r.carimbo, 690, 520, 46, -9, 1, numero * 7); g.restore();
  letra('clique para voltar ao cartão', 250, 924, 26, CREME, { apaga: sobre ? 1 : 0.7, borda: 5 }); alvo('volta', 0, 0, 1920, 1080);
}

// ---------- por cima da sala ----------
export function desenhaAvisos(noite, dica) {
  if (noite.apagao) return;
  letra(noite.hora === 0 ? '12 AM' : noite.hora + ' AM', 1868, 78, 50, CREME, { lado: 'right', borda: 8 });
  letra(noite.numero === 7 ? 'escala especial' : noite.numero === 6 ? 'hora extra' : noite.numero + 'ª noite', 1866, 114, 27, CREME, { lado: 'right', apaga: 0.85, borda: 6 });
  letra('Energia ' + Math.ceil(noite.energia) + '%', 52, 954, 36, noite.energia < 15 ? '#e0654a' : CREME, { borda: 8 });
  letra('Gasto', 52, 1002, 27, CREME, { apaga: 0.85, borda: 6 });
  for (let i = 0; i < noite.consumo; i++) { g.fillStyle = 'rgba(7,5,3,.8)'; g.fillRect(147 + i * 23, 978, 20, 29); g.fillStyle = [VERDE, VERDE, MOSTARDA, '#b8432f', '#b8432f'][i]; g.fillRect(150 + i * 23, 981, 14, 23); }
  if (dica) letra(dica, 960, 1000, 28, CREME, { lado: 'center', apaga: 0.92, borda: 8 });
}

export function desenhaAbertura(numero, k) {
  letra('12 AM', 148, 880, 120, CREME, { apaga: k, borda: 6 }); letra(numero === 7 ? 'Escala especial' : numero === 6 ? 'Sábado, hora extra' : `${DIAS[numero]}, ${numero}ª noite`, 154, 940, 38, CREME, { apaga: k * 0.9, borda: 6 });
}
export function desenhaLegenda(t, k, pula) {
  linhas(t, 1240, 36).forEach((l, i, todas) => letra(l, 148, 952 - (todas.length - 1 - i) * 48, 36, CREME, { apaga: k, borda: 8 }));
  if (pula) letra('clique para seguir', 1772, 1012, 22, CREME, { lado: 'right', apaga: 0.55 * k, borda: 5 });
}
export function desenhaSeis(k) { letra('6 AM', 232, 318, 200, CREME, { fonte: TITULO, peso: 400, apaga: k, borda: 10 }); }
export function desenhaFim(quem, hora, k, sobre) {
  letra('Fim de jogo', 96, 560, 76, CREME, { fonte: TITULO, peso: 400, apaga: k, borda: 8 }); letra(`${NOMES[quem]} chegou ${hora === 0 ? 'à meia-noite' : hora === 1 ? 'à 1 hora' : `às ${hora} horas`}.`, 102, 616, 28, CREME, { apaga: k * 0.9, borda: 6 });
  if (k < 1) return;
  tira('denovo', 'Bater o ponto de novo', 98, 690, 440, -0.7, 0.3, sobre); tira('volta', 'Voltar ao cartão', 112, 786, 340, 0.8, 0.6, sobre);
}
export function desenhaCarga(k, espera) {
  letra(espera ? 'clique para entrar' : `ligando o gerador, ${Math.round(k * 100)}%`, 148, 980, 34, CREME, { apaga: 0.95, borda: 8 });
}
