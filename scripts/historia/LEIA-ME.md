# Da gravura às bolinhas

Como uma cena de `public/historias/<capítulo>/cenas.webp` vira `pontos/<cena>-<fina|grande>.pts`, o que o palco em bolinhas
(`src/lib/historia/palcoEmBolinhas.ts`) desenha. Precisa de Python com `numpy`, `scipy` e `Pillow`, um compilador C e o Chromium do
Playwright. Trabalhe numa pasta fora do repositório: os passos do meio pesam dezenas de megabytes.

```sh
R=$PWD; mkdir -p /tmp/alice && cd /tmp/alice && mkdir -p site/pontos pts leg
gcc -O2 -o pontilha $R/scripts/historia/arte/pontilha.c -lm
python3 $R/scripts/historia/arte/prepara.py      # c0 a c3: cor de cada região, cor da tinta, o que é sólido
python3 $R/scripts/historia/arte/aguada.py       # o que não tem contorno fechado (chão, água, folhagem)
python3 $R/scripts/historia/arte/camadas.py      # fundo, serras, figura: cor, espaçamento e volume de cada lugar
for f in pts/*.bin; do ./pontilha $f site/pontos/$(basename $f); done
python3 $R/scripts/historia/arte/prepara2.py && python3 $R/scripts/historia/arte/camadas2.py   # c4 a c8 e a portinha
python3 $R/scripts/historia/arte/colorir.py      # os desenhos soltos (desenhos-fina.bin e desenhos-grande.bin)
cd $R && node scripts/historia/assar.mjs /tmp/alice/site/pontos alice-1
node scripts/historia/luzes.mjs alice-1          # dia ou noite, fina ou grande, em cada trecho
npx vitest run tests/historia-bolinhas.test.ts
```

- `arte/pontilha.c` espalha as bolinhas: cada uma respeita o espaço da vizinha, as miúdas do contorno primeiro.
- `assar.mjs` calcula a que peças do corpo cada bolinha pertence (`vestir.js`, a mesma conta de `motor/boneco.js`) e comprime.
  **Mudou uma peça em `src/lib/historia/motor/cenas*.js`? Asse a cena de novo**: o teste acusa quando a lista de peças não bate
  com `<capítulo>.pecas.json`.
- `<capítulo>.json` diz que camadas de cada cena têm corpo (`ossos`) e a direção de luz e tamanho (`luzes`).

## Os capítulos 2 a 12: a cor vem de uma folha pintada

`arte/pintadas/` guarda as folhas coloridas (Higgsfield, 29/12/2026): `cenas-N.webp`, as nove cenas do capítulo, e `soltos-1..9.webp`, os
302 desenhos soltos que o capítulo 1 não tinha (`soltos.json` diz qual desenho é de qual capítulo). O traço é sempre o da gravura.

```sh
python3 $R/scripts/historia/arte/pintada.py 7 $R/scripts/historia/arte/pintadas/cenas-7.webp       # ou só algumas: ... 0 3
python3 $R/scripts/historia/arte/soltos.py /tmp/alice/soltos 7     # antes, rode colorir.py: os de k < 66 são do capítulo 1
cd $R && node scripts/historia/assar.mjs <pasta com i0..i8 e desenhos> alice-7 && node scripts/historia/luzes.mjs alice-7
```

Em `pintada.py`: `APAGA` repinta de papel, `VAO` esvazia um vão fechado que é só papel, `BRANCO` enche um pano branco que o traço não
fecha, `ABRE` espaça as bolinhas de uma cena cheia demais (o arquivo tem de caber em meio mega).

## Um capítulo novo

1. Pinte a folha das cenas e a dos desenhos soltos, sempre à luz do dia: a noite é feita na hora, pela placa de vídeo. Confira se a pintura
   não inventou nada (na cena da Lagarta ela tinha posto um cigarro).
2. Crie `<capítulo>.json`, asse e rode `luzes.mjs`: ele liga `bolinhas: true` no pacote. Sem isso o capítulo usa o palco de uma tinta.
3. Escreva a direção de cada cena em `src/lib/historia/bolinhas/direcaoDosCapitulos.ts` (enquadramento, luz, olhos, boca) e, se algo se
   mexe solto nela (água, fogo, folhas), em `ARES`, em `efeitos.ts`.
