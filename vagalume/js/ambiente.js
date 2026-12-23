// O que se ouve na sala. A noite avisa o que aconteceu; aqui se decide de onde vem o barulho, se ele chega
// abafado por parede e o que fica tocando no fundo. Quando alguém entra na sala, quase tudo se cala.

import * as som from './sons.js';
import { tocaCaixinha, paraCaixinha, tocaXote, paraXote, tocando } from './musica.js';

const LADO = { E: -1, D: 1 };
// onde fica cada cômodo para quem está sentado na bilheteria: [lado, proximidade de 0 a 1]
const ONDE = { palco: [-0.1, 0.1], salao: [-0.2, 0.17], teatrinho: [0.25, 0.26], oficina: [0.15, 0.14], cozinha: [0.45, 0.24], banheiros: [0.6, 0.14], varanda: [-0.55, 0.36], tanque: [-0.9, 0.6], fliperama: [0.7, 0.34], despensa: [0.95, 0.58], porta: [0, 0.85], dentro: [0, 0.2] };
const NOME_SOM = { urso: 'urso', coelho: 'coelho', galinha: 'galinha', raposa: 'celeste' };
const LONGE = { coelho: ['longe_triangulo', 2], galinha: ['longe_zabumba', 2], urso: ['longe_sanfona', 3] };
const DA_CAMERA = { palco: 'amb_palco', salao: 'amb_salao', teatrinho: 'amb_teatrinho', oficina: 'amb_deposito', cozinha: 'amb_cozinha', banheiros: 'amb_banheiros', varanda: 'amb_rua', tanque: 'amb_rua', fliperama: 'amb_corredor', despensa: 'amb_deposito' };

const entre = (a, b) => a + Math.random() * (b - a);
const chance = (p) => Math.random() < p;

export class Ambiente {
  constructor(noite, sala) {
    Object.assign(this, { noite, sala, panela: 4, proximo: entre(12, 24), longe: entre(20, 40), carro: entre(25, 60), trovao: entre(15, 40), fone: 0, toque: null });
    this.chove = noite.numero === 3 || noite.numero === 5;
    this.liga = noite.numero >= 2 && chance(0.5) ? entre(150, 420) : Infinity;      // a hora em que o telefone toca, se tocar
    // o motorzinho de quem está na porta: com a porta fechada mal se ouve, com a luz acesa ele está ali do lado
    sala.aoMexer = (lado, quanto) => { const fora = noite.portas[lado]; som.toca(som.umDe('servo', 2), { vol: (fora ? 0.1 : noite.luzes[lado] ? 0.34 : 0.22) * (0.6 + quanto * 0.6), pan: LADO[lado], taxa: entre(0.8, 1.15), eco: 0.35, abafa: fora ? 900 : 3400, dura: 0.25 + quanto * 0.4 }); };
  }

  comeca() {
    som.laco('ventilador', 0.19, { em: 0.8, pan: 0.37 }); som.laco('fundo', 0.24, { em: 2 }); som.laco('noite', this.chove ? 0.02 : 0.08, { em: 2, abafa: 5200 });
    if (this.chove) som.laco('amb_chuva', 0.15, { em: 2, abafa: 2400 });
  }

  de(lugar, lado) { return lugar === 'porta' ? [LADO[lado], ONDE.porta[1]] : ONDE[lugar]; }

  // ---------- o que a noite avisa ----------
  ouve(evento, d = {}) {
    const { noite: n, sala } = this;
    switch (evento) {
      case 'andou': return this.andou(d);
      case 'cortina': som.toca(som.umDe('madeira', 3), { vol: 0.14 + d.fase * 0.06, pan: 0.25, eco: 0.9, abafa: 1500 }); som.toca(som.umDe('cabo', 2), { vol: 0.14, pan: 0.25, eco: 0.8, abafa: 1800, espera: 0.7 }); break;
      case 'corrida': som.toca('corrida_celeste', { vol: 1.1, pan: -0.8, eco: 0.5 }); som.passos('celeste', 10, [-0.45, 0.25], [-1, 0.95]); som.toca('cabo1', { vol: 0.5, pan: -0.8, eco: 0.5, espera: 0.4 }); sala.passaVulto('raposa', -1, 3.4); break;
      case 'bateu': som.toca('batidas', { vol: 1.15, pan: -1, eco: 0.3 }); som.toca('madeira2', { vol: 1, pan: -1, eco: 0.4 }); sala.bate(1); break;
      case 'sanfona': { const [pan, perto] = this.de(d.lugar, 'D'); som.toca(som.umDe('longe_sanfona', 3), { vol: 0.2 + perto * 0.9, pan, taxa: 0.82, eco: 1, abafa: 700 + perto * 3200 }); break; }
      case 'porta': som.toca('botao', { vol: 0.5, pan: LADO[d.lado] }); som.toca(d.fechada ? 'enrolar' : 'porta_abre', { vol: d.fechada ? 0.8 : 0.65, pan: LADO[d.lado], eco: 0.2, dura: 1.1 }); if (d.fechada) { som.toca('porta_fecha', { vol: 0.95, pan: LADO[d.lado], eco: 0.22, espera: 0.12 }); sala.bate(0.45); } break;
      case 'luz': this.luz(d); break;
      case 'emperrado': som.toca('clique', { vol: 0.8, pan: LADO[d.lado], taxa: 0.75 }); break;
      case 'monitor': som.toca(d.erguido ? 'monitor_sobe' : 'monitor_desce', { vol: 0.65 }); if (!d.erguido) this.camera(null); else this.camera(n.camera); break;
      case 'camera': som.toca('clique', { vol: 0.5 }); som.toca('chuvisco', { vol: 0.35, dura: 0.22, de: Math.random() * 10 }); this.camera(d.camera); break;
      case 'hora': som.toca('sino', { vol: 0.13, pan: -0.15, taxa: 0.8, eco: 0.9, abafa: 1100, dura: 5 }); break;        // a igreja, longe
      case 'apagou': this.camera(null); paraXote(); this.para(); som.motoresParam(); som.laco('fundo', 0, { em: 0.4 }); som.laco('tensao', 0, { em: 0.2 }); som.toca('luz_desliga', { vol: 1, taxa: 0.55, eco: 0.5 }); som.toca('porta_abre', { vol: 0.8, taxa: 0.8, eco: 0.5, espera: 0.25 }); som.laco('noite', 0.14, { em: 3 }); break;
      case 'apagao':
        if (d.fase === 'caixinha') { som.passos('urso', 5, [-0.7, 0.3], [-1, 0.95]); setTimeout(() => { if (this.noite.apagao?.fase === 'caixinha') tocaCaixinha(); }, 3300); }
        else { paraCaixinha(); som.laco('noite', 0, { em: 0.3 }); som.laco('amb_chuva', 0, { em: 0.3 }); som.passos('urso', 3, [-1, 0.6], [-0.3, 0.95], { espera: 1.6 }); som.toca('respiro_perto', { vol: 0.5, pan: -0.2, espera: 4.4 }); }
        break;
    }
  }

  andou(d) {
    const b = this.noite.bichos[d.quem], [p0, v0] = this.de(d.de, b.lado), [p1, v1] = this.de(d.para, b.lado), perto = Math.max(v0, v1);
    if (d.para === 'dentro') return;                       // quem entra não faz barulho nenhum
    if (d.quem === 'urso') { if (perto > 0.3) som.passos('urso', 2, [p0, v0 * 0.4], [p1, v1 * 0.5]); return; }
    if (d.quem === 'raposa') return;
    som.passos(NOME_SOM[d.quem], d.quem === 'galinha' ? 7 : 4, [p0, v0], [p1, v1]);
    if (d.para === 'porta') som.toca(som.umDe('servo', 2), { vol: 0.3, pan: LADO[b.lado], eco: 0.4, abafa: 2600, espera: 2.2 });
    // quem sai do salão pela varanda passa na frente do guichê
    if (d.quem === 'coelho' && d.para === 'varanda' && chance(0.55)) setTimeout(() => this.sala.passaVulto('coelho', 1), 2600);
  }

  luz({ lado, acesa }) {
    som.toca(acesa ? 'luz_liga' : 'luz_desliga', { vol: 0.6, pan: LADO[lado] });
    som.laco('reator' + lado, acesa ? 0.24 : 0, { em: 0.03, pan: LADO[lado], arquivo: 'reator' }); som.laco('reator' + (lado === 'E' ? 'D' : 'E'), 0, { em: 0.03 });
    const b = this.noite.bichos[lado === 'E' ? 'coelho' : 'galinha'];
    if (b.lugar !== 'porta') { b.visto = false; return; }
    if (!acesa || b.visto) return;
    b.visto = true;                                        // o susto pequeno: cada um tem o seu instrumento
    som.toca('rangido1', { vol: 0.7, pan: LADO[lado], taxa: 0.7, eco: 0.8 });
    if (lado === 'E') { som.toca('triangulo_aberto', { vol: 0.9, pan: -1, taxa: 0.42, eco: 1 }); som.toca('triangulo_aberto', { vol: 0.5, pan: -1, taxa: 0.445, eco: 1, espera: 0.05 }); }
    else for (const [e, v] of [[0, 1.1], [0.42, 0.8]]) som.toca('zabumba_grave', { vol: v, pan: 1, taxa: 0.62, eco: 0.8, espera: e });
  }

  // o som ambiente do lugar que está na câmera
  camera(nome) {
    const quer = nome && DA_CAMERA[nome];
    for (const a of new Set(Object.values(DA_CAMERA))) som.laco(a, a === quer ? (nome === 'cozinha' ? 0.6 : 0.34) : 0, { em: 0.06 });
  }

  // ---------- telefone e rádio ----------
  mexeTelefone() {
    if (!this.toque) { som.toca('clique', { vol: 0.4, taxa: 0.8, pan: -0.1 }); return; }
    this.para(); this.liga = -1e9; som.toca('clique', { vol: 0.6, taxa: 0.7, pan: -0.1 }); som.toca('respiro_perto', { vol: 0.4, pan: -0.1, espera: 0.9 }); som.toca('criancas', { vol: 0.12, pan: -0.1, abafa: 1500, espera: 2.8, dura: 3 });
  }
  para() { this.toque?.para(0.02); this.toque = null; this.fone = 0; }
  mexeRadio() { som.toca('fita_liga', { vol: 0.5, pan: -0.3 }); if (tocando() === 'radio') paraXote(0.03); else tocaXote('radio', { em: 0.05 }); }

  // ---------- a cada quadro ----------
  passa(dt) {
    const { noite: n, sala } = this, { coelho, galinha, urso, raposa } = n.bichos, t = n.tempo;
    som.vira(sala.giro);
    if (n.apagao) return;
    const ouvindo = n.monitor && n.camera === 'cozinha', dentro = [coelho, galinha, urso].some((b) => b.lugar === 'dentro');

    if (galinha.lugar === 'cozinha') {
      this.panela -= dt;
      if (this.panela < 0) { this.panela = entre(4, 11); const alto = { vol: ouvindo ? 0.9 : 0.24, pan: ouvindo ? 0 : 0.45, eco: ouvindo ? 0.15 : 0.8, abafa: ouvindo ? 0 : 1300 }; som.toca(['panela1', 'panela2', 'pratos'][Math.floor(Math.random() * 3)], alto); }
    }
    if (urso.lugar === 'cozinha' && ouvindo && chance(dt * 0.12)) som.toca('longe_sanfona1', { vol: 0.7, taxa: 0.7, abafa: 1900, eco: 0.4 });

    // o silêncio antes do susto
    som.laco('respira', dentro && n.monitor ? 0.7 : 0, { em: 0.6 });
    som.laco('fundo', dentro ? 0 : 0.24, { em: 0.9 }); som.laco('noite', dentro ? 0 : this.chove ? 0.02 : 0.08, { em: 0.9 }); som.laco('ventilador', dentro ? 0.05 : 0.19, { em: 0.9 });
    const perigo = dentro ? 0 : Math.max(coelho.lugar === 'porta' || galinha.lugar === 'porta' ? 0.2 : 0, raposa.fase === 3 ? 0.34 : raposa.fase === 2 ? 0.1 : 0, urso.lugar === 'despensa' ? 0.32 : 0, n.energia < 12 ? 0.3 : 0);
    som.laco('tensao', perigo, { em: 1.6 });
    if (dentro) return;

    // os três tocam sozinhos, longe, de onde estiverem
    this.longe -= dt;
    if (this.longe < 0) {
      this.longe = entre(16, 44);
      const fora = [coelho, galinha].filter((b) => b.nivel > 0 && !['palco', 'porta', 'dentro'].includes(b.lugar));
      if (fora.length) { const b = fora[Math.floor(Math.random() * fora.length)], [pan, perto] = ONDE[b.lugar]; som.toca(som.umDe(...LONGE[b.quem]), { vol: 0.16 + perto * 0.6, pan, taxa: entre(0.86, 0.96), eco: 1, abafa: 800 + perto * 4200 }); }
    }
    // e a casa, e a rua
    this.proximo -= dt;
    if (this.proximo < 0) {
      this.proximo = entre(17, 46);
      const casa = [['rangido1', 0.3, 0.7], ['rangido2', 0.3, 0.7], ['cano', 0.3, 0.9], ['cadeira', 0.24, 0.9], ['copo', 0.2, 0.95], ['madeira1', 0.2, 0.7], ['cachorro', 0.14, 1], ['porta_cano', 0.2, 0.8]];
      if (n.numero >= 3) casa.push(['criancas', 0.09, 0.85]);
      if (!this.chove) casa.push(['rojao', 0.2, 0.9]);
      const [nome, vol, taxa] = casa[Math.floor(Math.random() * casa.length)]; som.toca(nome, { vol, taxa: taxa * entre(0.95, 1.05), pan: entre(-1, 1), abafa: entre(700, 1500), eco: 1 });
    }
    this.carro -= dt;
    if (this.carro < 0) { this.carro = entre(50, 120); som.toca(chance(0.7) ? 'caminhao' : 'onibus', { vol: 0.24, abafa: 900, eco: 0.3 }); setTimeout(() => sala.passaCarro(), 1500); }
    if (this.chove) { this.trovao -= dt; if (this.trovao < 0) { this.trovao = entre(28, 75); sala.relampago(); som.toca('trovao', { vol: 0.4, abafa: 1200, eco: 0.5, espera: entre(0.5, 2) }); } }
    if (t > this.liga && t < this.liga + 20) { this.fone -= dt; if (this.fone <= 0) { this.fone = 5.2; this.toque = som.toca('telefone', { vol: 0.5, pan: -0.1, eco: 0.25, dura: 2.4 }); } }
    else if (this.toque) this.para();
    if (t > this.liga && !this.toque) this.liga = -1e9;
  }
}
