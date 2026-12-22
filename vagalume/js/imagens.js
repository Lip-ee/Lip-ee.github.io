// Carrega as imagens de img/ e as entrega como textura (placa de vídeo) ou como desenho (papéis).

import { criaTela } from './tela.js';

export const SUSTO_QUADROS = 10;
const BICHOS = ['urso', 'coelho', 'galinha', 'raposa'];

// camadas da sala: somadas em luz linear, por isso guardadas sem perda
const CAMADAS = ['sala_mesa', 'sala_teto', 'cor_E', 'cor_E_coelho', 'cor_D', 'cor_D_galinha', 'fecha_E', 'fecha_D', 'rua', 'botoes', 'vento', 'apagao', 'relogios'];
const CAMERAS = ['palco_todos', 'palco_urso_coelho', 'palco_urso_galinha', 'palco_urso', 'palco_encara', 'palco_vazio',
  'salao_vazio', 'salao_coelho', 'salao_galinha', 'salao_urso', 'salao_dois', 'teatrinho_0', 'teatrinho_1', 'teatrinho_2', 'teatrinho_3',
  'deposito_vazio', 'deposito_coelho', 'deposito_encaram', 'banheiros_vazio', 'banheiros_galinha', 'banheiros_urso',
  'corredorA_vazio', 'corredorA_coelho', ...[0, 1, 2, 3, 4, 5].map((n) => 'corredorA_raposa' + n),
  'corredorB_vazio', 'corredorB_galinha', 'corredorB_urso', 'cantoA_vazio', 'cantoA_coelho', 'cantoB_vazio', 'cantoB_galinha', 'cantoB_urso'];
const OUTRAS = ['monitor', 'menu_0', 'menu_1', 'menu_2', 'relogio_0', 'relogio_1', ...BICHOS.flatMap((q) => Array.from({ length: SUSTO_QUADROS }, (_, n) => `susto_${q}_${n}`))];
const PAPEIS = ['papel', ...BICHOS.map((q) => 'ficha_' + q)];

export const imagens = {};      // nome -> textura
export const papeis = {};       // nome -> imagem para o canvas 2D
let aTela = null;
export const tela = () => aTela;

export const totalDeImagens = CAMADAS.length + CAMERAS.length + OUTRAS.length + PAPEIS.length;

async function le(nome) {
  const r = await fetch(`img/${nome}.webp`);
  if (!r.ok) throw new Error(`Falta img/${nome}.webp`);
  return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

export async function carregaImagens(canvas, avanca) {
  aTela = criaTela(canvas);
  const fila = [...CAMADAS.map((n) => [n, true]), ...CAMERAS.map((n) => ['cam_' + n]), ...OUTRAS.map((n) => [n]), ...PAPEIS.map((n) => [n, false, true])];
  const operario = async () => {
    while (fila.length) {
      const [nome, soma, dePapel] = fila.shift(), foto = await le(nome);
      if (dePapel) papeis[nome] = foto;
      else { imagens[nome] = aTela.textura(foto, { soma }); foto.close(); }
      avanca();
    }
  };
  await Promise.all([1, 2, 3, 4].map(operario));
}

export function textura(nome) {
  if (!imagens[nome]) throw new Error('Imagem desconhecida: ' + nome);
  return imagens[nome];
}
