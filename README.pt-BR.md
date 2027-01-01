# Frasy

**Aprenda um idioma com o que você já assiste, joga e conversa. Legenda e tradução ao vivo rodam no seu próprio aparelho.**

[English](README.md) · Português · [Español](README.es.md) · [Français](README.fr.md) · [中文](README.zh-CN.md)

[![CI](https://github.com/GuilhermeLVL/babel-play/actions/workflows/ci.yml/badge.svg)](https://github.com/GuilhermeLVL/babel-play/actions/workflows/ci.yml)
[![Segurança](https://github.com/GuilhermeLVL/babel-play/actions/workflows/seguranca.yml/badge.svg)](https://github.com/GuilhermeLVL/babel-play/actions/workflows/seguranca.yml)
[![Licença: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

![A tela de jogos do Frasy, com o jogo da memória escolhido e outros jogos feitos com as palavras da própria pessoa](docs/readme/games.webp)

_A tela de jogos. Cada carta vem de palavras que a pessoa ouviu ou guardou._

**[Abrir o Frasy em frasy.com.br](https://frasy.com.br)** · [Ver no portfólio](https://full-stack-ai-portfolio.vercel.app/projects?p=frasy) · [Estudo de caso](https://full-stack-ai-portfolio.vercel.app/case-study/babel-play) · [Documentação](docs/README.md)

Feito com TypeScript, React, WebGPU, ONNX Runtime, Express, Postgres, Supabase e Cloudflare Workers.

> O produto se chama Frasy. Ele nasceu de um projeto anterior, o Babel Play, e o repositório manteve esse nome.

## O problema

Curso de idioma usa frase pronta. Muita gente para porque o conteúdo não tem a ver com a vida dela, enquanto passa horas por semana em vídeos, jogos e chamadas na língua que quer aprender.

O Frasy é para quem aprende com isso. Ele transforma o que você ouve em legenda, depois em vocabulário, e traz cada palavra de volta no dia certo.

## Como funciona

1. **Escolha de onde vem o som**: uma aba do navegador, o som do sistema ou o microfone.
2. **Acompanhe lendo.** A legenda e a tradução aparecem enquanto as pessoas falam, numa janela que pode flutuar sobre o vídeo.
3. **Guarde uma palavra** com um toque. Ela leva junto a frase de onde saiu.
4. **Jogue.** São 22 jogos curtos, e eles usam as suas palavras.
5. **Revise.** O algoritmo FSRS decide quando cada palavra volta.

Dá também para ler livros, importar baralhos do Anki e legendas, ou pôr duas pessoas de línguas diferentes na frente do mesmo aparelho com o intérprete.

|                                                                                  |                                                                                  |
| :------------------------------------------------------------------------------: | :------------------------------------------------------------------------------: |
| ![Tela inicial com uma onda de som e as ações principais](docs/readme/home.webp) | ![A biblioteca, com Alice no País das Maravilhas aberto](docs/readme/books.webp) |

## Arquitetura

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/architecture.pt-BR-dark.svg">
  <img alt="Dentro do aparelho: o som passa por detecção de voz, fala em texto e tradução, vira legenda, e depois palavras, jogos e revisão. Fora: a IA na nuvem, só com autorização, e um servidor que decide contas, planos e cotas." src="docs/readme/architecture.pt-BR.svg">
</picture>

O mesmo servidor Express roda no Cloudflare Workers, com Postgres no Supabase e mídia no R2, ou na sua máquina com Docker.

## Decisões de projeto

| Decisão                                                     | Por quê                                                                                                                                     | O que custa                                            |
| :---------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ | :----------------------------------------------------- |
| Os modelos rodam primeiro no aparelho                       | O áudio pode ficar no computador, e cada hora de legenda não custa nada para servir.                                                        | Downloads grandes, e a qualidade depende da máquina.   |
| O modelo muda conforme o idioma e o aparelho                | Um único Whisper pequeno era fraco fora do inglês. Hoje um roteador escolhe entre Parakeet, Whisper e Moonshine.                            | Mais caminhos para testar.                             |
| A nuvem pede autorização, e texto parcial nunca vai para lá | A legenda em andamento muda a cada segundo. Mandá-la custaria dinheiro e exporia mais do que precisa.                                       | A linha ao vivo é menos polida que a final.            |
| Sem conta, quem responde é um servidor em memória           | As telas chamam a mesma API nos dois casos. O IndexedDB guarda os dados e nada vai ao servidor do Frasy.                                    | Duas versões de cada rota, mantidas iguais por testes. |
| O plano é decidido só no servidor                           | Um cliente pode ser alterado. Ele só mostra o que o servidor concedeu.                                                                      | Funções pagas exigem conexão.                          |
| Cloudflare Workers e Postgres                               | Custo fixo baixo e volta à versão anterior em segundos. O registro está no [ADR 0015](docs/adr/0015-cloudflare-workers-no-lugar-do-fly.md). | O pacote tem limite de tamanho, conferido na CI.       |

As outras decisões estão em [docs/adr/](docs/adr).

## Padrões usados no código

| Padrão                                       | Onde                                                                                                                      |
| :------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------ |
| Núcleo puro, sem DOM e sem rede              | [`src/core/`](src/core)                                                                                                   |
| Portas e adaptadores para fala e tradução    | [`src/gateway/adapters/`](src/gateway/adapters)                                                                           |
| Roteamento como função pura                  | [`src/gateway/sttRouter.ts`](src/gateway/sttRouter.ts), [`roteadorDeTraducao.ts`](src/core/harness/roteadorDeTraducao.ts) |
| Reserva com circuit breaker e orçamento      | [`src/core/gateway/`](src/core/gateway), [`src/core/robustness.ts`](src/core/robustness.ts)                               |
| Um único ponto de saída para toda requisição | [`src/data/funil.ts`](src/data/funil.ts)                                                                                  |
| Regras de arquitetura cobradas por linter    | [`audit/rules/ast-grep/`](audit/rules/ast-grep)                                                                           |
| Planos, limites e preços numa tabela só      | [`src/core/planos.ts`](src/core/planos.ts)                                                                                |

## Onde a IA entra e onde é regra

**A IA** separa voz de silêncio, escreve o que foi dito, traduz e lê texto em voz alta. Os modelos de nuvem são opcionais. Eles passam pelo OpenRouter sem retenção de dados, e só com autorização.

**O código** decide qual modelo roda, recusa transcrição ou tradução com cara de errada, escolhe o que cai em cada jogo, agenda as revisões e controla contas, cotas e pagamento.

## Como foi medido

Erro por palavra em português e espanhol, nas mesmas frases gravadas do conjunto FLEURS ([método e limites](docs/specs/2026-10-23-modelos-no-aparelho.md)):

| No aparelho  | Português, 100 frases | Espanhol, 50 frases | Download |
| :----------- | --------------------: | ------------------: | -------: |
| Parakeet v3  |                  5,8% |                4,3% |   672 MB |
| Whisper base |                 18,8% |               15,3% |    80 MB |

Foi medido num Mac M5 Pro, em outubro de 2026. O Parakeet usa cerca do dobro de memória, então o app pergunta antes de baixá-lo.

- A CI roda mais de 1.700 arquivos de teste: unidade, integração com um Postgres de verdade e navegador com Playwright.
- Ela também confere tipos, tamanho do pacote, carga, migrações, traduções e regras de arquitetura.
- Um segundo fluxo procura vulnerabilidades, segredos vazados e dependências inseguras.

## Como rodar

Você precisa de Node 22.3 ou mais novo.

```bash
npm install            # também copia os arquivos da detecção de voz para public/
cp .env.example .env   # os modelos no aparelho não pedem chave de API
npm run dev:local      # http://localhost:3100, com o login desligado
```

Abra por `localhost`, porque o navegador só libera os modelos num contexto seguro.

| Comando                              | O que faz                                        |
| :----------------------------------- | :----------------------------------------------- |
| `npm test`                           | Testes de unidade e integração                   |
| `npm run test:e2e`                   | Testes no navegador                              |
| `npm run lint` e `npm run typecheck` | Checagens estáticas                              |
| `npm run build`                      | Build de produção                                |
| `npm run vitrine`                    | A versão pública com login e cobrança de mentira |

Para hospedar você mesmo com Docker, veja [docs/deploy.md](docs/deploy.md).

## Limites conhecidos

- Funciona melhor num computador com Chrome ou Edge. Capturar o som do sistema depende do navegador e do sistema operacional.
- O primeiro uso de cada modelo é um download.
- A tradução no aparelho cobre alguns pares de idiomas. Os outros dependem da nuvem ou do tradutor do próprio navegador.
- Alguns aparelhos não conseguem rodar um dos modelos de tradução. O app passa para o próximo.

## Estrutura do projeto

```text
src/core/         regras de estudo, jogos, planos e roteamento
src/gateway/      modelos de fala e tradução
src/data/         requisições, e o servidor em memória de quem não tem conta
src/components/   interface em React
server/           API em Express, cobrança e IA na nuvem
extensao/         extensão de navegador para legendas
worker.ts         entrada do Cloudflare Workers
openspec/         especificações
docs/             decisões, operação, auditorias e registros de privacidade
```

## Contribuir, segurança e licença

Leia o [CONTRIBUTING.md](CONTRIBUTING.md) e o [código de conduta](CODE_OF_CONDUCT.md). Relate uma vulnerabilidade em particular, como explica o [SECURITY.md](SECURITY.md). As fontes de dados e as licenças delas estão em [docs/FONTES.md](docs/FONTES.md).

[MIT](LICENSE). Feito por [Guilherme Pinheiro de Oliveira](https://full-stack-ai-portfolio.vercel.app/).
