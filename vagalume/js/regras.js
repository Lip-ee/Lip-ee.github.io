// Os números do jogo. Mexer aqui muda a dificuldade sem tocar no resto.

export const HORA = 90;            // segundos por hora do relógio
export const HORAS = 6;            // da meia-noite às 6

// Energia: quanto cai por segundo, em %, para cada nível de consumo (1 = só a sala ligada)
export const GASTO_BASE = 0.082;
export const GASTO_EXTRA = [0, 0.01, 0.015, 0.021, 0.026, 0.027, 0.026, 0.018];   // a mais em cada noite (1 a 7)

// Nível de cada animatrônico por noite, de 0 a 20 (sobe durante a madrugada, ver AJUSTE)
export const NIVEIS = {
  1: { urso: 0, coelho: 2, galinha: 1, raposa: 0 },
  2: { urso: 0, coelho: 4, galinha: 3, raposa: 2 },
  3: { urso: 1, coelho: 5, galinha: 5, raposa: 4 },
  4: { urso: 3, coelho: 6, galinha: 7, raposa: 6 },
  5: { urso: 5, coelho: 8, galinha: 8, raposa: 8 },
  6: { urso: 8, coelho: 12, galinha: 12, raposa: 11 },
};

// De quantos em quantos segundos cada um tenta se mexer
export const RITMO = { coelho: 5.5, galinha: 6, raposa: 6.5, urso: 4 };

// A partir de cada hora, quem fica mais esperto
export const AJUSTE = {
  2: { coelho: 1, galinha: 1 },
  3: { raposa: 1 },
  4: { coelho: 1, galinha: 1, urso: 1 },
  5: { raposa: 1, urso: 2 },
};

// Na porta: quantos segundos ele só olha antes de tentar entrar, e quanto aguenta com ela fechada
export const PORTA = { olha: 9.5, menosPorNivel: 0.25, desiste: 4, varia: 5 };

// Quanto de energia a raposa leva quando bate na porta: começa em pouco e sobe até o teto
export const BATIDA = { comeca: 1.5, soma: 1, teto: 4.5 };

export const NOMES = { urso: 'Seu Anselmo', coelho: 'Jeremias', galinha: 'Dona Zuzu', raposa: 'Celeste' };

export const CAMERAS = {
  palco: { n: '01', nome: 'PALCO' },
  salao: { n: '02', nome: 'SALÃO' },
  teatrinho: { n: '03', nome: 'TEATRINHO' },
  deposito: { n: '04', nome: 'DEPÓSITO' },
  cozinha: { n: '05', nome: 'COZINHA', surda: true },
  banheiros: { n: '06', nome: 'BANHEIROS' },
  corredorA: { n: '07', nome: 'CORREDOR A' },
  cantoA: { n: '08', nome: 'CANTO A' },
  corredorB: { n: '09', nome: 'CORREDOR B' },
  cantoB: { n: '10', nome: 'CANTO B' },
};
