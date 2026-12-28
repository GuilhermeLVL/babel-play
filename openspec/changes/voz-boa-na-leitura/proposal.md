# Voz de alta qualidade na leitura, em vários idiomas

## Why

O dono notou em 28/12/2026 que o modo narração não tem a voz boa do protótipo. A causa: a voz boa do protótipo é a gravação da história
da Alice (só em inglês), e o "Ouvir" do leitor depende da flag `voz_no_aparelho`, desligada em produção com os pesos já publicados em
`modelos.frasy.com.br/supertonic-3`. Sem ela, lê a voz do sistema. O app também só oferecia essa voz em português, inglês e espanhol,
embora o modelo leia 31 idiomas.

## What Changes

- A voz no aparelho passa a servir os 31 idiomas do modelo. Dos que o app ensina, hebraico e chinês seguem com a voz do sistema.
- A história animada ganha a dublagem em português, com a mesma voz: "Ouvir em" no menu e "Dublado" nos controles.
- "Ouvir o resumo" no detalhe do livro.
- `scripts/historia/dublar.py` gera a dublagem e confere cada frase com um Whisper.
- Na versão local a voz vem ligada, para o dono ouvir antes de decidir.

## Non-Goals

- Ligar a flag em produção (ato do dono, depois de ouvir). A voz continua fora do perfil protegido, do celular e do Quest: a licença dos
  pesos (OpenRAIL-M) e a memória que ela pede não mudaram.
- Voz boa no celular para qualquer livro: depende de publicar os pesos do Kitten (`voz-natural-no-aparelho-kitten`).

## Impact

- Specs: `voz-na-leitura` (nova)
- Código: `core/voz/supertonic.ts`, `core/historia/*`, `lib/historia/tocador.ts`, `components/views/livros/`, `public/historias/`
