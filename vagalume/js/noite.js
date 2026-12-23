// Uma noite de trabalho: relógio, energia, portas, luzes e monitor. Não desenha nada e não toca som:
// só avisa quem estiver ouvindo (ver principal.js).

import { HORA, HORAS, GASTO_BASE, GASTO_EXTRA } from './regras.js';
import { criaBichos, niveisDaNoite, ficamMaisEspertos } from './animatronicos.js';

const entre = (a, b) => a + Math.random() * (b - a);

export class Noite {
  constructor(numero, { escolhidos, horaInicial = 0, avisa }) {
    this.numero = numero;
    this.tempo = horaInicial * HORA;
    this.energia = 100;
    this.portas = { E: false, D: false };
    this.luzes = { E: false, D: false };
    this.travado = { E: false, D: false };
    this.monitor = false;
    this.camera = 'palco';
    this.fim = null;          // 'seis' ou { quem }
    this.apagao = null;       // { fase, resta } depois que a energia acaba
    this.imortal = false;     // só no modo de teste
    this.avisa = avisa;

    this.bichos = criaBichos();
    const niveis = niveisDaNoite(numero, escolhidos);
    for (const [quem, bicho] of Object.entries(this.bichos)) bicho.prepara(niveis[quem]);
    for (let h = 1; h <= horaInicial; h++) ficamMaisEspertos(this.bichos, h);
  }

  get hora() { return Math.min(HORAS, Math.floor(this.tempo / HORA)); }
  get consumo() {
    return 1 + this.portas.E + this.portas.D + (this.luzes.E || this.luzes.D ? 1 : 0) + (this.monitor ? 1 : 0);
  }

  passa(dt) {
    if (this.fim) return;
    const antes = this.hora;
    this.tempo += dt;
    if (this.hora >= HORAS) { this.fim = 'seis'; this.avisa('seis'); return; }
    if (this.hora !== antes) { ficamMaisEspertos(this.bichos, this.hora); this.avisa('hora', { hora: this.hora }); }

    if (this.apagao) return this.passaApagao(dt);
    this.gastaEnergia((GASTO_BASE * this.consumo + GASTO_EXTRA[this.numero]) * dt);
    if (this.apagao) return;
    for (const bicho of Object.values(this.bichos)) { bicho.aqui += dt; bicho.passa(dt, this); if (this.fim) return; }
  }

  // ---------- o que o vigia faz ----------
  mexePorta(lado) {
    if (this.apagao || this.travado[lado]) return this.avisa('emperrado', { lado });
    this.portas[lado] = !this.portas[lado];
    this.avisa('porta', { lado, fechada: this.portas[lado] });
  }

  mexeLuz(lado) {
    if (this.apagao || this.travado[lado]) return this.avisa('emperrado', { lado });
    const acende = !this.luzes[lado];
    this.luzes.E = this.luzes.D = false;          // o disjuntor só aguenta uma por vez
    this.luzes[lado] = acende;
    this.avisa('luz', { lado, acesa: acende });
  }

  mexeMonitor() {
    if (this.apagao) return;
    this.monitor = !this.monitor;
    this.luzes.E = this.luzes.D = false;
    this.avisa('monitor', { erguido: this.monitor });
  }

  trocaCamera(camera) {
    if (camera === this.camera) return;
    this.camera = camera;
    this.avisa('camera', { camera });
  }

  // ---------- o que os animatrônicos fazem com a noite ----------
  trava(lado) { this.travado[lado] = true; this.luzes[lado] = false; }
  derrubaMonitor() { if (this.monitor) this.mexeMonitor(); }

  pega(quem) {
    if (this.fim || this.imortal) return;
    this.fim = { quem };
    this.avisa('pegou', { quem });
  }

  gastaEnergia(quanto) {
    this.energia = Math.max(0, this.energia - quanto);
    if (this.energia > 0 || this.apagao) return;
    this.portas.E = this.portas.D = this.luzes.E = this.luzes.D = this.monitor = false;
    this.apagao = { fase: 'escuro', resta: entre(5, 12) };
    this.avisa('apagou');
  }

  // Sem energia: escuro, a caixinha toca com o urso na porta, silêncio, e ele vem.
  // Quem der sorte vê as 6 horas chegarem antes.
  passaApagao(dt) {
    const a = this.apagao;
    a.resta -= dt;
    if (a.resta > 0) return;
    if (a.fase === 'escuro') { a.fase = 'caixinha'; a.resta = entre(9, 24); }
    else if (a.fase === 'caixinha') { a.fase = 'silencio'; a.resta = entre(2.5, 11); }
    else { a.resta = 1; this.pega('urso'); return; }
    this.avisa('apagao', { fase: a.fase });
  }
}
