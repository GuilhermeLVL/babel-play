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

## Um capítulo novo

1. Pinte as cenas (copie `prepara2.py` e `camadas2.py`: o mapa é região → cor) e os desenhos soltos (o dicionário `D` de `colorir.py`).
   Pinte sempre à luz do dia: a noite é feita na hora, pela placa de vídeo.
2. Crie `<capítulo>.json`, asse e rode `luzes.mjs`: ele liga `bolinhas: true` no pacote. Sem isso o capítulo usa o palco de uma tinta.
3. Escreva a direção de cada cena em `src/lib/historia/bolinhas/direcao.ts`: enquadramento, luz, olhos, boca e a ordem das camadas.
