// A sala do vigia: o giro da cabeça, o que dá para clicar, quanto cada lâmpada está acesa agora
// e as coisas que se mexem sem ninguém mandar (ventilador, vento, farol na rua, vulto no vidro).

import { tela, textura, pronta } from './imagens.js';
import { naSala, GIRO } from './tela.js';

const ALVOS = [                                            // em pixels do panorama: [tipo, lado, x, y, largura, altura]
  ['porta', 'E', 690, 396, 122, 152], ['luz', 'E', 690, 548, 122, 142], ['porta', 'D', 2796, 396, 122, 152], ['luz', 'D', 2796, 548, 122, 142],
  ['recado', '', 1660, 990, 420, 194], ['chapeu', '', 2472, 512, 92, 134], ['gnomo', '', 2106, 590, 52, 100], ['telefone', '', 1590, 868, 150, 106], ['radio', '', 1298, 896, 112, 120],
];
const VULTOS = { coelho: 0, galinha: 1, urso: 2, raposa: 3 };

const vai = (de, para, passo) => (de < para ? Math.min(para, de + passo) : Math.max(para, de - passo));
const entre = (a, b) => a + Math.random() * (b - a);

export class Sala {
  constructor() {
    this.giro = 0; this.velocidade = 0;
    this.porta = { E: 0, D: 0 }; this.luz = { E: 0, D: 0 };
    this.forca = 1; this.falha = { mesa: 0, teto: 0, E: 0, D: 0 };
    this.tranco = 0; this.helice = 0; this.gira = 1;
    this.vela = 1; this.farol = 0; this.raio = 0;
    this.vulto = null; this.escuro = 0;
    this.boneco = { E: { k: 0, alvo: 0, ate: 1 }, D: { k: 0, alvo: 0, ate: 1 } }; this.aoMexer = null;
  }

  // A foto de quem está em cada porta. Depois de um tempo ele já está com o corpo para dentro.
  naPorta({ coelho, galinha, urso }) {
    const pose = (b) => (b.parado > 4.5 ? 2 : 1);
    return {
      E: coelho.lugar === 'porta' ? 'cor_E_coelho' + pose(coelho) : '',
      D: galinha.lugar === 'porta' ? 'cor_D_galinha' + pose(galinha) : urso.lugar === 'despensa' && urso.aqui > 3 ? 'cor_D_urso' : '',
    };
  }

  // Motor velho: fica duro, e de repente vai aos trancos para outra posição. São oito, de um extremo ao outro.
  mexeBonecos(dt, noite) {
    const quem = this.naPorta(noite.bichos);
    for (const l of ['E', 'D']) {
      const b = this.boneco[l];
      if (!quem[l] || quem[l].endsWith('1')) { b.k = b.alvo = 0; b.ate = entre(0.3, 1); }
      else if (b.k !== b.alvo) b.k = vai(b.k, b.alvo, dt * 24);
      else if ((b.ate -= dt) < 0) { b.alvo = Math.floor(Math.random() * 8); b.ate = Math.random() < 0.4 ? entre(0.05, 0.25) : entre(0.7, 2.6); if (b.alvo !== b.k) this.aoMexer?.(l, Math.abs(b.alvo - b.k) / 7); }
    }
  }

  // Sem luz, um vaga-lume entra pela direita e atravessa a sala até a porta da esquerda. Apaga antes do urso.
  vagalume(fase) {
    const s = this.escuro - 2.5; if (s < 0 || !fase) return [0, 0, 0, 0];
    const brilha = Math.max(0, Math.sin(s * 1.9 + Math.sin(s * 0.7))) ** 2 * (fase === 'silencio' ? Math.max(0, 1 - (s - this.calou) * 1.5) : 1);
    if (fase !== 'silencio') this.calou = s;
    return [Math.max(1010, 2560 - s * 105) + Math.sin(s * 1.3) * 70 + Math.sin(s * 3.7) * 16, 560 + Math.sin(s * 0.83) * 120 + Math.sin(s * 2.9) * 22, brilha * 2, 0];
  }

  // mx de 0 a 1. Perto da borda a cabeça vira; quanto mais perto, mais rápido.
  passa(dt, noite, mx, parado, sensivel = 1) {
    const borda = 0.3, lado = mx < borda ? -(borda - mx) / borda : mx > 1 - borda ? (mx - 1 + borda) / borda : 0;
    const quer = parado ? 0 : Math.sign(lado) * Math.min(1, Math.abs(lado) * 1.5) * 1.75 * sensivel;
    this.velocidade += (quer - this.velocidade) * Math.min(1, dt * 12);
    this.giro = Math.max(-GIRO, Math.min(GIRO, this.giro + this.velocidade * dt));

    for (const l of ['E', 'D']) {
      this.porta[l] = vai(this.porta[l], noite.portas[l] ? 1 : 0, dt / (noite.portas[l] ? 0.2 : 0.32));
      // lâmpada fluorescente: demora, pisca e às vezes falha
      if (!noite.luzes[l]) { this.luz[l] = 0; this.falha[l] = 0.16; }
      else { this.falha[l] -= dt; if (this.falha[l] < -0.5 && Math.random() < dt * 1.1) this.falha[l] = entre(0.05, 0.18); this.luz[l] = this.falha[l] > 0 ? (Math.random() < 0.35 ? 0.7 : 0.03) : entre(0.94, 1); }
    }
    this.mexeBonecos(dt, noite);
    const semForca = !!noite.apagao;
    if (semForca) this.escuro += dt;
    this.forca = semForca ? vai(this.forca, 0, dt * 9) : 1;
    for (const k of ['mesa', 'teto']) { this.falha[k] -= dt; if (this.falha[k] < 0 && Math.random() < dt * (k === 'teto' ? 0.11 : 0.02) * (noite.energia < 15 ? 3 : 1)) this.falha[k] = entre(0.04, 0.24); }
    this.tranco = Math.max(0, this.tranco - dt * 4.5);
    this.gira = vai(this.gira, semForca ? 0 : 1, dt * (semForca ? 0.22 : 1)); this.helice += dt * 21 * this.gira;
    this.vela = vai(this.vela, noite.apagao?.fase === 'silencio' ? 0 : 1, dt * 5);
    this.farol = Math.max(0, this.farol - dt / 3.4); this.raio = Math.max(0, this.raio - dt * 2.2);
    if (this.vulto) { this.vulto.x += this.vulto.lado * this.vulto.anda * dt; if (Math.abs(this.vulto.x) > 3.4) this.vulto = null; }
  }

  bate(forca = 1) { this.tranco = Math.max(this.tranco, forca); }
  passaCarro() { this.farol = 1; }
  relampago() { this.raio = 1; }
  // alguém passa pela calçada, na frente do guichê
  passaVulto(quem, lado = 1, anda = 0.62) { if (!this.vulto) this.vulto = { quem, lado, anda, x: -3.3 * lado }; }

  // o que está debaixo do mouse: { tipo, lado }
  alvo(mx, my) {
    const p = naSala(mx, my, this.giro), a = ALVOS.find(([, , x, y, w, h]) => p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h);
    return a ? { tipo: a[0], lado: a[1] } : null;
  }

  desenha(noite, t) {
    const { bichos, apagao } = noite, f = this.forca, d = this.tranco * this.tranco;
    const pisca = (k, normal) => normal * (this.falha[k] > 0 ? 0.25 + Math.random() * 0.4 : 1) * f;
    const quem = this.naPorta(bichos), E = !!quem.E, D = !!quem.D;
    const boneco = (l, vazio) => { const k = Math.round(this.boneco[l].k), n = `${quem[l]}_${k}`; return textura(!quem[l] ? vazio : k && pronta(n) ? n : quem[l]); };
    // o urso no apagão: só o clarão fraco dos olhos, no compasso da caixinha
    const olhos = apagao?.fase === 'caixinha' ? Math.max(0, Math.sin(t * 2.4) * 0.6 + Math.sin(t * 6.1) * 0.5 + 0.25) * (Math.random() < 0.08 ? 0.2 : 1) : 0;
    const v = this.vulto, carro = Math.sin(Math.min(1, this.farol) * Math.PI) ** 2, corredor = apagao ? 0 : 1;
    tela().sala({
      t, giro: this.giro, treme: [Math.sin(t * 71) * 0.004 * d, Math.sin(t * 97) * 0.007 * d],
      mesa: textura('sala_mesa'), teto: textura('sala_teto'), rua: textura('sala_rua'), vela: textura('sala_vela'), corE: textura('cor_E'), corD: textura('cor_D'),
      bichoE: boneco('E', 'cor_E_coelho1'), bichoD: boneco('D', 'cor_D_galinha1'), temE: E ? 1 : 0, temD: D ? 1 : 0,
      fechaE: textura('fecha_E'), fechaD: textura('fecha_D'), visorE: textura(E ? 'visor_E_bicho' : 'visor_E'), visorD: textura(quem.D.startsWith('cor_D_galinha') ? 'visor_D_bicho' : 'visor_D'),
      apagao: textura('apagao'), vento: textura('vento'), sombras: textura('sombras'),
      vMesa: pisca('mesa', 1 + Math.sin(t * 1.7) * 0.012), vTeto: pisca('teto', 1 + Math.sin(t * 47) * 0.008), vVela: this.vela * (0.9 + 0.1 * Math.sin(t * 9.1) * Math.sin(t * 5.3) + 0.06 * Math.sin(t * 23)),
      vRua: (1.25 - 0.25 * f) * (1 + carro * 1.5) + this.raio * (Math.random() < 0.5 ? 2.2 : 0.7), vApagao: olhos * 2.3,          // sem lâmpada o olho se acostuma: a rua clareia mais
      porE: this.porta.E, porD: this.porta.D, luzE: this.luz.E * f * corredor, luzD: this.luz.D * f * corredor,
      pas: Math.floor(this.helice) % 3, brisa: this.gira * (0.55 + 0.45 * Math.sin(t * 0.7) * Math.sin(t * 1.9)), horas: noite.tempo / 90,
      vulto: v ? [v.x, v.lado, VULTOS[v.quem], 0.82] : [0, 1, 0, 0], vaga: this.vagalume(apagao?.fase),
    });
  }
}
