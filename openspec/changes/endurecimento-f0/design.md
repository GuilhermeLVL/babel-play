## Contexto

Três P3 da F0 da auditoria de segurança (SEC-F0-2, SEC-F0-3, SEC-F0-5). Ver `proposal.md`.

## SEC-F0-2: matriz recursiva

`lerMatriz` lia `app._router.stack` e, para cada camada com `handle.stack` (um router), só as camadas internas com
`route`. A nova `descerNoRouter(camada, prefixo, ordem, cruas)` faz o mesmo e, quando a camada interna não tem `route`
mas tem `handle.stack`, desce nela com `prefixo + caminhosDaCamada(interna)` (o mesmo decodificador do `RegExp` do
Express usado no topo). Middleware comum (sem `stack`) é ignorado, como antes.

A `ordem` gravada em cada rota continua a da camada de TOPO: é ela que se compara com a posição do `authMiddleware`
e dos limitadores montados no app. Limitadores montados DENTRO de um router não entram na matriz (como antes): o
portão cobra o teto montado no `app.ts`, e todas as rotas aninhadas já estão sob o `writeLimiter`/limitador de
leitura do prefixo-pai.

Resultado medido: o portão de escrita e o de leitura passam com as rotas novas (nenhuma escrita aninhada sem
limitador). O gerador de IDOR passou a exigir semeadura para `POST /api/anki/imports/:id/notas`,
`POST /api/anki/imports/:id/fechar`, `PUT` e `DELETE /api/anki/perfis/:hash`; com as semeaduras, B recebe 404
nos imports de A e nada muda. Nos perfis, `:hash` é o hash da estrutura do baralho (igual para qualquer pessoa com
o mesmo arquivo) e a chave é `(user_id, hash)`: B grava/apaga o PRÓPRIO perfil (200/204) e o de A fica intacto,
registrado em `STATUS_FORA_DO_PADRAO` com a razão.

## SEC-F0-3: `banco` atrás do token

`healthHandler` deixa de mandar `banco`. `saudeHandler` (`/api/ops/saude`, Bearer `OPS_SAUDE_TOKEN`) acrescenta
`banco: 'pglite' | 'postgres'` ao corpo. A fumaça do Worker trocou `banco === 'postgres'` por `db === 'up'`: no
Worker não há disco (`urlDoBanco` lança `BancoIndisponivel` sem `DATABASE_URL`) e a fumaça passa a URL do Postgres
dela, então "banco de pé" já é o Postgres. `x-babel-versao` e `versao` ficam (ver riscos aceitos no proposal).

## SEC-F0-5: `security.txt` no build

`securityTxt(url, hoje)` em `scripts/site/gerar.ts`, gravado por `gerarSite` em `.well-known/security.txt`. `Expires`
= dia do build + 364 dias (a RFC pede menos de um ano). `Canonical` usa a URL do site do build, então o staging sai
com a dele. Servir: no Worker, `decidirRotaDoSite` manda `/.well-known/…` ao `ASSETS` sem reescrever; o arquivo é
`text/plain` e a CSP/`_headers` não interferem. No self-host, o `express.static` serve (o `send` só recusa arquivo
cujo nome começa com ponto).
