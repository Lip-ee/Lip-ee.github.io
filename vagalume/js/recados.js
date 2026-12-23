// Tudo que se lê no jogo. O vigia anterior, Osvaldo, deixou um recado por noite; o último não é dele.
// A história da casa está espalhada: nestes papéis, nos cartazes, no cartão de ponto e no que a câmera 02 mostra às 00:12.

export const RECADOS = {
  1: { de: 'Osvaldo', linhas: [
    'Pra quem pegar o turno da noite:',
    'Você fica na bilheteria das 00h às 06h. Não sai. Os bonecos andam depois que a casa fecha. A gerência chama de "folga dos motores". Não discuta, não adianta.',
    'Eles só entram pelas duas portas daí. Botão vermelho fecha. Botão branco acende a luz do lado de fora. Acenda ANTES de decidir. Se tiver alguém parado ali, feche.',
    'O monitor sobe e desce na borda de baixo da tela. Veja por onde eles andam.',
    'A força vem do gerador e não dura a noite toda se você gastar à toa. Porta, luz e monitor: tudo gasta. Se zerar, as portas abrem sozinhas.',
    'Câmera 03, a Celeste. Olhe de vez em quando. Ela não gosta de ser esquecida.',
    'Às 6 eles voltam pro lugar.',
  ] },
  2: { de: 'Osvaldo', linhas: [
    'Voltou. Bom.',
    'O coelho, Jeremias, vem pela varanda e chega na porta da esquerda. A galinha, Dona Zuzu, dá a volta pelo fliperama e chega na direita. Ela para na cozinha pra mexer nas panelas. A câmera de lá não tem imagem. Dá pra ouvir.',
    'Quando a cortina da 03 abrir, não deixe pra depois. Se o teatrinho estiver vazio, feche a esquerda.',
    'Botão que não responde é porque alguém já entrou.',
    'Aqui tocava um trio de gente. Os bonecos vieram depois. Puseram a sanfona do homem no urso.',
  ] },
  3: { de: 'Osvaldo', linhas: [
    'Ontem ouvi a sanfona no salão. Uma nota só, comprida. O palco estava vazio.',
    'O Seu Anselmo não anda se você estiver olhando pra ele. Quando ele sair do palco você não vai ver, só ouvir. Ele vem pela direita, para na despensa e espera você abaixar a cabeça pro monitor. Nessa hora a porta tem que estar fechada.',
    'Tem um cartaz de procurado na parede daí. Leia os nomes.',
  ] },
  4: { de: 'Osvaldo', linhas: [
    'Anselmo Prates era o sanfoneiro e dono de metade da casa. A Celeste era filha dele, nove anos, mexia a marionete no intervalo. Na festa de 88 a luz caiu à meia-noite e doze. Quando voltou, o palco estava vazio.',
    'O sócio reabriu em um mês. Já com os bonecos.',
    'Se a força acabar, fique quieto. Ele toca a caixinha antes. Às vezes dá 6 horas no meio da música. Não conte com isso.',
  ] },
  5: { de: 'Osvaldo', linhas: [
    'Contei as cabeças na prateleira da oficina. Tem uma a mais, e está sem rosto.',
    'Se quiser ver a festa, câmera 02, meia-noite e doze. Eu não devia ter visto.',
    'Guarde energia pra depois das 4. Hoje eu não vou bater a saída.',
  ] },
  6: { de: 'A gerência', linhas: [
    'AVISO INTERNO',
    'O sr. Osvaldo não faz mais parte do quadro. Favor não procurar.',
    'Por falta de pessoal, a hora extra de hoje é obrigatória. Os motores dos quatro artistas passaram por manutenção e estão respondendo melhor.',
  ] },
};

export const HOLERITES = {
  5: { titulo: 'Recibo de pagamento', linhas: [['Vigia noturno, 5 noites', 'Cr$ 2.450.000,00'], ['Desconto: lanche', 'Cr$ 310.000,00'], ['Desconto: lâmpadas', 'Cr$ 480.000,00'], ['Líquido', 'Cr$ 1.660.000,00']], pe: 'Há vaga para hora extra no sábado.', carimbo: 'PAGO' },
  6: { titulo: 'Recibo de hora extra', linhas: [['Sexta noite', 'Cr$ 620.000,00'], ['Desconto: porta amassada', 'Cr$ 610.000,00'], ['Líquido', 'Cr$ 10.000,00']], pe: 'A escala especial está liberada. Escolha com quem quer trabalhar.', carimbo: 'PAGO' },
  7: { titulo: 'Aviso de dispensa', linhas: [['Motivo', 'mexeu nos bonecos'], ['Aviso prévio', 'não tem'], ['Líquido', 'Cr$ 0,00']], pe: 'Devolva a lanterna e o crachá do sr. Osvaldo.', carimbo: 'DISPENSADO' },
};

export const DIAS = ['', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

// Cada cena: [imagem, segundos, texto, som]. Clicar pula para a seguinte.
export const ABERTURA = [
  ['ab_fachada', 6.4, 'Interior de São Paulo, junho de 1993.', ''],
  ['ab_ponto', 5.2, 'O cartão do outro vigia continua na chapa. A última linha não tem saída.', 'ponto'],
];
export const FINAIS = {
  5: [
    ['fim_semana', 9, 'Sexta. O cartão do Osvaldo estava no meio dos seus papéis. Entrada 00:01. A saída está em branco.', 'papel1'],
  ],
  6: [
    ['fim_festa', 8.5, 'No domingo a casa abriu. O trio tocou inteiro, sem falhar uma nota.', 'xote'],
    ['fim_cabeca', 9, 'Na oficina, uma cabeça a mais. Já tem etiqueta.', 'silencio'],
  ],
};
