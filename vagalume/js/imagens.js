// As imagens de img/. Todas são baixadas na abertura, mas só vão para a placa de vídeo quando servem:
// a sala fica sempre lá, as câmeras entram e saem conforme quem está onde, e o susto de cada bicho
// só é preparado quando ele chega perto.

import { criaTela } from './tela.js';

export const SUSTO_QUADROS = 24;
export const MENU_QUADROS = 60;
const BICHOS = ['urso', 'coelho', 'galinha', 'raposa'];
const dois = (n) => String(n).padStart(2, '0'), serie = (nome, n) => Array.from({ length: n }, (_, k) => nome + dois(k));

// camadas da sala: somadas em luz linear
const CAMADAS = ['sala_mesa', 'sala_teto', 'sala_rua', 'sala_vela', 'cor_E', 'cor_D', 'cor_E_coelho1', 'cor_E_coelho2', 'cor_D_galinha1', 'cor_D_galinha2', 'cor_D_urso',
  'fecha_E', 'fecha_D', 'visor_E', 'visor_D', 'visor_E_bicho', 'visor_D_bicho', 'vento', 'apagao'];
const FIXAS = ['monitor', 'sombras'];
const CAMERAS = ['palco_todos', 'palco_urso_coelho', 'palco_urso_galinha', 'palco_urso', 'palco_encara', 'palco_encaram', 'palco_vazio',
  'salao_vazio', 'salao_coelho', 'salao_coelho2', 'salao_galinha', 'salao_galinha2', 'salao_urso', 'salao_urso2', 'salao_dois', 'teatrinho_0', 'teatrinho_1', 'teatrinho_2', 'teatrinho_3',
  'oficina_vazio', 'oficina_encaram', 'oficina_coelho', 'oficina_coelho2', 'banheiros_vazio', 'banheiros_galinha', 'banheiros_galinha2', 'banheiros_urso', 'banheiros_urso2',
  'varanda_vazio', 'varanda_coelho', 'varanda_coelho2', ...[0, 1, 2, 3, 4, 5, 6, 7].map((n) => 'varanda_raposa' + n), 'tanque_vazio', 'tanque_coelho', 'tanque_coelho2',
  'fliperama_vazio', 'fliperama_galinha', 'fliperama_galinha2', 'fliperama_urso', 'fliperama_urso2', 'despensa_vazio', 'despensa_galinha', 'despensa_galinha2', 'despensa_urso', 'despensa_urso2', 'festa88'].map((n) => 'cam_' + n);
const CENAS = ['ab_ponto', 'menu_olha', 'menu_some', 'seis_0', 'seis_1', 'seis_2', ...BICHOS.map((q) => 'fim_' + q), 'fim_semana', 'fim_festa', 'fim_cabeca'];
const MENU = serie('menu_', MENU_QUADROS), SUSTOS = Object.fromEntries(BICHOS.map((q) => [q, serie(`susto_${q}_`, SUSTO_QUADROS)]));
// quem está na porta se mexe: a foto parada já está nas camadas, estas são as outras sete posições
const NA_PORTA = Object.fromEntries([['urso', 'cor_D_urso'], ['coelho', 'cor_E_coelho2'], ['galinha', 'cor_D_galinha2'], ['raposa', '']].map(([q, n]) => [q, n ? [1, 2, 3, 4, 5, 6, 7].map((k) => `${n}_${k}`) : []]));
const PAPEIS = ['papel', ...BICHOS.map((q) => 'ficha_' + q)];

const pacotes = {};             // nome -> arquivo baixado
const prontas = new Map();      // nome -> textura; a mais antiga sai primeiro
const abrindo = new Map();      // nome -> promessa
const presas = new Set();       // as que não podem sair
const GUARDA = 26;              // quantas soltas (câmeras e cenas) ficam na placa
export const papeis = {};       // nome -> imagem para o canvas 2D
let aTela = null, vazia = null;
export const tela = () => aTela;

async function baixa(nome) {
  const r = await fetch(`img/${nome}.webp`);
  if (!r.ok) throw new Error(`Falta img/${nome}.webp`);
  pacotes[nome] = await r.blob();
}
const abre = (nome) => createImageBitmap(pacotes[nome], { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });

export const existe = (nome) => nome in pacotes;

// Põe a imagem na placa de vídeo. Pedir de novo não custa nada.
export function pede(nome, { soma = false, fica = false } = {}) {
  if (fica) presas.add(nome);
  if (prontas.has(nome)) return Promise.resolve();
  if (!abrindo.has(nome)) {
    abrindo.set(nome, abre(nome).then((foto) => {
      prontas.set(nome, aTela.textura(foto, { soma })); foto.close(); abrindo.delete(nome); arruma();
    }));
  }
  return abrindo.get(nome);
}

export function solta(nomes) {
  for (const n of nomes) { presas.delete(n); if (prontas.has(n)) { aTela.joga(prontas.get(n)); prontas.delete(n); } }
}

function arruma() {
  let sobra = prontas.size - presas.size - GUARDA;
  for (const n of prontas.keys()) { if (sobra <= 0) return; if (!presas.has(n)) { aTela.joga(prontas.get(n)); prontas.delete(n); sobra--; } }
}

// A textura, se já estiver pronta; senão pede e devolve a reserva (ou preto)
export function textura(nome, reserva) {
  const t = prontas.get(nome);
  if (t) { if (!presas.has(nome)) { prontas.delete(nome); prontas.set(nome, t); } return t; }
  if (!pacotes[nome]) throw new Error('Imagem desconhecida: ' + nome);
  pede(nome);
  return prontas.get(reserva) || vazia;
}
export const pronta = (nome) => prontas.has(nome);

// ---------- séries: o menu e os sustos ----------
// Sessenta quadros grandes não cabem todos na placa de um PC fraco: ficam os próximos da fila, e os que passaram saem sozinhos.
export const ligaMenu = () => Promise.all(MENU.slice(0, 12).map((n, i) => pede(n, { fica: i === 0 })));
export const desligaMenu = () => solta(MENU);

const armados = new Set();
export async function armaSusto(quem) {
  if (armados.has(quem)) return;
  armados.add(quem);
  for (const n of NA_PORTA[quem]) { if (!armados.has(quem)) return solta(NA_PORTA[quem]); await pede(n, { soma: true, fica: true }); }
  for (const n of SUSTOS[quem]) { if (!armados.has(quem)) return; await pede(n, { fica: true }); }     // um por vez, para o jogo não engasgar
  if (!armados.has(quem)) solta([...NA_PORTA[quem], ...SUSTOS[quem]]);
}
export function desarmaSusto(quem) { if (armados.delete(quem)) solta([...NA_PORTA[quem], ...SUSTOS[quem]]); }
export function desarmaTudo(menos) { for (const q of BICHOS) if (q !== menos) desarmaSusto(q); }

// ---------- abertura ----------
const TODAS = [...FIXAS, ...CAMADAS, ...CENAS, ...CAMERAS, ...MENU, ...Object.values(SUSTOS).flat(), ...Object.values(NA_PORTA).flat(), ...PAPEIS];
export const totalDeImagens = TODAS.length + CAMADAS.length;

export async function abreTela(canvas) {
  aTela = criaTela(canvas);
  const preto = document.createElement('canvas'); preto.width = preto.height = 2; preto.getContext('2d').fillRect(0, 0, 2, 2);
  vazia = aTela.textura(preto);
  await baixa('ab_fachada'); await pede('ab_fachada', { fica: true });          // a fachada acende enquanto o resto carrega
}

export async function carregaImagens(avanca) {
  const fila = [...TODAS];
  await Promise.all([1, 2, 3, 4, 5, 6].map(async () => { while (fila.length) { await baixa(fila.shift()); avanca(); } }));
  for (const n of CAMADAS) { await pede(n, { soma: true, fica: true }); avanca(); }
  for (const n of FIXAS) await pede(n, { fica: true });
  for (const n of PAPEIS) papeis[n] = await abre(n);
  await ligaMenu();
}
