// Modo de teste (index.html?debug): pula para qualquer noite e hora, acelera o relógio,
// mostra o que cada animatrônico está fazendo e deixa mandar cada um se mexer. T esconde a folha.

import { NOMES, CAMERAS } from './regras.js';

const LUGAR = { porta: 'NA PORTA', dentro: 'DENTRO DA SALA' };
const FASES = ['escondida', 'espiando', 'de fora', 'correndo'];

export function abre(jogo) {
  const folha = document.createElement('div');
  folha.id = 'teste';
  folha.innerHTML = `
    <b>FOLHA DE TESTE</b> <span id="t-estado"></span>
    <p>noite <select id="t-noite">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<option>${n}</option>`).join('')}</select>
       hora <select id="t-hora">${[0, 1, 2, 3, 4, 5].map((h) => `<option value="${h}">${h || 12} AM</option>`).join('')}</select>
       <button data-faz="ir">ir</button></p>
    <p>relógio ${[1, 4, 15, 60].map((v) => `<button data-vel="${v}">${v}x</button>`).join(' ')}</p>
    <p>energia <button data-energia="100">100</button> <button data-energia="5">5</button> <button data-energia="0">acabar</button>
       <label><input type="checkbox" id="t-imortal"> ninguém me pega</label></p>
    <table>${Object.entries(NOMES).map(([q, nome]) => `<tr><td>${nome}</td><td id="t-${q}"></td><td><button data-mexe="${q}">mexer</button> <button data-pega="${q}">susto</button></td></tr>`).join('')}</table>
    <p><button data-faz="seis">dar 6 horas</button> <button data-faz="libera">liberar todas as noites</button></p>
    <p><button data-faz="abertura">abertura</button> <button data-faz="final5">final da 5ª</button> <button data-faz="final6">final da 6ª</button> <button data-faz="festa">festa de 88 (câmera 02)</button></p>`;
  document.body.append(folha);

  folha.addEventListener('click', (e) => {
    const { faz, vel, energia, mexe, pega } = e.target.dataset, n = jogo.noite;
    if (faz === 'ir') jogo.comeca(+folha.querySelector('#t-noite').value, { hora: +folha.querySelector('#t-hora').value, semRecado: true });
    if (faz === 'libera') { jogo.progresso.aberta = 7; if (jogo.estado === 'menu') jogo.abreMenu(); }
    if (faz === 'abertura') jogo.filme(0); else if (faz === 'final5') jogo.filme(5); else if (faz === 'final6') jogo.filme(6);
    if (vel) jogo.velocidade = +vel;
    if (!n || jogo.estado !== 'noite') return;
    if (faz === 'seis') n.tempo = 539.5;
    if (faz === 'festa') { n.tempo = 17; if (!n.monitor) n.mexeMonitor(); n.trocaCamera('salao'); }
    if (energia) { n.energia = +energia || 0.001; }
    if (mexe) jogo.mexe(mexe);
    if (pega) { n.imortal = false; n.pega(pega); }
  });
  folha.querySelector('#t-imortal').addEventListener('change', (e) => { if (jogo.noite) jogo.noite.imortal = e.target.checked; });
  addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 't') folha.hidden = !folha.hidden; });

  setInterval(() => {
    const n = jogo.noite;
    folha.querySelector('#t-estado').textContent = n ? `${jogo.estado}, ${(n.tempo / 90).toFixed(2)} h, ${n.energia.toFixed(1)}%, gasto ${n.consumo}, ${jogo.velocidade}x` : jogo.estado;
    for (const q of Object.keys(NOMES)) {
      const b = n?.bichos[q];
      folha.querySelector('#t-' + q).textContent = b ? `${LUGAR[b.lugar] || CAMERAS[b.lugar].nome}${q === 'raposa' ? ', ' + FASES[b.fase] : ''}, nível ${b.nivel}, tenta em ${Math.max(0, b.intervalo - b.relogio).toFixed(1)}s, tirou ${b.sorte}` : '';
    }
  }, 150);
}
