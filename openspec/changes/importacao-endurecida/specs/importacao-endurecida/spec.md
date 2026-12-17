## ADDED Requirements

### Requirement: A limpeza do campo do Anki custa tempo linear

`limparCampo`, `extrairCloze` e `extrairMidia` SHALL rodar em tempo linear no tamanho do campo, inclusive quando o
campo tem aberturas sem fechamento (`<`, `<img`, `[sound:`, furigana `漢[`, `{{c1::`), e SHALL produzir a mesma saída
de antes nos campos normais. O servidor SHALL recusar (schema) ou cortar (remapear) o campo acima de `TETOS_DA_NOTA`
ANTES de limpar (SEC-F2-1, SEC-F4-2).

#### Scenario: Campo hostil de 50 mil caracteres

- **WHEN** `limparCampo` recebe `'<'`, `'<img'`, `'[sound:'`, `'漢['` ou `'{{c1::'` repetidos 50 mil vezes
- **THEN** responde em menos de 200 ms

#### Scenario: Lote hostil pela rota

- **WHEN** uma conta envia a `POST /api/anki/imports/:id/notas` um lote de 500 notas de `'<'` sem `>` nos tetos do schema
- **THEN** a resposta sai em menos de 2,5 s, sem prender o processo

#### Scenario: Remapear com campo bruto grande

- **WHEN** uma conta pede `POST /api/anki/decks/:id/remapear` num baralho de 40 notas com campo bruto de 50 mil `'<'`
- **THEN** a resposta sai em menos de 3 s

### Requirement: O import de página web tem teto de DOM

`POST /api/import/web` SHALL recusar com 400, antes do `Readability`, a página com mais de 30.000 tags de abertura
(contadas no HTML cru, antes de montar o DOM) ou cujo documento inteiro (todos os elementos do topo) tenha mais de
15.000 elementos, profundidade acima de 64 níveis ou peso (soma das profundidades dos elementos) acima de 150.000
(SEC-F2-2). Também antes do `parseHTML`, uma estimativa linear de profundidade no HTML cru (ignora void, `/>`, tags de
fechamento opcional e o miolo de script/style/textarea/title/comentário) SHALL recusar com 400 a página estimada acima
de 1.024 níveis, para que uma cadeia de ~30 mil `<div>` não pague o parse. O pior caso dentro dos tetos SHALL custar da ordem de um artigo longo de enciclopédia, que SHALL passar.

#### Scenario: Página pequena com aninhamento profundo

- **WHEN** a página buscada tem 1.500 `<div>` aninhados (≈7 KB)
- **THEN** a rota responde 400 em menos de 1 s

#### Scenario: Cadeia de 29.990 `<div>` (dentro do teto de tags)

- **WHEN** a página tem 29.990 `<div>` aninhados
- **THEN** a rota responde 400 em menos de 200 ms, sem montar o DOM

#### Scenario: Artigo longo

- **WHEN** a página é um artigo de enciclopédia longo (~11 mil elementos, ~450 KB)
- **THEN** a rota responde 200, e o pior caso hostil dentro dos tetos fica abaixo de 4× o tempo dele

#### Scenario: Artigo comum

- **WHEN** a página é um artigo com parágrafos comuns
- **THEN** a rota responde 200 com o texto principal, como antes

### Requirement: O leitor de `.apkg` só lê tabelas comuns e tem prazo

O leitor do navegador SHALL recusar, antes da primeira consulta, a coleção em que `notes`, `cards`, `col`, `fields`,
`notetypes` ou `decks` não seja tabela comum (view, tabela virtual, coluna gerada ou oculta). A leitura no worker SHALL
ter prazo; passado, o worker é encerrado e a importação falha com mensagem clara (SEC-F2-6).

#### Scenario: `.apkg` com `notes` como VIEW

- **WHEN** a pessoa escolhe um `.apkg` de poucos KB cuja `notes` é uma VIEW recursiva
- **THEN** a leitura é recusada em menos de 1 s com "este .apkg não é um baralho do Anki válido"

#### Scenario: Leitura que não termina

- **WHEN** a leitura no worker passa do prazo
- **THEN** o worker é encerrado e a importação mostra que a leitura demorou demais
