// Os papéis que aparecem na mesa. O vigia anterior, Osvaldo, deixou um por noite; o último não é dele.

export const RECADOS = {
  1: { de: 'Osvaldo', linhas: [
    'Pra quem pegar o turno da noite:',
    'Você fica na sala das 00h às 06h. Não sai. Os bonecos andam depois que a casa fecha. A gerência chama de "folga dos motores". Não discuta, não adianta.',
    'Eles só entram por essas duas portas. Botão de cima fecha. Botão de baixo acende o corredor. Acenda ANTES de decidir. Se tiver alguém parado ali, feche.',
    'O monitor sobe e desce na borda de baixo da tela. Veja por onde eles andam.',
    'A força vem do gerador e não dura a noite toda se você gastar à toa. Porta, luz e monitor: tudo gasta. Se zerar, as portas abrem sozinhas.',
    'Câmera 03, a Celeste. Olhe de vez em quando. Ela não gosta de ser esquecida.',
    'Às 6 eles voltam pro lugar.',
  ] },
  2: { de: 'Osvaldo', linhas: [
    'Voltou. Bom.',
    'O coelho, Jeremias, vem sempre pela esquerda. A galinha, Dona Zuzu, pela direita, e para na cozinha pra mexer nas panelas. A câmera de lá não tem imagem. Dá pra ouvir.',
    'Quando a cortina da 03 abrir, não deixe pra depois. Se o teatrinho estiver vazio, feche a porta da esquerda.',
    'Botão que não responde é porque alguém já entrou.',
  ] },
  3: { de: 'Osvaldo', linhas: [
    'Ontem ouvi alguém rir no salão. Não era a Celeste nem os dois.',
    'O Seu Anselmo não anda se você estiver olhando pra ele. Quando ele sair do palco você não vai ver, só ouvir. Ele vem pela direita.',
    'Ele para no canto B e espera você abaixar a cabeça pro monitor. Nessa hora a porta tem que estar fechada.',
  ] },
  4: { de: 'Osvaldo', linhas: [
    'Pedi pra sair na segunda. Falaram pra eu terminar a semana.',
    'Se a força acabar, fique quieto. Ele toca a caixinha antes. Às vezes dá 6 horas no meio da música.',
    'Não conte com isso.',
  ] },
  5: { de: 'Osvaldo', linhas: [
    'Contei as cabeças da prateleira do depósito. Tem uma a mais.',
    'Guarde a energia para depois das 4.',
  ] },
  6: { de: 'A gerência', linhas: [
    'AVISO INTERNO',
    'O sr. Osvaldo não faz mais parte do quadro. Favor não procurar.',
    'Por falta de pessoal, a hora extra de hoje é obrigatória. Os motores dos quatro artistas passaram por manutenção e estão respondendo melhor.',
  ] },
};

export const HOLERITES = {
  5: { titulo: 'Recibo de pagamento', linhas: [['Vigia noturno, 5 noites', 'Cz$ 1.200,00'], ['Desconto: lanche', 'Cz$ 85,00'], ['Desconto: lâmpadas do corredor', 'Cz$ 140,00'], ['Líquido', 'Cz$ 975,00']], pe: 'Há vaga para hora extra no sábado.' },
  6: { titulo: 'Recibo de hora extra', linhas: [['Sexta noite', 'Cz$ 300,00'], ['Desconto: porta amassada', 'Cz$ 290,00'], ['Líquido', 'Cz$ 10,00']], pe: 'A escala especial está liberada. Escolha com quem quer trabalhar.' },
  7: { titulo: 'Aviso de dispensa', linhas: [['Motivo', 'mexeu nos bonecos'], ['Aviso prévio', 'não tem'], ['Líquido', 'Cz$ 0,00']], pe: 'Devolva a lanterna e o crachá do sr. Osvaldo.' },
};
