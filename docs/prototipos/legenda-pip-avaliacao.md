# Avaliação independente: protótipos da legenda flutuante (A, B, C), 16/12/2026

Método: li as 52 capturas em `legenda-pip-shots/`. Abri os três protótipos no Chromium (Playwright) no **painel da página**,
porque o navegador sem tela não abre a Document PiP real, e o painel usa o mesmo CSS e a mesma `container query`. Fiz
medições automáticas em 240×120, 360×200, 480×270, 320×560 e 800×450: controles visíveis sem mouse, botões fora da área,
alvos menores que 32 px, tamanho da letra do original e da tradução e linhas cortadas na borda. Também testei a ordem do Tab
e a região `aria-live`. Nada foi editado além deste arquivo.

## Notas (1 a 5)

| Caso de uso          | A. Faixa | B. Conversa | C. Cartão |
| -------------------- | :------: | :---------: | :-------: |
| Chamada de vídeo     |    3     |    **4**    |   **4**   |
| Filme/série          |  **4**   |      2      |     3     |
| Jogo                 |  **4**   |      2      |     3     |
| Aula/vídeo educativo |    3     |    **4**    |     3     |
| **Média**            |   3,5    |     3,0     | **3,25**  |

Recomendação: **C como base**, com a tipografia e o modo cinema do A e a lista de histórico do B. As "ideias de resposta" do B
ficam para uma proposta à parte. Detalhes no fim.

## O que é comum aos três (casca)

- Os estados parado, permissão, recusa, aba sem som e sem internet são **idênticos** nos três (`casca.js:126-160`). A comparação
  de estados entre eles não diferencia nada. Os cartazes são bons: ação principal à vista, cabem em 240×120
  (`*-240x120-parada.png`, `*-360x200-erroSemAudio.png`).
- **Faltam estados** que a auditoria pede (item 2): cota esgotada, modelo que não baixou e compartilhamento encerrado pelo
  navegador. No estado parado, também não há "Voltar ao Frasy" à vista.
- `requestWindow` é chamado sem `preferInitialWindowPlacement` (`casca.js:283`). O item 14 (abre por cima do app) continua aberto.
- O CSS vai inteiro num `<style>` com fontes em `data:` (resolve os itens 13 e "sem estilo"). Há `lang="pt-BR"` e `<title>`
  (resolve parte do item 12), mas não há `dir` (árabe continua LTR).
- **Leitor de tela**: o anunciador fala `Falante: <original em inglês>` dentro de uma região `pt-BR`
  (`casca.js:401`, medido: `lang` = `pt-BR`). O inglês sai com a voz portuguesa. Ele anuncia toda fala final e toda tradução em
  `polite`, o que, numa chamada, compete com o próprio áudio. Não há como desligar.
- **Falantes com nome** (Maya, Jordan, "para você") só existem no simulador. O app real tem diarização local anônima
  (`src/lib/speakerCluster.ts`), ou seja, "Pessoa 1/2". B e C dependem muito disso (cor, inicial, trilho por falante). Fica
  "bonito no print".
- Toast "Letra em 100%" aparece por cima do topo nas capturas `*-480x270-rever.png`: os avisos competem com o cabeçalho.

## A. Faixa de cinema

Pontos fortes:

- É a única em que o **original cresce com a janela** (medido: 15 px em 240×120, 25 px em 480×270, 32 px em 800×450).
- Tem pouquíssima carga cognitiva, e o jogo funciona com um relance.
- Os controles aparecem também com `:focus-within` (`a.css:56`), e o Tab chega a Pausar, Rever e Ajustes.

Problemas, com evidência:

- **Par trocado**: em 240×120 e no filme 480×270, aparece a tradução da fala anterior em cima do original da fala atual
  (`a-escuro-240x120-aoVivo.png`, `a-escuro-480x270-aoVivo-filme.png`). Quem estuda lê PT de uma frase e EN de outra.
- A **tradução fica em 12 px** em 240×120 e 360×200 (medido), abaixo do mínimo de 16 px da auditoria (item 8 só resolvido
  para o original).
- **Sem nenhum controle visível** sem mouse (medido: 0 botões em 240×120). Quem não passa o mouse não acha a pausa. O selo de
  estado ajuda pouco.
- **Sobreposições**:
  - o selo "Ao vivo" fica por cima do texto no modo aula (`a-escuro-480x270-aoVivo-aula.png`) e no painel
    (`a-painel-360x200.png`, esconde o nome "Priya");
  - "Continuar" e o aviso "Pausada. Espaço continua." caem em cima das falas (`a-escuro-480x270-pausada.png`);
  - o cartão da palavra cobre a linha da própria palavra tocada (`a-escuro-480x270-palavra.png`).
- **Área morta**: em 800×450 e 320×560, metade de cima fica vazia (`a-escuro-800x450-aoVivo.png`,
  `a-escuro-320x560-aoVivo.png`). A PiP é opaca, então o argumento "não tapa a cena" só vale se a pessoa encolher a janela.
- O nome do falante tem cerca de 11 px e o ponto do selo é vermelho-escuro sobre fundo escuro, com pouco contraste.

Itens da auditoria: resolve 3, 6, 7, 13 e o original do 8. Resolve em parte 1, 2, 4, 5, 11 e 12. Não resolve 14.

## B. Conversa

Pontos fortes:

- Tem o melhor histórico (quem disse o quê, "há 9 s", "3 novas").
- Tem a melhor barra de ações em 480×270 e 800×450, com rótulo em texto (Pausar, 10 s, Salvar).
- O seletor EN/PT/EN+PT fica à vista.
- O estado "sem internet" é o mais claro (`b-escuro-480x270-semConexao.png`).

Problemas, com evidência:

- **A letra não cresce**: o original fica em 14 px e a tradução em 12–13 px de 240×120 a 480×270 (medido). Só em 800×450 vai
  a 20/17 px. O item 8 não é resolvido.
- **Barra de rolagem nativa** visível em 240×120, 360×200 e 320×560 (`b-escuro-240x120-aoVivo.png`), o item 10 da auditoria.
- Em 240×120 e 360×200: a primeira linha fica cortada no topo (medido: 1 bloco cortado, 2 botões de palavra fora da área), não
  há selo de estado e não há controle sem mouse. Com o mouse, a barra cobre o texto (`b-extra-mini.png`).
- O "Voltar ao agora" cobre a tradução (`b-escuro-480x270-rever.png`).
- **Teclado**: o Tab passa por "Salvar esta frase" e pelas palavras de **cada fala do histórico** antes de chegar a Pausar
  (medido). A ordem cresce com a conversa. É a pior das três para teclado e leitor de tela.
- Filme e jogo: texto demais e cartões com borda puxam o olho (`b-escuro-480x270-aoVivo-filme.png`).
- **"Ideias de resposta"** (`b-extra-ideias.png`): é chamada de IA extra (custo e plano), exige saber o nome da pessoa e
  sugere a um menor o que dizer numa conversa com terceiros. Precisa de decisão de produto, ECA e custo (`custo-de-ia`) antes
  de entrar.

Itens da auditoria: resolve 3, 6, 13 e o 7 em boa parte. Resolve em parte 1, 2, 4, 5, 11 e 12. Não resolve 8, 10 e 14.

## C. Cartão que se adapta

Pontos fortes:

- É o **único com controles sempre visíveis** na tira 240×120: disco de pausa, rever e mais (medido: 3 botões, todos dentro).
- A frase fica estável, a linha "agora" fica separada, e "Palavras novas" ajuda a aprender.
- Funciona de 240×120 a 800×450 sem botão fora da área (medido).

Problemas, com evidência:

- **Tira sem tradução**: em 240×120, só o original (medido: 0 traduções). É o item 5 ao contrário. Para criança no jogo ou no
  filme, a tradução é o que importa.
- **Original cortado no topo do cartão** em 360×200, no filme em 480×270 e no painel (`c-escuro-360x200-aoVivo.png`,
  `c-escuro-480x270-aoVivo-filme.png`, `c-painel-360x200.png`). A primeira linha some sob um esmaecimento, sem reticências.
- **Espaço vazio dentro do cartão**: o texto fica ancorado embaixo e sobra um buraco entre o nome e a frase
  (`c-escuro-240x120-aoVivo.png`, `c-escuro-480x270-aoVivo-aula.png`, `c-escuro-800x450-aoVivo.png`). É exatamente o espaço que
  faltou para a tradução e para a linha cortada.
- **Tradução presa em 12 px** em 480×270 e 800×450, enquanto o original vai a 18 e 30 px (medido). A hierarquia fica
  desequilibrada, e o item 8 só fica resolvido para o original.
- **Trilho**: blocos coloridos sem rótulo nem legenda (o que é cada cor?). Têm 24 px de altura, e o da fala em andamento tem
  24×24 (medido), abaixo do alvo de 32/44 px.
- **Coluna 320×560**: a lista "Antes" repete a fala do cartão e a da linha "agora", e corta linhas em cima e embaixo, com
  barra de rolagem (`c-escuro-320x560-aoVivo.png`).
- O cartão da palavra cobre a tradução da frase (`c-escuro-480x270-palavra.png`).
- São quatro formas para manter e testar.

Itens da auditoria: resolve 3, 4, 6, 13 e o original do 8. Resolve em parte 1, 2, 7, 9, 10, 11 e 12. Não resolve 5 (agora
pelo lado contrário) nem 14.

## Recomendação

Usar **C como base**. É o único que resolve controles alcançáveis em qualquer tamanho e frase estável para ler. Mas não
implementar como está. Aproveitar:

- **do A**: a escala da letra que preenche a área (aplicada também à tradução) e o modo cinema (sem moldura, travessão, some
  no silêncio) quando o cenário for filme ou série;
- **do B**: a lista de histórico com "N novas" no lugar do "Antes" duplicado da coluna, a barra de ações com rótulo nas
  janelas médias e o aviso de "sem internet";
- **deixar fora por enquanto**: as "ideias de resposta" do B (proposta própria, com custo e regras para menores) e o trilho
  colorido por nome até haver rótulo e falantes anônimos reais.

Antes de decidir, testar com um adolescente numa chamada e num episódio de verdade, como o próprio índice sugere.

## Os 5 ajustes mais importantes antes de implementar

1. **Original e tradução da mesma fala, sempre juntos, e nunca cortar o original.**
   - Na tira, mostrar as duas línguas com reticências e "ver tudo".
   - Usar o espaço vazio do cartão em vez de esmaecer a primeira linha.
   - Acabar com o par trocado do A.
2. **Tradução escalando com a janela**, com mínimo de 16 px. Hoje fica em 12 px no A pequeno, no C médio e grande e no B até
   480×270.
3. **Nada por cima do texto.** Selo de estado, Continuar, aviso de letra, barra de hover, "Voltar ao agora" e cartão da
   palavra precisam de faixa reservada ou empurrar o conteúdo. O cartão da palavra não pode cobrir a palavra.
4. **Estados e abertura completos**:
   - cota esgotada, modelo que não baixou e compartilhamento encerrado, cada um com uma ação;
   - "Voltar ao Frasy" à vista quando parado;
   - `preferInitialWindowPlacement: true` e limite de tamanho (item 14).
5. **Acessibilidade e realismo**:
   - `lang="en"` no anúncio do original, opção para silenciar ou limitar os anúncios do leitor de tela e `dir` no documento;
   - ordem de Tab com os controles principais primeiro, alvos ≥ 32 px no mouse e 44 px no toque (trilho e palavras);
   - desenhar com falantes anônimos ("Pessoa 1/2"), que é o que a diarização local entrega.
