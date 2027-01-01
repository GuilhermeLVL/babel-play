# Frasy

**Learn a language from what you already watch, play and talk about. Live captions and translation run on your own device.**

English · [Português](README.pt-BR.md) · [Español](README.es.md) · [Français](README.fr.md) · [中文](README.zh-CN.md)

[![CI](https://github.com/GuilhermeLVL/babel-play/actions/workflows/ci.yml/badge.svg)](https://github.com/GuilhermeLVL/babel-play/actions/workflows/ci.yml)
[![Security](https://github.com/GuilhermeLVL/babel-play/actions/workflows/seguranca.yml/badge.svg)](https://github.com/GuilhermeLVL/babel-play/actions/workflows/seguranca.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

![The games screen in Frasy, with the memory game selected and other games built from the learner's own words](docs/readme/games.webp)

_The games screen. Every card comes from words the person has heard or saved._

**[Open Frasy at frasy.com.br](https://frasy.com.br)** · [See it in the portfolio](https://full-stack-ai-portfolio.vercel.app/projects?p=frasy) · [Case study](https://full-stack-ai-portfolio.vercel.app/case-study/babel-play) · [Documentation](docs/README.md)

Built with TypeScript, React, WebGPU, ONNX Runtime, Express, Postgres, Supabase and Cloudflare Workers.

> The product is called Frasy. It grew out of an earlier project, Babel Play, and the repository keeps that name.

## The problem

Language courses use ready-made sentences. Many people stop because the content has nothing to do with their life, while they spend hours every week on videos, games and calls in the language they want to learn.

Frasy is for people who learn from that. It turns what you hear into captions, then into vocabulary, and brings each word back on the right day.

## How it works

1. **Pick a sound source**: a browser tab, the system audio or the microphone.
2. **Read along.** Captions and translation appear while people speak, in a window that can float over a video.
3. **Save a word** with one tap. It keeps the sentence it came from.
4. **Play.** There are 22 short games, and they use your words.
5. **Review.** The FSRS algorithm decides when each word comes back.

You can also read books, import Anki decks and subtitles, or put two people who speak different languages in front of one device with the interpreter.

|                                                                                   |                                                                                         |
| :-------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------: |
| ![Home screen with a live sound wave and the main actions](docs/readme/home.webp) | ![The book library, with Alice's Adventures in Wonderland open](docs/readme/books.webp) |

## Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/architecture-dark.svg">
  <img alt="Inside the device: sound goes through voice detection, speech to text and translation, becomes captions, and then words, games and review. Outside: cloud AI, only with consent, and a server that decides accounts, plans and quotas." src="docs/readme/architecture.svg">
</picture>

The same Express server runs on Cloudflare Workers, with Postgres on Supabase and media on R2, or on your own machine with Docker.

## Design decisions

| Decision                                                   | Why                                                                                                                         | What it costs                                           |
| :--------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------ |
| Models run on the device first                             | Audio can stay on the computer, and each hour of captions costs nothing to serve.                                           | Large downloads, and quality depends on the machine.    |
| The model is chosen by language and device                 | One small Whisper for everything was weak outside English. A router now picks between Parakeet, Whisper and Moonshine.      | More paths to test.                                     |
| The cloud needs consent, and partial text never goes there | A caption in progress changes every second. Sending it would cost money and expose more than needed.                        | The live line is less polished than the final one.      |
| Without an account, an in-memory server answers            | The screens call the same API in both cases. IndexedDB holds the data and nothing goes to Frasy's server.                   | Two implementations of each route, kept equal by tests. |
| The plan is decided only on the server                     | A client can be edited. It only shows what the server granted.                                                              | Paid features need a connection.                        |
| Cloudflare Workers and Postgres                            | Low fixed cost and a rollback in seconds. The record is in [ADR 0015](docs/adr/0015-cloudflare-workers-no-lugar-do-fly.md). | The bundle has a size limit, checked in CI.             |

The other decisions are in [docs/adr/](docs/adr).

## Patterns in the code

| Pattern                                       | Where                                                                                                                     |
| :-------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------ |
| Pure core, with no DOM and no network         | [`src/core/`](src/core)                                                                                                   |
| Ports and adapters for speech and translation | [`src/gateway/adapters/`](src/gateway/adapters)                                                                           |
| Routing as a pure function                    | [`src/gateway/sttRouter.ts`](src/gateway/sttRouter.ts), [`roteadorDeTraducao.ts`](src/core/harness/roteadorDeTraducao.ts) |
| Fallback with circuit breaker and budget      | [`src/core/gateway/`](src/core/gateway), [`src/core/robustness.ts`](src/core/robustness.ts)                               |
| One exit point for every request              | [`src/data/funil.ts`](src/data/funil.ts)                                                                                  |
| Architecture rules enforced by a linter       | [`audit/rules/ast-grep/`](audit/rules/ast-grep)                                                                           |
| Plans, limits and prices in one table         | [`src/core/planos.ts`](src/core/planos.ts)                                                                                |

## Where AI is used, and where it is not

**AI** separates voice from silence, writes what was said, translates and reads text aloud. Cloud models are optional. They go through OpenRouter with zero data retention, and only after consent.

**Code** decides which model runs, rejects a transcription or translation that looks wrong, chooses what falls in each game, schedules the reviews, and controls accounts, quotas and payments.

## How it was measured

Word errors in Portuguese and Spanish, on the same recorded sentences from the FLEURS dataset ([method and limits](docs/specs/2026-10-23-modelos-no-aparelho.md), in Portuguese):

| On the device | Portuguese, 100 sentences | Spanish, 50 sentences | Download |
| :------------ | ------------------------: | --------------------: | -------: |
| Parakeet v3   |                      5.8% |                  4.3% |   672 MB |
| Whisper base  |                     18.8% |                 15.3% |    80 MB |

It was measured on a Mac M5 Pro in October 2026. Parakeet needs about twice the memory, so the app asks before downloading it.

- CI runs more than 1,700 test files: unit, integration against a real Postgres, and browser tests with Playwright.
- It also checks types, bundle size, load, migrations, translations and architecture rules.
- A second workflow looks for vulnerabilities, leaked secrets and unsafe dependencies.

## Run it

You need Node 22.3 or newer.

```bash
npm install            # also copies the voice detection files into public/
cp .env.example .env   # no API key is needed for the models on the device
npm run dev:local      # http://localhost:3100, with login off
```

Open it through `localhost`, because the browser only allows the models in a secure context.

| Command                                | What it does                                   |
| :------------------------------------- | :--------------------------------------------- |
| `npm test`                             | Unit and integration tests                     |
| `npm run test:e2e`                     | Browser tests                                  |
| `npm run lint` and `npm run typecheck` | Static checks                                  |
| `npm run build`                        | Production build                               |
| `npm run vitrine`                      | The public version with fake login and billing |

To host it yourself with Docker, see [docs/deploy.md](docs/deploy.md).

## Known limits

- It works best on a computer with Chrome or Edge. Capturing system audio depends on the browser and the operating system.
- The first use of each model is a download.
- Translation on the device covers some language pairs. The others need the cloud or the browser's own translator.
- Some devices cannot run one of the translation models. The app then moves to the next one.
- Most internal documents are in Portuguese.

## Project structure

```text
src/core/         rules for study, games, plans and routing
src/gateway/      speech and translation models
src/data/         requests, and the in-memory server for people without an account
src/components/   React interface
server/           Express API, billing and cloud AI
extensao/         browser extension for captions
worker.ts         Cloudflare Workers entry point
openspec/         specifications
docs/             decisions, operation, audits and privacy records
```

## Contributing, security and license

Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Report a vulnerability privately, as explained in [SECURITY.md](SECURITY.md). Data sources and their licenses are in [docs/FONTES.md](docs/FONTES.md).

[MIT](LICENSE). Built by [Guilherme Pinheiro de Oliveira](https://full-stack-ai-portfolio.vercel.app/).
