// O monitor das câmeras: qual imagem cada câmera mostra, a planta da pizzaria e as letras por cima.

import { CAMERAS } from './regras.js';
import { textura, tela, pede, existe, pronta } from './imagens.js';

const W = 1280, H = 632;                                   // tamanho da camada de letras
const FOSFORO = '#d2e0d4', APAGADO = '#7f9186';

// Planta da Vagalume, a mesma do papel pregado no mural da sala: [x, y, largura, altura]
const X0 = 928, Y0 = 300, K = 0.335, comodo = (x1, y1, x2, y2) => [X0 + (x1 - 102) * K, Y0 + (y1 - 102) * K, (x2 - x1) * K, (y2 - y1) * K].map(Math.round);
const PLANTA = {
  palco: comodo(102, 102, 461, 329), oficina: comodo(461, 102, 640, 329), banheiros: comodo(640, 102, 905, 272), fliperama: comodo(674, 272, 905, 568),
  salao: comodo(102, 329, 461, 705), cozinha: comodo(461, 329, 674, 522), teatrinho: comodo(461, 522, 674, 750), despensa: comodo(674, 568, 905, 740),
  varanda: comodo(102, 705, 257, 921), tanque: comodo(257, 705, 461, 921),
};
const SALA = comodo(461, 750, 717, 933);
// passagens entre os cômodos, em medidas da planta: [x, y, comprimento, deitada?]
const VAOS = [[230, 329, 90, 1], [461, 180, 60, 0], [461, 400, 60, 0], [674, 400, 60, 0], [700, 272, 60, 1], [461, 610, 60, 0], [820, 568, 50, 1], [160, 705, 60, 1], [257, 800, 60, 0], [461, 820, 60, 0], [717, 740, 0, 0]];

const papel = document.createElement('canvas');
papel.width = W; papel.height = H;
const g = papel.getContext('2d');
let letras = null, desenhado = '', olhando = 0, qual = '', festa = 0, ultima = null;

// A festa de 24 de junho de 1988: aparece na câmera do salão à meia-noite e doze, a hora em que a luz caiu
export const FESTA = { de: 17, ate: 21.5 };
export const vendoFesta = () => festa > 0;

// ---------- que foto mostrar ----------
export function imagemDa(camera, noite, tempo) {
  const b = noite.bichos, em = (q) => b[q].lugar === camera, perto = (q) => { const n = `cam_${camera}_${q}`; return b[q].perto && existe(n + '2') ? n + '2' : n; };
  if (camera === 'salao' && noite.tempo > FESTA.de && noite.tempo < FESTA.ate && !noite.apagao) return 'cam_festa88';
  if (camera === 'palco') {
    const c = em('coelho'), g_ = em('galinha'), u = em('urso');
    if (u && c && g_) return olhando > 9 && Math.floor(tempo / 5) % 3 === 0 ? 'cam_palco_encaram' : 'cam_palco_todos';     // quem olha demais é olhado de volta
    if (c) return 'cam_palco_urso_coelho';
    if (g_) return 'cam_palco_urso_galinha';
    if (u) return Math.floor(tempo / 7) % 6 === 4 ? 'cam_palco_encara' : 'cam_palco_urso';
    return 'cam_palco_vazio';
  }
  if (camera === 'teatrinho') return 'cam_teatrinho_' + b.raposa.fase;
  if (camera === 'varanda' && b.raposa.fase === 3 && b.raposa.visto) return 'cam_varanda_raposa' + Math.max(0, Math.min(7, Math.floor((1.9 - b.raposa.corrida) / 0.23)));
  if (camera === 'salao' && em('coelho') && em('galinha')) return 'cam_salao_dois';
  const quem = camera === 'despensa' ? ['urso', 'galinha'] : ['coelho', 'galinha', 'urso'];
  const achou = quem.find((q) => em(q) && existe(`cam_${camera}_${q}`));
  if (achou) return perto(achou);
  return 'cam_' + camera + '_' + (camera === 'oficina' && Math.floor(tempo / 11) % 9 === 5 ? 'encaram' : 'vazio');
}

// ---------- letras e planta ----------
function escreve(noite, pisca) {
  const forca = Math.ceil(noite.energia), chave = [noite.camera, noite.hora, pisca, forca, noite.consumo, festa > 0].join();
  if (chave === desenhado) return;
  desenhado = chave;
  const c = CAMERAS[noite.camera];
  g.clearRect(0, 0, W, H);
  g.textBaseline = 'alphabetic'; g.fillStyle = FOSFORO; g.strokeStyle = FOSFORO; g.lineJoin = 'miter';
  const letra = (px, texto, x, y, lado = 'left', contorno = true) => {
    g.font = `${px}px VT323`; g.textAlign = lado;
    if (contorno) { g.save(); g.strokeStyle = 'rgba(8,10,8,.8)'; g.lineWidth = 9; g.lineJoin = 'round'; g.strokeText(texto, x, y); g.restore(); }
    g.fillText(texto, x, y);
  };
  letra(64, `CAM ${c.n}`, 74, 92);
  letra(42, c.nome, 74, 130);
  if (pisca) { g.beginPath(); g.arc(1190, 74, 9, 0, 7); g.fill(); }
  letra(38, 'GRAVANDO', 1168, 86, 'right');
  letra(58, festa > 0 ? '24/06/88  00:12' : noite.hora ? noite.hora + ' AM' : '12 AM', 1200, 138, 'right');
  letra(42, `FORÇA ${forca}%`, 74, 536);
  for (let i = 0; i < noite.consumo; i++) g.fillRect(74 + i * 24, 550, 16, 22);
  if (c.surda) { letra(64, 'SEM IMAGEM', 250, 320); letra(42, 'SÓ ÁUDIO', 250, 360); }

  const caixa = ([x, y, w, h], cor, larg) => { g.strokeStyle = 'rgba(8,10,8,.7)'; g.lineWidth = larg + 4; g.strokeRect(x, y, w, h); g.strokeStyle = cor; g.lineWidth = larg; g.strokeRect(x, y, w, h); };
  for (const r of [...Object.values(PLANTA), SALA]) caixa(r, APAGADO, 3);
  g.strokeStyle = '#10130f'; g.lineWidth = 6;
  for (const [x, y, n, deitada] of VAOS) { const a = X0 + (x - 102) * K, b = Y0 + (y - 102) * K; g.beginPath(); g.moveTo(a, b); g.lineTo(a + (deitada ? n * K : 0), b + (deitada ? 0 : n * K)); g.stroke(); }
  for (const [nome, r] of Object.entries(PLANTA)) {
    const aqui = nome === noite.camera, x = r[0] + r[2] / 2, y = r[1] + r[3] / 2;
    if (aqui) { g.fillStyle = FOSFORO; g.fillRect(r[0] + 5, r[1] + 5, r[2] - 10, r[3] - 10); }
    g.fillStyle = aqui ? '#10140f' : FOSFORO; letra(38, CAMERAS[nome].n, x, y + 11, 'center', !aqui);
  }
  g.fillStyle = FOSFORO; letra(28, 'VOCÊ', SALA[0] + SALA[2] / 2, SALA[1] + SALA[3] / 2 + 8, 'center');
  letras = tela().textura(papel, letras ? { tex: letras } : {});
}

// Em qual câmera o ponto (0 a 1 dentro do tubo) cai
export function cameraNoPonto(p) {
  const x = p.x * W, y = p.y * H;
  return Object.keys(PLANTA).find((n) => { const [a, b, w, h] = PLANTA[n]; return x >= a && y >= b && x <= a + w && y <= b + h; });
}

// Cada lugar tem a sua lâmpada, e nenhuma está boa
const onda = (t, a, b) => Math.sin(t * a) * Math.sin(t * b);
const LUZ = {
  palco: (t) => 1 + 0.03 * onda(t, 3.1, 1.3), salao: (t) => (Math.sin(t * 0.9) > 0.97 ? 0.55 + Math.random() * 0.4 : 1), teatrinho: (t) => 0.94 + 0.08 * Math.sin(t * 0.8), oficina: (t) => 0.97 + 0.05 * onda(t, 5, 0.7),
  banheiros: (t) => (Math.sin(t * 1.7) + Math.sin(t * 0.61) > 1.55 ? (Math.random() < 0.5 ? 0.25 : 1) : 1), varanda: (t) => 0.92 + 0.07 * onda(t, 11, 7.3) + 0.05 * Math.sin(t * 23), tanque: (t) => (Math.sin(t * 0.7) > 0.985 ? 0.3 : 1),
  fliperama: (t) => 0.93 + 0.07 * Math.sign(Math.sin(t * 4.2)) * Math.sin(t * 1.1) ** 2, despensa: (t) => 0.9 + 0.12 * Math.sin(t * 1.25),
};

// Deixa pronta a foto de cada câmera como ela está agora: trocar de câmera não espera nada
export function preparaCameras(noite, t) { for (const c of Object.keys(CAMERAS)) if (!CAMERAS[c].surda) pede(imagemDa(c, noite, t)); }

export function desenhaMonitor(noite, { subida, chiado, falha, t, dt }) {
  const c = noite.camera, surda = CAMERAS[c].surda;
  if (qual !== c || !noite.monitor) { qual = c; olhando = 0; } else olhando += dt;
  const nome = surda ? 'cam_fliperama_vazio' : imagemDa(c, noite, t), estava = festa > 0;
  festa = nome === 'cam_festa88' && noite.monitor && pronta(nome) ? festa + dt : 0;
  escreve(noite, Math.floor(t * 1.2) % 2 === 0);
  if (pronta(nome)) ultima = nome;                         // enquanto a nova não chega, segura a anterior debaixo da estática
  tela().monitor({
    moldura: textura('monitor'), imagem: textura(nome, ultima), letras,
    subida, t, falha: festa > 0 ? 0.12 : falha, chiado: surda ? Math.max(0.1, chiado) : festa > 0 ? 0.12 : pronta(nome) ? chiado : 0.9, cega: surda ? 1 : 0, liga: subida > 0.5 ? 1 : 0, viva: festa > 0 ? 1 : 0, luz: festa > 0 ? 1.15 : LUZ[c]?.(t) ?? 1,
    pan: Math.max(-1, Math.min(1, Math.sin(t * 0.21) * 1.7)),
  });
  return (festa > 0) !== estava ? (festa > 0 ? 'comeca' : 'acaba') : '';
}
