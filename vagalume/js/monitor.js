// O monitor das câmeras: qual imagem cada câmera mostra, o mapa da pizzaria e as letras por cima.

import { CAMERAS } from './regras.js';
import { textura, tela, imagens } from './imagens.js';

const W = 1280, H = 632;                                   // tamanho da camada de letras
const FOSFORO = '#c4d3c8', APAGADO = '#5f7067';

// planta da Vagalume, em pixels da camada de letras: [x, y, largura, altura]
const PLANTA = {
  palco: [908, 236, 150, 44], salao: [868, 288, 230, 86], teatrinho: [766, 282, 92, 62], deposito: [766, 354, 92, 54],
  banheiros: [1108, 282, 92, 58], cozinha: [1108, 350, 92, 76], corredorA: [888, 384, 50, 92], cantoA: [888, 484, 50, 46],
  corredorB: [1028, 384, 50, 92], cantoB: [1028, 484, 50, 46],
};
const SALA = [946, 484, 74, 46];

const papel = document.createElement('canvas');
papel.width = W; papel.height = H;
const g = papel.getContext('2d');
let letras = null, desenhado = '';

// ---------- que foto mostrar ----------
export function imagemDa(camera, noite, tempo) {
  const b = noite.bichos, em = (q) => b[q].lugar === camera;
  if (camera === 'palco') {
    if (em('urso') && em('coelho') && em('galinha')) return 'cam_palco_todos';
    if (em('coelho')) return 'cam_palco_urso_coelho';
    if (em('galinha')) return 'cam_palco_urso_galinha';
    // sozinho, de vez em quando ele encara a câmera
    if (em('urso')) return Math.floor(tempo / 7) % 6 === 4 ? 'cam_palco_encara' : 'cam_palco_urso';
    return 'cam_palco_vazio';
  }
  if (camera === 'teatrinho') return 'cam_teatrinho_' + b.raposa.fase;
  if (camera === 'corredorA' && b.raposa.fase === 3 && b.raposa.visto) return 'cam_corredorA_raposa' + Math.max(0, Math.min(5, Math.floor((1.9 - b.raposa.corrida) / 0.3)));
  if (camera === 'salao' && em('coelho') && em('galinha')) return 'cam_salao_dois';
  const quem = camera === 'cantoB' ? ['urso', 'galinha', 'coelho'] : ['coelho', 'galinha', 'urso'];
  const achou = quem.find((q) => em(q) && imagens['cam_' + camera + '_' + q]);
  return 'cam_' + camera + '_' + (achou || (camera === 'deposito' && Math.floor(tempo / 11) % 9 === 5 ? 'encaram' : 'vazio'));
}

// ---------- letras e mapa ----------
function escreve(noite, pisca) {
  const forca = Math.ceil(noite.energia), chave = [noite.camera, noite.hora, pisca, forca, noite.consumo].join();
  if (chave === desenhado) return;
  desenhado = chave;
  const c = CAMERAS[noite.camera];
  g.clearRect(0, 0, W, H);
  g.textBaseline = 'alphabetic'; g.fillStyle = FOSFORO; g.strokeStyle = FOSFORO;
  const letra = (px, texto, x, y, lado = 'left', contorno = true) => {
    g.font = `${px}px VT323`; g.textAlign = lado;
    if (contorno) { g.save(); g.strokeStyle = 'rgba(8,10,8,.75)'; g.lineWidth = 9; g.lineJoin = 'round'; g.strokeText(texto, x, y); g.restore(); }
    g.fillText(texto, x, y);
  };
  letra(58, `CAM ${c.n}`, 74, 88);
  letra(38, c.nome, 74, 122);
  if (pisca) { g.beginPath(); g.arc(1190, 74, 9, 0, 7); g.fill(); }
  letra(38, 'GRAVANDO', 1168, 86, 'right');
  letra(58, noite.hora ? noite.hora + ' AM' : '12 AM', 1200, 134, 'right');
  letra(38, `FORÇA ${forca}%`, 74, 536);
  for (let i = 0; i < noite.consumo; i++) g.fillRect(74 + i * 22, 550, 14, 20);
  if (c.surda) { letra(58, 'SEM IMAGEM', 250, 330); letra(38, 'SÓ ÁUDIO', 250, 366); }

  g.lineWidth = 3;
  const caixa = ([x, y, w, h]) => g.strokeRect(x, y, w, h);
  g.strokeStyle = APAGADO; caixa(SALA);
  g.fillStyle = APAGADO; letra(30, 'VOCÊ', SALA[0] + SALA[2] / 2, SALA[1] + 32, 'center');
  for (const [nome, r] of Object.entries(PLANTA)) {
    const aqui = nome === noite.camera, meio = [r[0] + r[2] / 2, r[1] + r[3] / 2];
    g.strokeStyle = aqui ? FOSFORO : APAGADO; caixa(r);
    if (aqui) { g.fillStyle = FOSFORO; g.fillRect(r[0] + 5, r[1] + 5, r[2] - 10, r[3] - 10); }
    g.fillStyle = aqui ? '#10140f' : FOSFORO; letra(40, CAMERAS[nome].n, meio[0], meio[1] + 11, 'center', !aqui);
  }
  // passagens entre os cômodos
  g.strokeStyle = '#0b0d0b'; g.lineWidth = 5;
  for (const [x1, y1, x2, y2] of [[958, 284, 1008, 284], [863, 300, 863, 332], [863, 366, 863, 370], [1103, 300, 1103, 332], [1103, 360, 1103, 370], [898, 379, 928, 379], [1038, 379, 1068, 379], [898, 480, 928, 480], [1038, 480, 1068, 480], [942, 496, 942, 518], [1024, 496, 1024, 518]]) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
  letras = tela().textura(papel, letras ? { tex: letras } : {});
}

// Em qual câmera o ponto (0 a 1 dentro do tubo) cai
export function cameraNoPonto(p) {
  const x = p.x * W, y = p.y * H;
  return Object.keys(PLANTA).find((n) => { const [a, b, w, h] = PLANTA[n]; return x >= a - 3 && y >= b - 3 && x <= a + w + 3 && y <= b + h + 3; });
}

export function desenhaMonitor(noite, { subida, chiado, falha, t }) {
  escreve(noite, Math.floor(t * 1.2) % 2 === 0);
  const surda = CAMERAS[noite.camera].surda;
  tela().monitor({
    moldura: textura('monitor'), imagem: textura(surda ? 'cam_corredorB_vazio' : imagemDa(noite.camera, noite, t)), letras,
    subida, t, falha, chiado: surda ? Math.max(0.1, chiado) : chiado, cega: surda ? 1 : 0, liga: subida > 0.5 ? 1 : 0,
    pan: Math.max(-1, Math.min(1, Math.sin(t * 0.21) * 1.7)),
  });
}
