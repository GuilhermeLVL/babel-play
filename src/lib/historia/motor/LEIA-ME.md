# O motor de partículas das histórias animadas

Veio do protótipo "Frasy Sinal" (dezembro de 2026), já validado, e aqui só tem o que a história usa.

| Arquivo           | O que é                                                                                              |
| ----------------- | ---------------------------------------------------------------------------------------------------- |
| `motor.js`        | A simulação na placa de vídeo (three.js): mola até o alvo, fluido que o ponteiro agita, passagens    |
| `boneco.js`       | Anima um desenho parado: peças com contorno, junta e pai; dá profundidade e limpa as emendas         |
| `cenas.js`        | As peças de cada cena do capítulo 1 de Alice, em pontos da imagem `cenas.webp` (3 colunas, 800×538)  |
| `cenasAlice2.js`  | As peças das cenas do capítulo 2 (`d0` a `d8`)                                                       |
| `cenasAlice3.js`… | As peças dos capítulos 3 a 12 (letras `e` a `n`), escritas com os atalhos de `pecas.js`              |
| `pecas.js`        | Os movimentos prontos: cabeça, balanço, pulo, voo, água, mato, tremor… Capítulo novo começa por aqui |
| `todasAsCenas.js` | Junta as cenas de todos os capítulos; é daqui que o palco lê                                         |
| `*.d.ts`          | O contrato com o TypeScript. Só `../palco.ts` importa daqui; nenhuma tela fala com o motor           |

Regras:

- Quem abre um motor tem de chamar `encerra()`: solta os ouvintes, para o laço e devolve a placa de vídeo.
- Sem WebGL 2, `criarMotor` devolve `null` e a tela mostra a mesma imagem parada (`DesenhoParado.tsx`).
- Com menos movimento pedido, `parado: true`: as cenas trocam sem viagem e nada salta.

## Um capítulo novo

O pacote mora em `public/historias/<nome>/`: `pacote.json` (contrato em `src/core/historia/tipos.ts`), `cenas.webp`,
`desenhos.webp` (células de 196 px, 10 por linha) e um MP3 por trecho. `tests/historia-pacote.test.ts` confere todos os
pacotes (e `tests/historia-cenas.test.ts`, todas as cenas): tempos com o mesmo número de palavras do texto, arquivos presentes, desenhos e alvos que existem.

Cada capítulo usa uma letra para as cenas (`c0`, `d0`…): crie o arquivo de cenas, some em `todasAsCenas.js`, aceite a letra
em `src/core/historia/conferir.ts` e ponha a pasta em `src/lib/historia/pacotes.ts`.
