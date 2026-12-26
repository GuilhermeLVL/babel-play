# O protótipo "Frasy Sinal" no app de verdade

Data: 24/12/2026. Origem: pedido do dono para levar o protótipo ao app, primeiro local e depois em produção.

## Como cada parte entra

Uma peça por vez, cada uma atrás de uma flag que nasce desligada. Local (`npm run dev:local`) → PR com CI verde → staging → o dono liga na
produção. Nada do que existe sai do ar antes de a peça nova provar que faz o mesmo.

## O que no protótipo é encenação e no app já é real

| No protótipo                                | No app                                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------- |
| Legendas de exemplo no Ao vivo              | Captura, transcrição e tradução de verdade (`LiveCapture.tsx`, `gateway`) |
| Janela flutuante simulada                   | `DocumentPiP.tsx` e as legendas flutuantes                                |
| Gravações, cartões e progresso inventados   | Sessões, baralho FSRS e estatísticas da conta                             |
| Jogos com palavras fixas                    | Jogos com o vocabulário da pessoa (`src/core/minigames`)                  |
| Voz e IA emprestadas da página de protótipo | Vozes do aparelho e da nuvem, IA com cota e regra de idade                |

Ou seja: do protótipo vêm o desenho, o movimento e a organização. A função é a do app.

## Ordem

| #   | Peça                                               | Por que aqui                                                      | Estado           |
| --- | -------------------------------------------------- | ----------------------------------------------------------------- | ---------------- |
| 1   | Livro em história animada (`livro_em_historia`)    | Tela nova: não mexe em nenhuma que existe e traz o motor          | feita, desligada |
| 2   | Tema Sinal e as partículas como fundo do app       | É a base visual das próximas; entra como tema, sem trocar o atual | a fazer          |
| 3   | Legendar: partículas que reagem à voz de quem fala | O coração do produto; precisa medir para não atrasar a legenda    | a fazer          |
| 4   | Conversar em duas metades                          | Usa a peça 3                                                      | a fazer          |
| 5   | Jogar e Cartões, com os 900 desenhos novos         | Muitas telas; depende dos desenhos em pacote leve                 | a fazer          |
| 6   | Biblioteca e Início                                | Organização das telas, por último para reunir o resto             | a fazer          |
| 7   | Site público com livros, jogos e história          | Só anuncia o que já estiver ligado                                | feito (26/12)    |

## Cuidados

- `ParticleCanvas.tsx` já roda num Worker para não pesar na tela (auditoria de 26/09/2026). O motor novo roda na página: na peça 2 ele
  precisa ir para o Worker ou ficar só nas telas em que é o assunto.
- Existem ramos antigos de redesenho (`feat/redesign-v3`, `feat/redesign-design-system-v3`): conferir antes da peça 2 o que ainda vale.
- `polimento-movimento` e `cartoes` (OpenSpec) mexem nas mesmas telas das peças 5 e 6.
