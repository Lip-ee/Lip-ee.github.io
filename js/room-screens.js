// O que aparece nos três monitores do quarto, desenhado em canvas.

const MONO = '"JetBrains Mono", ui-monospace, monospace';

export function drawEditor(ctx, w, h) {
  ctx.fillStyle = '#282a36';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#21222c';
  ctx.fillRect(0, 0, w, 34);
  ctx.fillRect(0, 34, 190, h);
  ['#28c840', '#febc2e', '#ff5f57'].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(w - 70 + i * 22, 17, 7, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.font = `15px ${MONO}`;
  ['experiencia', '  liderhub.ts', 'projetos', '  debugando.yml', '  deploy-de-sexta.gd', '  mike-on-mars.gd', '  vagalume.js', 'contato.sh', 'sobre.md'].forEach((f, i) => {
    ctx.fillStyle = i === 8 ? '#f8f8f2' : '#a3a8c3';
    if (i === 8) {
      ctx.fillStyle = '#44475a';
      ctx.fillRect(0, 62 + i * 30, 190, 28);
      ctx.fillStyle = '#f8f8f2';
    }
    ctx.fillText(f, 18, 82 + i * 30);
  });
  ctx.fillStyle = '#ff79c6';
  ctx.fillRect(190, 34, 130, 3);
  ctx.fillStyle = '#f8f8f2';
  ctx.fillText('sobre.md', 214, 60);
  // Cada linha: lista de [cor, texto]; a primeira pode trazer uma fonte maior.
  const lines = [
    [['#bd93f9', '# Filipe Campos', 'bold 24px']],
    [],
    [['#f1fa8c', '> Dev na LíderHub e criador do Debugando.']],
    [],
    [['#f8f8f2', 'Sou dev na LíderHub: desenvolvo features']],
    [['#f8f8f2', 'da plataforma e investigo bug em produção.']],
    [],
    [['#ff79c6', '- '], ['#f8f8f2', 'medi quanto um shader trava o jogo']],
    [['#ff79c6', '- '], ['#f8f8f2', 'escrevi uma Flórida inteira por sorteio']],
    [['#ff79c6', '- '], ['#f8f8f2', 'coloquei o Doom pra rodar no navegador']],
    [],
    [['#bd93f9', '## O que tem aqui', 'bold 18px']],
    [['#ff79c6', '- ['], ['#ff79c6', 'projetos/mike-on-mars.gd'], ['#8be9fd', '](#/mike-on-mars)']],
  ];
  lines.forEach((parts, i) => {
    const y = 104 + i * 32;
    ctx.font = `16px ${MONO}`;
    ctx.fillStyle = '#6c7396';
    ctx.fillText(String(i + 1).padStart(2, ' '), 210, y);
    let x = 250;
    for (const [color, text, font = '16px'] of parts) {
      ctx.font = `${font} ${MONO}`;
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
      x += ctx.measureText(text).width;
    }
  });
  ctx.fillStyle = '#191a21';
  ctx.fillRect(0, h - 24, w, 24);
}

export function drawStudio(ctx, w, h) {
  ctx.fillStyle = '#1d1e27';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ff0033';
  ctx.beginPath();
  ctx.roundRect(28, 24, 46, 32, 9);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(45, 31);
  ctx.lineTo(45, 49);
  ctx.lineTo(60, 40);
  ctx.fill();
  ctx.font = `bold 26px ${MONO}`;
  ctx.fillStyle = '#f8f8f2';
  ctx.fillText('Debugando', 88, 50);
  ctx.font = `16px ${MONO}`;
  ctx.fillStyle = '#a3a8c3';
  ctx.fillText('visualizações', 30, 98);
  ctx.font = `bold 46px ${MONO}`;
  ctx.fillStyle = '#50fa7b';
  ctx.fillText('▲ subindo', 30, 150);
  // gráfico subindo
  const pts = [0.92, 0.9, 0.86, 0.88, 0.8, 0.74, 0.77, 0.6, 0.52, 0.55, 0.38, 0.3, 0.18, 0.1];
  const gx = 30, gy = 190, gw = w - 60, gh = h - 230;
  const grad = ctx.createLinearGradient(0, gy, 0, gy + gh);
  grad.addColorStop(0, 'rgba(80,250,123,0.45)');
  grad.addColorStop(1, 'rgba(80,250,123,0)');
  ctx.beginPath();
  pts.forEach((p, i) => ctx.lineTo(gx + (i / (pts.length - 1)) * gw, gy + p * gh));
  ctx.lineTo(gx + gw, gy + gh);
  ctx.lineTo(gx, gy + gh);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.beginPath();
  pts.forEach((p, i) => ctx.lineTo(gx + (i / (pts.length - 1)) * gw, gy + p * gh));
  ctx.strokeStyle = '#50fa7b';
  ctx.lineWidth = 5;
  ctx.stroke();
}

const LOG = [
  ['#6c7396', '$ npm run debug -- --jogo gta6'],
  ['#8be9fd', 'carregando shaders...'],
  ['#50fa7b', '✓ shader compilado em 2.3 ms'],
  ['#f1fa8c', '⚠ queda de frame: 41 → 23 fps'],
  ['#ff79c6', '▶ medindo NPC #4021'],
  ['#ff5555', '✗ NPC não pensa (esperado)'],
  ['#8be9fd', 'gerando Flórida por sorteio...'],
  ['#50fa7b', '✓ 12.400 km² gerados'],
  ['#6c7396', '$ doom --navegador'],
  ['#50fa7b', '✓ E1M1 rodando a 60 fps'],
  ['#f1fa8c', '⚠ deploy na sexta detectado'],
  ['#ff5555', '✗ abortado por segurança'],
  ['#6c7396', '$ git commit -m "roteiro"'],
  ['#50fa7b', '✓ vídeo novo no forno'],
];

export function drawTerminal(ctx, w, h, offset) {
  ctx.fillStyle = '#191a21';
  ctx.fillRect(0, 0, w, h);
  ctx.font = `bold 20px ${MONO}`;
  ctx.fillStyle = '#bd93f9';
  ctx.fillText('debug.log', 24, 40);
  ctx.font = `17px ${MONO}`;
  const rows = Math.floor((h - 80) / 30);
  for (let i = 0; i < rows; i++) {
    const [color, text] = LOG[(offset + i) % LOG.length];
    ctx.fillStyle = color;
    ctx.fillText(text.slice(0, 34), 24, 84 + i * 30);
  }
  ctx.fillStyle = '#f8f8f2';
  ctx.fillRect(24, 84 + rows * 30 - 18, 11, 22);
}
