## Why

A F2/F4 da auditoria de segurança (`security/F2-findings.md` e `security/F4-findings.md` na branch
`security/f1-f4-local`) achou três jeitos baratos de fazer a importação gastar CPU ou memória sem limite:

- **SEC-F2-1 (= SEC-F4-2, P2)** — `limparCampo` (`src/core/anki/campo.ts`) usava regexes de custo quadrático
  (`/<[^>]+>/`, `/<img[^>]*>/`, `/\[sound:[^\]]*\]/`, furigana `\[[^\]]*\]`; e `extrairCloze`/`extrairMidia` no mesmo
  arquivo). O servidor reaplica a limpeza a tudo que o cliente manda, ANTES de reservar o teto do import: um lote de 500
  notas de `'<'` sem `>` prendia o processo ~7,5 s; um "remapear" de 40 notas com campo bruto de 50.000 caracteres, ~71 s.
- **SEC-F2-2 (P2)** — `POST /api/import/web` passava o HTML ao `linkedom` e ao `Readability` só com teto de bytes (4 MB):
  uma página de 7,4 KB com 1.500 `<div>` aninhados prendia o processo ~20 s.
- **SEC-F2-6 (P3)** — o leitor de `.apkg` do navegador conta o teto de 300 MB nos bytes descompactados, mas `notes`/`cards`
  podiam ser VIEW (ou coluna gerada) calculada na consulta: um arquivo de 700 bytes travava o worker para sempre ou gerava
  400 MB de texto; o worker não tinha prazo.

## What Changes

- **Limpeza linear (SEC-F2-1):** os regexes com fechamento rodam só até o ÚLTIMO fechamento da string (`ateOUltimo`):
  nenhum casamento passa dele, então a saída é idêntica, e dentro desse trecho toda abertura casa em vez de varrer e
  falhar. `extrairCloze` e as imagens de `extrairMidia` viram varredura com `indexOf`. Conferido com 300 mil entradas
  aleatórias de fragmentos de HTML/cloze/furigana: saída igual à antiga em todas. No remapear, o campo bruto guardado é
  cortado no teto do fio (`TETOS_DA_NOTA.campoBruto`) antes de limpar; na entrada, o schema já recusa acima dos tetos
  (frente 2.000, verso/exemplo 4.000, campo bruto 50.000), antes de qualquer limpeza.
- **Import web com tetos de DOM (SEC-F2-2):** antes do `parseHTML`, conta as tags de abertura do HTML cru (teto de
  30.000, inclusive dentro de `<script>`, para nunca contar a menos); depois dele e antes do `Readability`, uma passada
  iterativa a partir do DOCUMENTO (todos os elementos do topo) recusa mais de 15.000 elementos, profundidade acima de 64
  níveis ou peso (soma das profundidades, o que o `Readability` paga) acima de 150.000; o `Readability` recebe
  `maxElemsToParse` como segunda trava. Estourar responde 400, como as outras falhas da rota.
- **`.apkg` adulterado (SEC-F2-6):** antes da primeira consulta, `notes`, `cards`, `col`, `fields`, `notetypes` e `decks`
  precisam ser TABELAS comuns em `sqlite_master` (nada de view, tabela virtual ou coluna gerada/oculta em
  `table_xinfo`); senão a leitura é recusada com mensagem clara. `lerBaralhoNoNavegador` ganha um prazo de 3 minutos:
  passado, o worker é encerrado e a promessa rejeita com mensagem amigável.

## Decisões e riscos aceitos

- **Sem `worker_threads` com prazo no import web.** Não existe no Worker (produção); os tetos limitam o pior caso medido
  dentro deles a ~260–330 ms pela rota no Mac de dev (antes: 20 s com 7 KB e sem limite com 4 MB), da ordem de um
  artigo de enciclopédia longo sintético (60 seções × 10 parágrafos, ~11.600 elementos, peso ~130 mil, ~240 ms), que
  passa. Uma página real maior que isso (~1,3× esse artigo em elementos ou peso, ou HTML com mais de 30 mil `<` seguidos
  de letra contando scripts inline) é recusada com a mensagem de página complexa demais. Não havia página real grande de
  fixture no repositório; a calibragem é sintética.
- **`extrairMidia`, imagem com `>` cru dentro das aspas do `src`** (`src="a>b.jpg"`): agora a tag acaba no primeiro `>`.
  HTML serializado escapa `>` como `&gt;` em atributo; caso fora do uso real, e só afeta a lista de nomes de mídia.
- **Mensagens novas sem chave de i18n:** seguem o padrão das mensagens de erro do leitor e do import web (texto pt-BR
  lançado e exibido como veio). O 400 do import web continua dizendo só "erro interno" ao cliente (`erroDeRota`).
- **`count(*)` em `notes` continua** (o total do arquivo aparece na tela como "truncado"): com `notes` garantida como
  tabela comum, ele custa o tamanho do arquivo, que já está sob o teto de 300 MB.

## Impact

- Código: `src/core/anki/campo.ts`, `src/core/anki/mapeamento.ts`, `server/import/web.ts`, `src/lib/anki/lerApkg.ts`,
  `src/lib/anki/lerBaralho.ts`.
- Testes: `tests/seguranca/importacao-endurecida-{campo,lote,web}.test.ts`.
- Nenhuma mudança de schema, rota, flag, plano ou cota.
