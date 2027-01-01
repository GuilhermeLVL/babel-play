# Decisões

Os números entre colchetes são as fontes de `proposal.md`. O que não tem fonte está marcado como **hipótese**.

## 1. O que já está pronto

| Peça                                         | Estado na `main`                                                | Falta                                      |
| -------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------ |
| Páginas em HTML, sem depender de JS          | prontas (`scripts/site/gerar.ts`)                               | nada                                       |
| `sitemap.xml`, `robots.txt`, página 404      | prontos                                                         | data de mudança nas páginas fixas          |
| Dados estruturados                           | `Organization`, `WebSite`, `WebApplication`, `Offer`, `Article` | autor pessoa, data de revisão, perfis      |
| Guias                                        | 21, cerca de 25 mil palavras                                    | fontes, autor e experiência própria        |
| Página `/desempenho` (latência por aparelho) | pronta, atrás da flag `latencia_publicada`                      | amostra suficiente e a decisão de publicar |
| Medição de busca                             | nenhuma                                                         | tudo                                       |

## 2. Robôs: liberar a busca é uma decisão, treinar é outra

Para aparecer, a página precisa estar indexada e poder ter trecho mostrado; no Google, o site também precisa estar incluído nos
recursos de IA dentro do Search Console [1]. Cada empresa separa o robô de busca do de treino:

| Empresa    | Para aparecer na busca | Treino      | Visita a pedido da pessoa |
| ---------- | ---------------------- | ----------- | ------------------------- |
| OpenAI     | `OAI-SearchBot` [2]    | `GPTBot`    | `ChatGPT-User`            |
| Anthropic  | `Claude-SearchBot` [3] | `ClaudeBot` | `Claude-User`             |
| Perplexity | `PerplexityBot` [4]    | diz não ter | `Perplexity-User`         |

O `robots.txt` de hoje libera todos, menos em `/app`, `/api` e `/auth`. **Proposta: não mudar nada.** Bloquear só o treino não tira o
site da busca da OpenAI [2]; fazer isso ou não é escolha do dono **[D]**.

O `robots.txt` não basta: uma proteção da Cloudflare contra robôs pode barrar antes dele. A prova é buscar três páginas de fora e ler o
registro da Cloudflare, sem mudar configuração.

## 3. O conteúdo: primeiro o que só nós medimos

O Google recomenda conteúdo com experiência própria [1]. O Bing recomenda títulos claros, tabelas, perguntas e respostas, e dados com
fonte [5]. O repositório já tem medições que ninguém mais tem:

1. **"A legenda ao vivo no seu aparelho: quanto demora"**: é a `/desempenho`, com a amostra de cada aparelho.
2. **"Como medimos uma tradução de gíria"**: o método, os exemplos e onde erramos, a partir de `docs/auditoria/eval-*`.
3. **"Livros gratuitos em inglês por nível"**: a partir das fichas do catálogo de domínio público, com nível, tamanho e vocabulário.
   Uma página com filtro, e no máximo 20 páginas de livro, cada uma revisada. Gerar centenas delas seria o abuso em escala [1].

Cada página diz a data, o método, o tamanho da amostra e o que ela não prova. Número sem medição não entra.

**Os 21 guias.** Em vez de escrever mais, melhorar: a resposta nas duas primeiras frases, ao menos uma fonte por afirmação de estudo, um
exemplo feito no app quando couber, e quem escreveu e revisou. Guia que em 90 dias não tiver impressão na busca é fundido com outro.

O autor hoje é "Frasy". Trocar por uma pessoa real pede que ela tenha mesmo revisado o texto **[D]**.

## 4. Dados estruturados: completar, sem inventar

Não há marcação especial para IA; a comum ajuda nos resultados enriquecidos da busca normal [1]. Entram: `author` como pessoa,
`dateModified` com a data real da revisão, `sameAs` com os perfis oficiais, `VideoObject` onde houver vídeo e `Dataset` só na página de
medições. Não entram: nota, avaliação ou pergunta que não estejam visíveis na página.

## 5. Avisar o Bing

O IndexNow avisa os buscadores participantes quando uma página muda, e o Bing o recomenda também para as respostas de IA [5]. Um passo
depois do deploy de produção envia só os endereços que mudaram. A chave fica num arquivo público, então não é segredo. Falhar não
derruba o deploy. O Google não é coberto por ele: lá valem o sitemap e o Search Console (**hipótese**, a confirmar na lista de
participantes).

## 6. Vídeos e presença

Vídeos curtos da tela real: legenda ao vivo num vídeo próprio, palavra que vira jogo, livro com narrador. Sem trecho de filme, série ou
música de terceiros, e sem pessoa que não autorizou. O Search Console permite acompanhar perfis sociais e de vídeo junto do site [1].
Cada vídeo fica no perfil oficial e na página que fala do mesmo assunto, com a transcrição em texto.

Publicar, criar perfil e responder a alguém são atos do dono **[D]**.

## 7. Como saber se funcionou

| Medida                                     | Onde                                             | Hoje         | Quando olhar |
| ------------------------------------------ | ------------------------------------------------ | ------------ | ------------ |
| Páginas indexadas ÷ páginas no sitemap     | Search Console                                   | desconhecido | 30 dias      |
| Impressões e cliques por página            | Search Console                                   | desconhecido | todo mês     |
| Aparições em respostas de IA do Google     | Relatório de IA generativa do Search Console [1] | desconhecido | todo mês     |
| Citações no Copilot e perguntas de origem  | AI Performance do Bing [5]                       | desconhecido | todo mês     |
| Visitas de `chatgpt.com` e `perplexity.ai` | Registro de acesso agregado, sem cookie          | desconhecido | todo mês     |

Não há meta de visitas: sem linha de base, qualquer número seria chute. A meta sai depois de 60 dias medindo.

Indexar não é garantido, e o Google diz isso [1]. O prazo também não depende de nós.

## 8. Privacidade

O site não ganha rastreador. A origem da visita vem do registro do próprio servidor, somada por dia e sem identificar ninguém. Se for
preciso guardar algo além disso, a política de privacidade muda antes.
