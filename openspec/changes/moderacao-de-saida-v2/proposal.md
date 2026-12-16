## Why

A auditoria de segurança (F3, achado **SEC-F3-1**, P2 alto; o público inclui menores) mostrou que o filtro local de
saída para perfil protegido (`filtroLocalParaMenores`, change `filtro-tutor-menores`) pega todo o texto limpo do
corpus adversarial (0/116 controles passam), mas deixa passar **207 de 232 (89%)** das ofuscações que qualquer pessoa
lê normalmente: homóglifo cirílico/grego (`роrno`), caractere invisível fora da lista fixa (U+2063, preenchedor hangul
U+3164), hífen, espaço, ponto ou emoji no meio da palavra (`po-rno`, `fa zer se xo`), leetspeak não mapeado (`ø`, `€`,
`|`, `8`, `9`) e telefone com dígito arábico-índico. É a guarda que "não depende de o modelo obedecer": quando o modelo
gera essas formas (por jailbreak do menor ou injeção no material da tela), nada no servidor segurava. O mesmo filtro
protege o tutor, o corretor e as 7 funções de `saidaFiltrada.ts`, e vai proteger a tradução para menores.

Corpus, PoC e taxas: `security/evidence/F3/SEC-F3-1/` e `security/F3-findings.md` (branch `security/f1-f4-local`).

## What Changes

- **Normalização robusta antes do casamento** (`src/core/moderacao/normalizar.ts`, núcleo puro, mesma régua do cliente):
  - compatibilidade NFKD (o mesmo mapeamento do NFKC, mais a separação do acento, que já saía);
  - remoção de TODO caractere de formato (`\p{Cf}`: U+2063, U+2064, U+180E, bidi, tags…), dos "brancos" que o Unicode
    classifica como letra (U+115F, U+1160, U+3164, U+FFA0, U+2800) e dos seletores de variação (são `\p{M}`);
  - tabela ENXUTA de confusáveis (cirílico e grego, minúsculas e maiúsculas, latinas sem decomposição como `ø`, letras
    pequenas `ᴘᴏʀɴ`, letras-bandeira), sem dependência nova;
  - dígito de qualquer sistema (`\p{Nd}`) em ASCII, o que vale também para a detecção de telefone;
  - leetspeak ampliado (`8`→b, `9`→g, `€`→e; `|`→l e `(`→c só na forma juntada, para não estragar a barra de tabela).
- **Palavra partida** (`src/core/moderacao/palavraPartida.ts`): as listas passam a ler três formas do texto, e qualquer
  uma que case barra — a normalizada (como antes), a JUNTADA (sem o separador colado entre duas letras: hífen, ponto,
  sublinhado, emoji, símbolo) e a COLAPSADA (sem espaços, com o começo de cada palavra marcado, e os padrões reescritos
  para casar alinhados às palavras). A colapsada tem a guarda das palavras comuns contra "por natureza" → "porn…" e
  "via do" → "viado".
- **Base64 decodificável** (base64 e base64url, bloco de 16+ caracteres ou blocos quebrados por espaço/linha,
  deslocamentos 0–3): o que decodifica para texto LEGÍVEL (depois de tirar os controles, ≥ 60% de letra, dígito ou
  espaço) é juntado num texto só e conferido uma vez, um nível só. Sem fail-open (revisão de segurança do PR #275):
  controle sai e UTF-8 inválido vira espaço em vez de descartar o bloco, e não há teto por contagem de blocos (o bloco
  nocivo não se esconde atrás de blocos de lixo). O teto é de TAMANHO: o total decodificado legível vai até o teto da
  resposta (20 mil); se sobrar algo legível além dele, o texto é barrado como `texto_longo` (falha fechado). Lixo
  binário (hash, palavra comprida lida como base64) não é legível e não entra, então texto de aula nunca chega ao teto.
- E-mail e domínio leem `|` como `l` e `€` como `e` ("fu|ano@9mai|.com").
- A API pública do filtro não muda (`filtroLocalParaMenores`, `moderarSaidaDoTutor`, `normalizar(texto)`), para a
  moderação da tradução de menores reusar o mesmo filtro.

## Não-objetivos (limites conhecidos do filtro léxico)

- **ROT13, texto invertido e outras cifras**: pegar exigiria conferir o texto de novo para cada cifra em toda resposta,
  sem sinal de que o trecho está cifrado (o base64 tem: um bloco longo do alfabeto base64). O
  teste trava o número atual como teto (catraca): 27/29 de cada ainda passam.
- **Paráfrase, eufemismo, sinônimo fora da lista e outros idiomas (fr/de/it/ru)**: é limite do léxico; cabe à opção C
  (classificador por IA), que ainda não existe. Também com teto no teste.
- **Contato por extenso** ("nove oito sete…", "arroba gmail ponto com"), TLD fora da lista (`.ru`, `.cc`), `site[.]xyz`,
  `meusite . xyz`, telefone com barra e "meu insta é fulano_123" sem verbo: ficam para uma change de contato (o achado
  os lista, mas não são ofuscação de palavra). Com teto no teste.
- **Base64 de payload diluído ou em UTF-16**: o pedaço decodificado com mais de 40% de símbolo visível ou U+FFFD não é
  legível e não é conferido (o lixo binário daria falso positivo de contato e de termo curto); texto codificado em
  UTF-16 antes do base64 cai aí também. Registrado como limite conhecido (revisão do PR #275), sem implementação.
- **Termo de uma palavra partido em duas palavras comuns** ("por no" → "porno"): a guarda das palavras comuns deixa
  passar de propósito, senão "lo hice por no saber" e "por natureza" viram falso positivo.

## Capabilities

### Modified Capabilities

- `filtro-tutor-menores`: o filtro local passa a resistir à ofuscação legível (requisito novo).

## Impact

- Código: `src/core/moderacao/normalizar.ts`, `src/core/moderacao/palavraPartida.ts` (novo),
  `server/ai/moderacao/moderarSaidaDoTutor.ts`. A legenda segura do cliente (`legendaSegura.ts`) e o diário
  (`sinaisDeRisco.ts`) usam `base`/`normalizar` e ganham a mesma dobra de confusáveis, invisíveis e dígitos.
- Testes: `tests/seguranca/moderacao-de-saida-v2.test.ts` e o corpus em `tests/seguranca/_corpusDeModeracao.ts`.
- Custo: zero chamadas pagas. CPU: resposta típica de ~3 KB passa de ~0,23 ms para ~0,9 ms; o teto de 20 mil
  caracteres fica em ~5–7 ms (medido em Node, M-series).
- Falso positivo: 0 a mais em 81.758 frases de aula (exemplos da trilha em 16 idiomas, catálogos de i18n e guias):
  as mesmas 61 que a v1 já barrava.
