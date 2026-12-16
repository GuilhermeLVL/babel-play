# security/ — auditoria de prontidão (red team e hardening)

Scripts, evidências e relatórios da auditoria por fases (F0 a F7), com gate humano entre elas. Cada achado é
reproduzível com um comando. Fase atual: **F0** (reconhecimento) — ver `F0-findings.md` e `attack-surface.md`.

## Regras de engajamento (Frasy)

- **Alvo autorizado:** só o STAGING, `https://frasy-staging.guigui-cruzeiro.workers.dev` (Worker `frasy-staging`,
  `wrangler.jsonc` `env.staging`, banco `frasy_staging`) e o Worker de anúncios do staging. Teste ativo só a partir da
  F1, e só depois do gate.
- **Fora do escopo:** produção (`frasy.com.br` e subdomínios `modelos.`, `livros.`, `audio.`, `ads.`, `avatares.`); no
  máximo um GET de cabeçalhos da home, igual a um navegador. Contas e dados reais de pessoas.
- **Atenção (SEC-F0-1):** o staging usa o Auth do Supabase da PRODUÇÃO. Enquanto isso valer, nada de força bruta,
  enumeração ou reset de senha contra o staging: é ataque ao Auth de produção. Use Auth local (PGlite + tokens do
  harness de testes) ou espere o staging isolado.
- **Terceiros só em sandbox:** Asaas sandbox (`ASAAS_SANDBOX`), provedores de IA mockados (`scripts/perf/suite/provedor-falso.mjs`)
  em qualquer teste de volume; modelo real só em volume pequeno, com teto de gasto. Nada de fuzzing contra Supabase,
  Asaas, OpenRouter, Groq, Cloudflare ou provedor de e-mail. Gemini é proibido no projeto (não usar nem em teste).
- **Antes de carga ou scanner agressivo:** conferir os termos da Cloudflare (Workers/Hyperdrive) e do Supabase.
- **Segredos:** nunca copiar valor de segredo para cá. Achado de segredo = arquivo:linha/commit, tipo e valor MASCARADO.
  Relatórios brutos de ferramenta (com autor/e-mail) ficam em `$TMPDIR/frasy-f0`, e só a versão saneada entra aqui.
- **Não corrigir durante a exploração.** Correção só depois do gate, via OpenSpec, com teste de regressão.

## Estrutura

- `attack-surface.md` — inventário de toda rota HTTP (GERADO; a parte manual vem de `attack-surface.manual.md`).
- `F0-findings.md` — achados, triagem das ferramentas, cobertura, lacunas e hipóteses para F1–F4.
- `scripts/` — `inventario-de-rotas.mjs` (estático), `matriz-em-execucao.ts` (lê o Express montado), `f0-varreduras.sh`.
- `evidence/F0/<ferramenta>/` — saída das varreduras e respostas do staging.
- `F2-findings.md` e `evidence/F2/` — injeção e uploads (app local); PoCs fora do `npm test`:
  `npx vitest run -c security/evidence/F2/vitest.config.ts`.

## Reproduzir

Pré-requisitos: Node 22+, `npm ci`, Docker (OrbStack). Tudo a partir da raiz do repositório.

| o quê                                                                                         | comando                                                                                              |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Inventário de rotas (+ conferência com a matriz em execução)                                  | `security/scripts/f0-varreduras.sh inventario`                                                       |
| Só o inventário estático                                                                      | `node security/scripts/inventario-de-rotas.mjs > security/attack-surface.md` (`--json` para máquina) |
| Segredos no histórico (gitleaks, todas as refs, com e sem a allowlist)                        | `security/scripts/f0-varreduras.sh gitleaks`                                                         |
| CVEs no lockfile (osv-scanner)                                                                | `security/scripts/f0-varreduras.sh osv`                                                              |
| `npm audit` de produção                                                                       | `security/scripts/f0-varreduras.sh npm-audit`                                                        |
| SAST (Semgrep `p/owasp-top-ten`, `p/secrets`, `p/typescript`, `p/nodejsscan`, `p/javascript`) | `security/scripts/f0-varreduras.sh semgrep`                                                          |
| Cabeçalhos, CORS com origem estranha e caminhos de debug no staging (GETs passivos)           | `security/scripts/f0-varreduras.sh staging`                                                          |
| Bundle do staging (source maps, segredos, JWT)                                                | `security/scripts/f0-varreduras.sh bundle`                                                           |
| Variáveis públicas do build (só nomes)                                                        | `gh variable list --env staging`                                                                     |
| Tudo                                                                                          | `security/scripts/f0-varreduras.sh tudo`                                                             |

`STAGING_URL` troca o alvo do staging. O que a CI já roda e não se repete aqui: trufflehog `--results=verified`,
CodeQL e Semgrep (`.github/workflows/seguranca.yml`), Trivy e `audit:gate` (`ci.yml`), ZAP baseline manual (`zap.yml`).
