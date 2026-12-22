// Tudo que é papel ou letra: o cartão de ponto (menu), a escala especial, os recados, o recibo e os avisos da sala.
// Desenha num canvas 2D por cima da cena, sempre em medidas de 1920 x 1080.

import { NOMES } from './regras.js';
import { papeis } from './imagens.js';
import { RECADOS, HOLERITES } from './recados.js';

const CREME = '#c9b48a', TINTA = '#33241a', TOMATE = '#6e1f16', MOSTARDA = '#c98a2b', VERDE = '#7c8a52';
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
  if (borda) { g.strokeStyle = 'rgba(7, 5, 3, 0.75)'; g.lineWidth = borda; g.lineJoin = 'round'; g.strokeText(t, x, y); }
  g.fillText(t, x, y); g.globalAlpha = 1;
}
function risco(x1, y1, x2, y2, cor = TINTA, larg = 2, apaga = 0.7) {
  g.globalAlpha = apaga; g.strokeStyle = cor; g.lineWidth = larg; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.globalAlpha = 1;
}
// Folha com foto de papel de verdade, borda irregular e sombra na mesa
function folha(x, y, w, h, giro, corte = 0) {
  g.translate(x + w / 2, y + h / 2); g.rotate(giro * Math.PI / 180); g.translate(-w / 2, -h / 2);
  const torto = (k) => Math.sin(k * 12.9 + w) * 1.6;
  g.beginPath(); g.moveTo(0, 0);
  for (let k = 1; k <= 20; k++) g.lineTo(w * k / 20, torto(k)); for (let k = 1; k <= 20; k++) g.lineTo(w + torto(k + 30), h * k / 20);
  for (let k = 1; k <= 20; k++) g.lineTo(w * (1 - k / 20), h + torto(k + 60)); for (let k = 1; k <= 20; k++) g.lineTo(torto(k + 90), h * (1 - k / 20));
  g.closePath();
  g.save(); g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 26; g.shadowOffsetX = -9; g.shadowOffsetY = 14; g.fillStyle = '#8a7850'; g.fill(); g.restore();
  g.save(); g.clip(); const p = papeis.papel; g.drawImage(p, 0, corte * p.height, p.width, p.height * Math.min(1 - corte, (h / w) * (p.width / p.height)), -4, -4, w + 8, h + 8); g.restore();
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

function paragrafo(t, x, y, larg, tam, alto) {
  g.font = `700 ${tam}px ${TEXTO}`; let linha = '';
  for (const p of t.split(' ')) { if (linha && g.measureText(linha + ' ' + p).width > larg) { letra(linha, x, y, tam); y += alto; linha = p; } else linha = linha ? linha + ' ' + p : p; }
  letra(linha, x, y, tam); return y + alto;
}

// ---------- menu ----------
const LINHAS = [['Segunda', '1ª noite'], ['Terça', '2ª noite'], ['Quarta', '3ª noite'], ['Quinta', '4ª noite'], ['Sexta', '5ª noite']];

export function desenhaMenu(progresso, sobre, novo) {
  letra('Vagalume', 128, 212, 148, CREME, { fonte: TITULO, peso: 400 });
  letra('Pizza e forró. Turno da noite.', 858, 274, 27, CREME, { apaga: 0.7, lado: 'right' });
  g.save(); folha(136, 318, 640, 690, -1.6);
  letra('CARTÃO DE PONTO', 44, 62, 33, TOMATE); letra('nº 0412', 596, 62, 24, TINTA, { lado: 'right', apaga: 0.75 });
  letra('Função: vigia', 44, 100, 24); letra('Entrada', 356, 146, 20, TINTA, { apaga: 0.7 }); letra('Saída', 508, 146, 20, TINTA, { apaga: 0.7 });
  risco(40, 116, 600, 116); risco(334, 126, 334, 556); risco(474, 126, 474, 556); risco(40, 156, 600, 156);
  LINHAS.forEach(([dia, noite], i) => {
    const y = 202 + i * 58, n = i + 1, aberta = n <= progresso.aberta, feita = progresso.feitas.includes(n), nome = 'noite' + n;
    if (sobre === nome && aberta) { g.globalAlpha = 0.16; g.fillStyle = MOSTARDA; g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.6; g.fillRect(40, y - 40, 560, 54); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
    letra(noite, 48, y, 29, TINTA, { apaga: aberta ? 1 : 0.35 }); letra(dia, 214, y, 23, TINTA, { apaga: aberta ? 0.75 : 0.28 });
    if (aberta) letra('00:00', 360, y, 29); if (aberta) alvo(nome, 40, y - 40, 560, 54);
    if (feita && novo !== n) carimboFixo('c' + n, '06:00', 538, y - 9, 29, (n * 37) % 11 - 5, 1, n + 3);
    risco(40, y + 16, 600, y + 16, TINTA, 1, 0.45);
  });
  const y6 = 202 + 5 * 58, aberta6 = progresso.aberta >= 6;
  if (sobre === 'noite6' && aberta6) { g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.6; g.fillStyle = MOSTARDA; g.fillRect(40, y6 - 40, 560, 54); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
  letra('Hora extra', 48, y6, 29, TOMATE, { apaga: aberta6 ? 1 : 0.35 }); if (aberta6) { letra('00:00', 360, y6, 29); alvo('noite6', 40, y6 - 40, 560, 54); }
  if (progresso.feitas.includes(6) && novo !== 6) carimboFixo('c6', '06:00', 538, y6 - 9, 29, 4, 1, 12);
  risco(40, y6 + 16, 600, y6 + 16, TINTA, 1, 0.45); risco(40, 562, 600, 562);
  const especial = progresso.aberta >= 7;
  letra('Escala especial', 48, 612, 27, TINTA, { apaga: especial ? 1 : 0.35 }); if (especial) { alvo('escala', 40, 580, 270, 46); if (sobre === 'escala') risco(48, 620, 292, 620, TOMATE, 3, 0.9); }
  letra('segunda via', 598, 612, 22, TINTA, { lado: 'right', apaga: 0.6 }); alvo('apaga', 440, 584, 164, 44); if (sobre === 'apaga') risco(452, 619, 598, 619, TOMATE, 2, 0.9);
  if (sobre === 'apaga') letra('rasga este cartão e começa outro', 598, 652, 18, TOMATE, { lado: 'right' });
  g.restore();
  const n = Math.min(progresso.aberta, 6); letra(progresso.feitas.length ? `Próximo turno: ${n === 6 ? 'hora extra' : n + 'ª noite'}` : 'Clique na 1ª noite para bater o ponto', 860, 1006, 24, CREME, { apaga: 0.6 });}
export function carimbaMenu(n, k) {    // o carimbo da noite que acabou de ser vencida desce no cartão
  const y = (n === 6 ? 202 + 5 * 58 : 202 + (n - 1) * 58) - 9; g.save(); g.translate(136 + 320, 318 + 345); g.rotate(-1.6 * Math.PI / 180); g.translate(-320, -345);
  const s = 1 + (1 - k) * 0.9; g.translate(538, y); g.scale(s, s); carimbo('06:00', 0, 0, 29, -4, k, n + 3); g.restore();
}

// ---------- escala especial (7ª noite) ----------
export function desenhaEscala(niveis, sobre) {
  letra('Escala especial', 128, 166, 92, CREME, { fonte: TITULO, peso: 400 });
  letra('De 0 (parado) a 20 (não para). Use as setas ou a roda do mouse.', 134, 218, 26, CREME, { apaga: 0.7 });
  Object.keys(NOMES).forEach((q, i) => {
    g.save(); folha(128 + i * 418, 282 + [0, 14, -8, 10][i], 372, 560, [-1.4, 0.9, -0.5, 1.7][i], (i * 0.13) % 0.4);
    const f = papeis['ficha_' + q]; g.save(); g.translate(52, 46); g.fillStyle = '#d9cfb4'; g.fillRect(-10, -10, 200, 262); g.drawImage(f, 0, 0, 180, 240); g.restore();
    letra('Ficha', 254, 74, 21, TINTA, { apaga: 0.7 }); letra('nº ' + (i + 1), 254, 102, 21, TINTA, { apaga: 0.7 });
    letra(NOMES[q], 42, 344, 34, TOMATE); letra({ urso: 'sanfona', coelho: 'triângulo', galinha: 'zabumba', raposa: 'marionete' }[q], 42, 374, 23, TINTA, { apaga: 0.75 }); risco(40, 392, 332, 392);
    letra(String(niveis[q]).padStart(2, '0'), 186, 480, 78, TINTA, { lado: 'center' });
    for (const [s, nome] of [[-1, 'menos_'], [1, 'mais_']]) { const x = 186 + s * 108, y = 454; g.fillStyle = sobre === nome + q ? TOMATE : TINTA; g.beginPath(); g.moveTo(x + s * 22, y); g.lineTo(x - s * 13, y - 25); g.lineTo(x - s * 11, y + 24); g.closePath(); g.fill(); alvo(nome + q, x - 42, y - 46, 84, 92); }
    letra('nível', 186, 522, 21, TINTA, { lado: 'center', apaga: 0.7 }); g.restore();
  });
  // Tiras de papel rasgadas do mesmo bloco das fichas
  const tira = (nome, t, x, y, w, giro, corte) => {
    g.save(); folha(x, y, w, 74, giro, corte);
    const cor = sobre === nome ? TOMATE : TINTA;
    letra(t, w / 2, 47, 30, cor, { lado: 'center' }); if (sobre === nome) risco(26, 58, w - 26, 58, cor);
    alvo(nome, 0, 0, w, 74); g.restore();
  };
  tira('volta', 'Voltar', 132, 930, 176, 1.1, 0.1); tira('vintes', 'Tudo no 20', 1122, 936, 250, -0.8, 0.5); tira('bate', 'Bater o ponto', 1440, 926, 306, 0.7, 0.75);
}

// ---------- recado do Osvaldo ----------
export function desenhaRecado(numero, k, sobre) {
  const r = RECADOS[numero]; if (!r) return;
  const longo = numero === 1, h = longo ? 880 : 640;
  g.save(); folha(1010, (1080 - h) / 2 + (1 - k) * 900, 720, h, 1.3 + (1 - k) * 5);
  let y = 72; r.linhas.forEach((l, i) => { const cab = numero === 6 && i === 0; if (cab) { letra(l, 50, y, 32, TOMATE); y += 52; } else y = paragrafo(l, 50, y, 622, longo ? 25 : 28, longo ? 33 : 38) + (longo ? 13 : 20); });
  letra(r.de, 660, h - 74, 30, TINTA, { lado: 'right' });
  letra('guardar', 50, h - 34, 26, sobre === 'guarda' ? TOMATE : TINTA); risco(50, h - 26, 162, h - 26, sobre === 'guarda' ? TOMATE : TINTA); alvo('guarda', -900, -400, 2600, 2000); g.restore();
}

export function desenhaRecibo(numero, sobre) {
  const r = HOLERITES[numero]; g.save(); folha(250, 210, 860, 610, -2.1, 0.1);
  letra('PIZZARIA VAGALUME LTDA.', 56, 76, 26, TINTA, { apaga: 0.8 }); letra(r.titulo, 56, 134, 44, TOMATE); risco(56, 158, 804, 158);
  r.linhas.forEach(([a, b], i) => { const y = 218 + i * 58; letra(a, 56, y, 29); letra(b, 804, y, 29, TINTA, { lado: 'right' }); risco(56, y + 16, 804, y + 16, TINTA, 1, 0.4); });
  paragrafo(r.pe, 56, 510, 520, 26, 34); carimboFixo('r' + numero, numero === 7 ? 'DISPENSADO' : 'PAGO', 690, 520, 46, -9, 1, numero * 7); g.restore();
  letra('clique para voltar ao cartão', 250, 924, 26, CREME, { apaga: sobre ? 1 : 0.6 }); alvo('volta', 0, 0, 1920, 1080);
}

// ---------- por cima da sala ----------
export function desenhaAvisos(noite) {
  if (noite.apagao) return;
  letra(noite.hora === 0 ? '12 AM' : noite.hora + ' AM', 1868, 74, 46, CREME, { lado: 'right', apaga: 0.88, borda: 7 });
  letra(noite.numero === 7 ? 'escala especial' : noite.numero === 6 ? 'hora extra' : noite.numero + 'ª noite', 1866, 108, 25, CREME, { lado: 'right', apaga: 0.7, borda: 5 });
  letra('Energia ' + Math.ceil(noite.energia) + '%', 52, 954, 33, noite.energia < 15 ? '#c4543c' : CREME, { apaga: 0.92, borda: 7 });
  letra('Gasto', 52, 1000, 25, CREME, { apaga: 0.75, borda: 5 });
  for (let i = 0; i < noite.consumo; i++) { g.fillStyle = [VERDE, VERDE, MOSTARDA, '#a5392a', '#a5392a'][i]; g.fillRect(142 + i * 21, 981, 14, 23); }
}

export function desenhaAbertura(numero, k) {
  letra('12 AM', 190, 520, 96, CREME, { apaga: k }); letra(numero === 7 ? 'Escala especial' : numero === 6 ? 'Hora extra' : numero + 'ª noite', 194, 580, 38, CREME, { apaga: k * 0.7 });
}
export function desenhaSeis(k) { letra('6 AM', 800, 1004, 160, CREME, { fonte: TITULO, peso: 400, apaga: k }); }
export function desenhaFim(quem, hora, k) {
  letra('Fim de jogo', 128, 846, 104, CREME, { fonte: TITULO, peso: 400, apaga: k }); letra(`${NOMES[quem]} chegou ${hora === 0 ? 'à meia-noite' : hora === 1 ? 'à 1 hora' : `às ${hora} horas`}.`, 134, 900, 30, CREME, { apaga: k * 0.75 });
  letra('clique para voltar', 134, 980, 24, CREME, { apaga: k * 0.5 }); alvo('volta', 0, 0, 1920, 1080);
}
export function desenhaCarga(k, espera) {
  letra('Vagalume', 128, 900, 84, CREME, { fonte: TITULO, peso: 400 }); letra(espera ? 'clique para entrar' : `ligando o gerador, ${Math.round(k * 100)}%`, 134, 954, 27, CREME, { apaga: 0.7 });
}
