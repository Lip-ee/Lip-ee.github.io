// A regra dos quatro animatrônicos.
//
// De tempos em tempos cada um tem uma chance de agir: sorteia um número de 1 a 20 e, se o número
// for menor ou igual ao nível dele naquela noite, ele se mexe. Nível 0 nunca se mexe; nível 20, sempre.
//
//   Jeremias  (coelho)   vem pela esquerda. Anda bastante e às vezes volta um cômodo.
//   Dona Zuzu (galinha)  vem pela direita. Faz barulho na cozinha.
//   Celeste   (raposa)   sai de trás da cortina aos poucos, quando ninguém olha a câmera dela. Aí corre.
//   Seu Anselmo (urso)   só anda se ninguém está olhando para ele. No escuro só se ouve a sanfona respirar.

import { NIVEIS, AJUSTE, RITMO, PORTA, BATIDA } from './regras.js';

const sorteia = (n) => 1 + Math.floor(Math.random() * n);
const escolhe = (lista) => lista[Math.floor(Math.random() * lista.length)];

// Para onde cada um pode ir a partir de cada lugar
const CAMINHOS = {
  coelho: {
    palco: ['salao', 'salao', 'oficina'],
    salao: ['oficina', 'varanda', 'varanda'],
    oficina: ['salao', 'varanda'],
    varanda: ['tanque', 'tanque', 'oficina'],
    tanque: ['porta', 'porta', 'varanda'],
  },
  galinha: {
    palco: ['salao'],
    salao: ['banheiros', 'cozinha', 'fliperama'],
    banheiros: ['cozinha', 'fliperama', 'salao'],
    cozinha: ['fliperama', 'banheiros'],
    fliperama: ['despensa', 'despensa', 'salao'],
    despensa: ['porta', 'porta', 'fliperama'],
  },
  urso: { palco: 'salao', salao: 'banheiros', banheiros: 'cozinha', cozinha: 'fliperama', fliperama: 'despensa' },
};

class Animatronico {
  constructor(quem, lado, intervalo, casa) {
    Object.assign(this, { quem, lado, intervalo, casa, lugar: casa, nivel: 0, relogio: 0, sorte: '-', aqui: 0 });
  }

  prepara(nivel) { this.nivel = nivel; this.lugar = this.casa; this.relogio = Math.random() * this.intervalo; this.aqui = 0; }

  // Quem passa muito tempo no mesmo cômodo vai chegando perto da câmera
  get perto() { return this.aqui > 7; }

  passa(dt, noite) {
    this.relogio += dt;
    if (this.relogio < this.intervalo) return;
    this.relogio -= this.intervalo;
    const n = sorteia(20);
    this.sorte = `${n} contra ${this.nivel}`;
    if (n <= this.nivel) this.age(noite);
  }

  vai(lugar, noite) {
    const de = this.lugar;
    this.lugar = lugar; this.aqui = 0;
    noite.avisa('andou', { quem: this.quem, de, para: lugar });
  }
}

// Jeremias e Dona Zuzu: a mesma ideia, cada um no seu corredor
class DeCorredor extends Animatronico {
  age(noite) {
    if (this.lugar === 'dentro') return;
    if (this.lugar !== 'porta') return this.vai(escolhe(CAMINHOS[this.quem][this.lugar]), noite);
    // Na porta: fechada, ele desiste e volta. Aberta, ele entra e espera o monitor subir ou descer.
    if (noite.portas[this.lado]) this.vai(this.quem === 'coelho' ? 'salao' : 'banheiros', noite);
    else { this.vai('dentro', noite); this.espera = 0; noite.trava(this.lado); }
  }

  passa(dt, noite) {
    if (this.lugar === 'dentro') return this.espreita(dt, noite);
    if (this.lugar === 'porta') {
      // Primeiro ele só olha para dentro. É o tempo que o vigia tem para acender a luz e fechar.
      this.parado += dt;
      if (noite.portas[this.lado]) {
        this.paciencia -= dt;
        if (this.paciencia <= 0) return this.vai(this.quem === 'coelho' ? 'salao' : 'banheiros', noite);
      } else if (this.parado < PORTA.olha - this.nivel * PORTA.menosPorNivel) return;
    }
    super.passa(dt, noite);
  }

  espreita(dt, noite) {
    this.espera += dt;
    if (!noite.monitor && (this.viuMonitor || this.espera > 25)) noite.pega(this.quem);
    if (noite.monitor) { this.viuMonitor = true; if (this.espera > 25) noite.derrubaMonitor(); }
  }

  vai(lugar, noite) { this.parado = 0; this.paciencia = PORTA.desiste + Math.random() * PORTA.varia; super.vai(lugar, noite); }

  prepara(nivel) { super.prepara(nivel); this.espera = 0; this.viuMonitor = false; this.parado = 0; this.paciencia = 10; }
}

// Celeste: a câmera a segura no lugar. Fase 0 escondida, 1 espiando, 2 de fora, 3 sumiu e está vindo.
class Raposa extends Animatronico {
  prepara(nivel) { super.prepara(nivel); this.fase = 0; this.presa = 0; this.corrida = 0; this.batidas = 0; }

  passa(dt, noite) {
    if (this.fase === 3) return this.corre(dt, noite);
    // Olhar qualquer câmera já a atrapalha; ela ainda fica quieta um tempinho depois
    if (noite.monitor) this.presa = 2 + Math.random() * 10;
    else this.presa = Math.max(0, this.presa - dt);
    super.passa(dt, noite);
  }

  age(noite) {
    if (this.presa > 0 || this.fase === 3) return;
    this.fase++;
    if (this.fase === 3) { this.corrida = 18; this.vai('varanda', noite); this.visto = false; }
    else noite.avisa('cortina', { fase: this.fase });
  }

  corre(dt, noite) {
    // Quem olhar a varanda vê a corrida, e ela chega em seguida
    if (!this.visto && noite.monitor && noite.camera === 'varanda') { this.visto = true; this.corrida = 1.9; noite.avisa('corrida'); }
    this.corrida -= dt;
    if (!this.visto && this.corrida < 1.9) { this.visto = true; noite.avisa('corrida'); }
    if (this.corrida > 0) return;
    if (!noite.portas.E) return noite.pega('raposa');
    // Bateu na porta fechada: come energia, cada vez mais, e volta para a cortina
    noite.gastaEnergia(Math.min(BATIDA.teto, BATIDA.comeca + this.batidas * BATIDA.soma));
    this.batidas++;
    noite.avisa('bateu');
    this.fase = sorteia(2) - 1;
    this.lugar = this.casa;
    this.presa = 4;
  }
}

// Seu Anselmo: um caminho só, sem volta. Fica mais perigoso no fim da noite.
class Urso extends Animatronico {
  prepara(nivel) { super.prepara(nivel); this.pressa = 0; }

  passa(dt, noite) {
    if (this.lugar === 'dentro') { this.espera += dt; if (!noite.monitor && this.espera > 1 && Math.random() < dt * 0.28) noite.pega('urso'); return; }
    super.passa(dt, noite);
    if (this.pressa > 0) { this.pressa -= dt; if (this.pressa <= 0) this.anda(noite); }
  }

  age(noite) {
    if (this.pressa > 0) return;
    // Ele não sai do palco enquanto os outros dois ainda estão lá
    if (this.lugar === 'palco' && (noite.bichos.coelho.lugar === 'palco' || noite.bichos.galinha.lugar === 'palco')) return;
    this.pressa = Math.max(0.3, (14 - this.nivel * 0.6) * (0.6 + Math.random() * 0.5));
  }

  anda(noite) {
    if (this.lugar === 'dentro') return;
    if (noite.monitor && noite.camera === this.lugar) { this.pressa = 0.5; return; }   // está sendo olhado: não anda
    if (this.lugar === 'despensa') {
      // Só entra com o monitor erguido e a porta aberta; porta fechada o manda um passo para trás
      if (!noite.monitor) { this.pressa = 0.5; return; }
      // Nas primeiras noites ele ainda hesita: chega na porta aberta, desiste e volta mais tarde
      if (noite.portas.D || Math.random() > 0.02 + this.nivel * 0.05) this.vai('fliperama', noite);
      else { this.vai('dentro', noite); this.espera = 0; }
    } else this.vai(CAMINHOS.urso[this.lugar], noite);
    noite.avisa('sanfona', { lugar: this.lugar });
  }
}

export function criaBichos() {
  return {
    coelho: new DeCorredor('coelho', 'E', RITMO.coelho, 'palco'),
    galinha: new DeCorredor('galinha', 'D', RITMO.galinha, 'palco'),
    raposa: new Raposa('raposa', 'E', RITMO.raposa, 'teatrinho'),
    urso: new Urso('urso', 'D', RITMO.urso, 'palco'),
  };
}

export function niveisDaNoite(numero, escolhidos) { return { ...(numero === 7 ? escolhidos : NIVEIS[numero]) }; }

// Chamado na virada de cada hora. Quem está no nível 0 dorme a noite inteira.
export function ficamMaisEspertos(bichos, hora) {
  for (const [quem, mais] of Object.entries(AJUSTE[hora] || {})) {
    if (bichos[quem].nivel > 0) bichos[quem].nivel = Math.min(20, bichos[quem].nivel + mais);
  }
}
