# O app inteiro no desenho do Sinal: o que existe, o que o protótipo esqueceu e onde cada coisa fica

> Decisão do dono (24/12/2026): **o protótipo "Frasy Sinal" vence em tudo**. O desenho dele vira o app; o app de antes serve de lista de
> funções. O que o protótipo esqueceu é criado no desenho dele. Tudo atrás da flag `visual_sinal`, desligada em produção.

Feito abrindo as 36 telas do app em 24/12/2026 (1280 × 800, com dados de exemplo) e anotando cada botão, campo, aba e título, mais o que
mora em menus, folhas e flags desligadas; do outro lado, a mesma varredura no código do protótipo.

Estados: **pronto** = no arranjo do protótipo, com dado real · **acabamento** = funciona e já tem a letra, as cores, os blocos e os botões do
Sinal, mas ainda no arranjo antigo · **falta** = precisa de desenho próprio.

## 1. O que o protótipo tinha, e como está no app

| Tela                  | Do protótipo                                                               | Estado                                                                   |
| --------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Menu                  | Seis nomes no alto (embaixo no celular), número em Cartões, Buscar         | pronto                                                                   |
| Início                | Partículas mostram o que dá para fazer agora, quatro caminhos, "Continuar" | pronto                                                                   |
| Ao vivo, esperando    | Microfone em partículas, um botão                                          | pronto                                                                   |
| Ao vivo, legendando   | O som ao centro, histórico, palavras e ideias ao lado                      | pronto (a fala de agora em destaque, os avisos embaixo dela)             |
| Conversar             | Duas metades, a onda de quem fala                                          | pronto no computador (no celular, com as metades viradas, fica sem onda) |
| Cartões, Hoje         | A palavra que está saindo da memória, um botão                             | pronto                                                                   |
| Cartões, rodada       | A palavra se desfaz e se refaz conforme a resposta                         | pronto                                                                   |
| Cartões, Palavras     | Vitrine da palavra em 3D e a lista                                         | pronto                                                                   |
| Jogar                 | Vitrine do jogo em partículas e a grade com desenho por jogo               | pronto (falta o jogo por dentro)                                         |
| Biblioteca, Gravações | Vitrine e lista com desenho                                                | pronto (o desenho sai do assunto do título)                              |
| Biblioteca, Livros    | Vitrine e capas em partículas                                              | pronto (um desenho por livro)                                            |
| Gravação aberta       | Texto, Estudar, Resumo, com o som desenhado embaixo                        | pronto (falta a aba Leitura por dentro)                                  |
| Leitor de livros      | Página, narração, tradução no toque                                        | pronto (a página nasce nas cores do app; painéis no acabamento)          |
| Progresso             | Minutos em colunas, curva da memória que se arrasta, mapa de palavras      | pronto                                                                   |
| Estilo                | Temas, letra, matéria das partículas                                       | acabamento (é a tela Personalizar)                                       |
| Ajuda guiada          | Partículas que apontam o próximo passo de quem travou                      | falta                                                                    |

## 2. O que o protótipo esqueceu, e o lugar de cada coisa

| Função do app                                                                | Onde fica no Sinal                                                        | Estado                                    |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------- |
| Avisos (revisão, conquista, sessão salva), marcar como lida, preferências    | "Avisos" no alto, com o número                                            | pronto                                    |
| Conta: perfil, entrar, sair, convidado                                       | O círculo no alto, à direita                                              | pronto                                    |
| Assistente (iChat)                                                           | "Perguntar" no alto; no celular, no menu da conta. O botão flutuante saiu | acabamento (a janela por dentro)          |
| Missões do dia, nível, sequência, Seeds                                      | Início, logo depois da primeira dobra                                     | pronto                                    |
| Sessões recentes, criar conta, espaço de anúncio                             | Início, depois das missões                                                | pronto                                    |
| Trazer do Anki, colar lista, exportar cartões, enviar para o Anki            | Cartões: atalho em Hoje e menu "…"                                        | acabamento                                |
| Trilha (palavras de começo para quem ainda não gravou nada)                  | Cartões e Jogar, em "de onde vêm as palavras"                             | acabamento                                |
| Ajustes da memória, estudo livre, só as difíceis, desfazer, minha voz        | Dentro de Cartões e da rodada                                             | acabamento                                |
| Escolha do conteúdo ("Tudo", uma gravação, um baralho)                       | O mesmo seletor em Cartões, Jogar e Biblioteca                            | acabamento                                |
| Favoritos, ordem, sortear, recordes, mapa, "o que falta" de cada jogo        | Jogar                                                                     | acabamento                                |
| Retomar captura, fixar, renomear, excluir, exportar transcrição              | Vitrine da Biblioteca                                                     | acabamento                                |
| Métricas da gravação: fluência, inteligência lexical, falantes, anotações    | Gravação aberta                                                           | acabamento                                |
| Diário e Leituras (flags)                                                    | Menu da conta                                                             | acabamento                                |
| Voz de leitura                                                               | Menu da conta e Ajustes, Idiomas                                          | pronto (porta)                            |
| Conquistas, maestria, temporada, loja, coleção                               | "Personalizar", no menu da conta                                          | acabamento                                |
| Exportar o progresso, período, meta de nível, calendário                     | Progresso                                                                 | acabamento                                |
| Planos, assinatura, consumo, família, créditos                               | Menu da conta                                                             | acabamento                                |
| Ajustes: idiomas, aparência, notificações, processamento, privacidade, conta | Menu da conta (e Ctrl/⌘ + ,)                                              | acabamento                                |
| Glossário, registro formal ou informal, auditoria de idioma                  | Ajustes, Idiomas                                                          | acabamento                                |
| Chave própria de IA, modelos no aparelho, IA do computador                   | Ajustes, Processamento                                                    | acabamento                                |
| Baixar os dados, excluir a conta, autorizações                               | Ajustes, Privacidade e Conta                                              | acabamento                                |
| Modo desempenho, reduzir movimento, tamanho do texto, sons                   | Menu da conta e Ajustes, Aparência                                        | pronto (o palco para com menos movimento) |
| Entrar, criar conta, idade, responsável, primeiros passos                    | Antes do app                                                              | falta                                     |
| Diagnóstico, administração, página não encontrada, sem rede                  | Como hoje                                                                 | acabamento                                |
| Avatar 3D e língua de sinais (flags)                                         | Conversar e Perfil                                                        | falta decidir se entram                   |

## 3. O que muda por baixo

- **Um palco só** (`src/lib/sinal/palcoDoApp.ts`): um canvas atrás de todas as telas. A tela reserva um espaço com `<CenaSinal cena={…} />` e
  diz o que mostrar; trocar de tela é uma transição, não um corte. Sem cena à vista ele dorme e não gasta a placa de vídeo.
- **Os desenhos são nossos** (`public/sinal/desenhos.webp`, 145 kB, um por jogo e um por tipo de mídia; `public/sinal/assuntos/`, um arquivo de uns 5 kB por assunto, baixado só quando aparece; origem em `docs/FONTES.md`).
- **A informação nunca está só nas partículas**: a frase ao lado sempre diz a mesma coisa. Sem WebGL, a tela funciona igual.
- **Desligar a flag** devolve o app de antes, sem migração.

## 4. Ordem do que falta

1. Jogos por dentro, começando pelo Corredor (`2026-12-24-jogos-no-traco-do-sinal.md`).
2. Entrada: login, idade e primeiros passos.
3. Planos, Personalizar e Ajustes no arranjo novo.
4. Ajuda guiada. Site público.
5. Medir num celular de verdade antes de ligar a flag para alguém.
