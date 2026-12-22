// A sala do vigia: o giro da cabeça, os botões das portas e quanto cada lâmpada está acesa agora.

import { tela, textura } from './imagens.js';
import { naSala, GIRO } from './tela.js';

const BOTOES = {                                           // em pixels do panorama
  E: { x: [822, 892], porta: [384, 456], luz: [457, 512] },
  D: { x: [1908, 1978], porta: [384, 456], luz: [457, 512] },
};
const PAPEIS = { x: [1190, 1440], y: [800, 920] };          // recado em cima da mesa
const CHAPEU = { x: [975, 1045], y: [408, 505] };           // chapéu de festa em cima da TV

const vai = (de, para, passo) => (de < para ? Math.min(para, de + passo) : Math.max(para, de - passo));

export class Sala {
  constructor() {
    this.giro = 0; this.velocidade = 0;
    this.porta = { E: 0, D: 0 }; this.luz = { E: 0, D: 0 };
    this.forca = 1; this.falha = { mesa: 0, teto: 0, E: 0, D: 0 };
    this.tranco = 0; this.helice = 0;
  }

  // mx de 0 a 1. Perto da borda a cabeça vira; quanto mais perto, mais rápido.
  passa(dt, noite, mx, parado) {
    const borda = 0.3, lado = mx < borda ? -(borda - mx) / borda : mx > 1 - borda ? (mx - 1 + borda) / borda : 0;
    const quer = parado ? 0 : Math.sign(lado) * Math.min(1, Math.abs(lado) * 1.5) * 1.75;
    this.velocidade += (quer - this.velocidade) * Math.min(1, dt * 12);
    this.giro = Math.max(-GIRO, Math.min(GIRO, this.giro + this.velocidade * dt));

    for (const l of ['E', 'D']) {
      this.porta[l] = vai(this.porta[l], noite.portas[l] ? 1 : 0, dt / (noite.portas[l] ? 0.2 : 0.32));
      // lâmpada fluorescente: demora, pisca e às vezes falha
      if (!noite.luzes[l]) { this.luz[l] = 0; this.falha[l] = 0.16; }
      else { this.falha[l] -= dt; if (this.falha[l] < -0.5 && Math.random() < dt * 1.4) this.falha[l] = 0.05 + Math.random() * 0.13; this.luz[l] = this.falha[l] > 0 ? (Math.random() < 0.35 ? 0.7 : 0.03) : 0.94 + Math.random() * 0.06; }
    }
    this.forca = noite.apagao ? vai(this.forca, 0, dt * 9) : 1;
    for (const k of ['mesa', 'teto']) { this.falha[k] -= dt; if (this.falha[k] < 0 && Math.random() < dt * (k === 'teto' ? 0.13 : 0.02)) this.falha[k] = 0.04 + Math.random() * 0.2; }
    this.tranco = Math.max(0, this.tranco - dt * 4.5);
    this.helice += dt * 21;
  }

  bate(forca = 1) { this.tranco = Math.max(this.tranco, forca); }

  // o que está debaixo do mouse: { tipo: 'porta'|'luz'|'recado'|'chapeu', lado }
  alvo(mx, my) {
    const p = naSala(mx, my, this.giro), em = (v, [a, b]) => v >= a && v <= b;
    for (const lado of ['E', 'D']) if (em(p.x, BOTOES[lado].x)) for (const tipo of ['porta', 'luz']) if (em(p.y, BOTOES[lado][tipo])) return { tipo, lado };
    if (em(p.x, PAPEIS.x) && em(p.y, PAPEIS.y)) return { tipo: 'recado' };
    if (em(p.x, CHAPEU.x) && em(p.y, CHAPEU.y)) return { tipo: 'chapeu' };
    return null;
  }

  desenha(noite, t) {
    const { bichos, apagao } = noite, f = this.forca, d = this.tranco * this.tranco;
    const pisca = (k, normal) => normal * (this.falha[k] > 0 ? 0.25 + Math.random() * 0.4 : 1) * f;
    const ninguem = !(bichos.coelho.lugar === 'porta'), nenhuma = !(bichos.galinha.lugar === 'porta');
    // o urso no apagão: só o clarão fraco dos olhos, no compasso da caixinha
    const urso = apagao?.fase === 'caixinha' ? Math.max(0, Math.sin(t * 2.4) * 0.6 + Math.sin(t * 6.1) * 0.5 + 0.25) * (Math.random() < 0.08 ? 0.2 : 1) : 0;
    tela().sala({
      t, giro: this.giro, treme: [Math.sin(t * 71) * 0.004 * d, Math.sin(t * 97) * 0.007 * d],
      mesa: textura('sala_mesa'), teto: textura('sala_teto'), fechaE: textura('fecha_E'), fechaD: textura('fecha_D'),
      corE: textura(ninguem ? 'cor_E' : 'cor_E_coelho'), corD: textura(nenhuma ? 'cor_D' : 'cor_D_galinha'),
      rua: textura('rua'), botoes: textura('botoes'), vento: textura('vento'), apagao: textura('apagao'), relogios: textura('relogios'), hora: Math.min(5, noite.hora),
      vMesa: pisca('mesa', 0.6 + Math.sin(t * 1.7) * 0.012), vTeto: pisca('teto', 0.4 + Math.sin(t * 47) * 0.008), vRua: 0.2 + 0.8 * (1 - f), vApagao: urso,
      porE: this.porta.E, porD: this.porta.D, luzE: this.luz.E * f, luzD: this.luz.D * f, colE: ninguem ? 0 : 1, colD: nenhuma ? 0 : 1,
      pas: Math.floor(this.helice) % 3,
      botao: [noite.portas.E, noite.luzes.E, noite.portas.D, noite.luzes.D].map((v) => (v ? f : 0)),
    });
  }
}
