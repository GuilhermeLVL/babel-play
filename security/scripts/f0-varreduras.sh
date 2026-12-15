#!/usr/bin/env bash
# VARREDURAS DA F0 (reconhecimento) — uma função por ferramenta, saída em security/evidence/F0/<ferramenta>/.
# Só leitura do repositório e GETs passivos no STAGING. Nada aqui ataca, nada toca produção.
#
#   security/scripts/f0-varreduras.sh gitleaks|osv|semgrep|npm-audit|staging|bundle|inventario|tudo
#
# Ferramentas que não estão instaladas rodam por Docker (OrbStack). Os relatórios guardados no repositório
# são SANEADOS (sem autor/e-mail, segredo redigido pelo próprio gitleaks com --redact=100).
set -euo pipefail

RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
EV="$RAIZ/security/evidence/F0"
TMP="${TMPDIR:-/tmp}/frasy-f0"
STAGING="${STAGING_URL:-https://frasy-staging.guigui-cruzeiro.workers.dev}"
UA='frasy-auditoria-f0'
mkdir -p "$TMP" "$EV"/{gitleaks,osv-scanner,semgrep,npm-audit,staging,bundle,matriz}

# Histórico INTEIRO (todas as refs). O worktree não monta direito no container (o .git dele aponta para
# fora), então a varredura é sobre um clone espelho temporário.
gitleaks_() {
  local espelho="$TMP/espelho.git"
  [ -d "$espelho" ] || git clone -q --mirror "$(git -C "$RAIZ" rev-parse --path-format=absolute --git-common-dir)" "$espelho"
  git -C "$espelho" fetch -q --all || true
  # 1) regras padrão, sem a allowlist do repo (mostra tudo o que parece segredo);
  docker run --rm -v "$espelho:/repo:ro" -v "$TMP:/out" zricethezav/gitleaks:latest git /repo \
    --redact=100 --report-format json --report-path /out/gitleaks.json --log-opts=--all || true
  # 2) com a allowlist versionada (.gitleaks.toml + .gitleaksignore) — o que a CI vê.
  docker run --rm -v "$espelho:/repo:ro" -v "$RAIZ:/cfg:ro" -v "$TMP:/out" zricethezav/gitleaks:latest git /repo \
    --config /cfg/.gitleaks.toml --gitleaks-ignore-path /cfg/.gitleaksignore \
    --redact=100 --report-format json --report-path /out/gitleaks-com-config.json --log-opts=--all || true
  echo "saída bruta em $TMP/gitleaks*.json (com autor/e-mail; NÃO versionar). Saneie antes de copiar."
}

osv_() {
  docker run --rm -v "$RAIZ:/src:ro" ghcr.io/google/osv-scanner:latest \
    scan source --lockfile /src/package-lock.json --format json > "$EV/osv-scanner/osv-scanner.json" || true
}

# Sobre `git archive HEAD` (só arquivos versionados, sem node_modules nem .git).
semgrep_() {
  local src="$TMP/src"
  mkdir -p "$src" && git -C "$RAIZ" archive HEAD | tar -x -C "$src"
  docker run --rm -v "$src:/src:ro" -v "$TMP:/out" -w /src semgrep/semgrep:latest semgrep scan \
    --config p/owasp-top-ten --config p/secrets --config p/typescript --config p/nodejsscan --config p/javascript \
    --metrics=off --exclude node_modules --exclude dist --exclude public --exclude src/lib/leitor/foliate \
    --exclude docs/prototipos --json --output /out/semgrep.json || true
  echo "saída bruta em $TMP/semgrep.json"
}

npm_audit_() {
  (cd "$RAIZ" && npm audit --omit=dev --json > "$EV/npm-audit/npm-audit-omit-dev.json") || true
}

# GETs passivos: cabeçalhos, CORS com origem estranha (sem credencial), caminhos de debug/admin/docs.
staging_() {
  local E="$EV/staging"
  for p in / /app /api/health /api/ready /api/abertura /api/flags; do
    local f; f=$(echo "$p" | tr '/' '_')
    curl -sS -A "$UA" -D "$E/headers$f.txt" -o "$E/body$f.txt" -w "%{http_code} $p\n" "$STAGING$p"
  done
  {
    for p in /api/health /api/flags /api/me /api/vocab; do
      echo "### GET $p Origin: https://evil.example"
      curl -sS -A "$UA" -o /dev/null -D - -H 'Origin: https://evil.example' "$STAGING$p" | grep -iE '^HTTP|access-control|vary' || true
      echo "### OPTIONS $p (preflight)"
      curl -sS -A "$UA" -o /dev/null -D - -X OPTIONS -H 'Origin: https://evil.example' \
        -H 'Access-Control-Request-Method: POST' -H 'Access-Control-Request-Headers: authorization,content-type' \
        "$STAGING$p" | grep -iE '^HTTP|access-control|vary' || true
    done
  } > "$E/cors-evil-origin.txt"
  local js; js=$(grep -oE 'src="/assets/index-[^"]+\.js"' "$E/body_app.txt" | head -1 | sed 's/src="//;s/"//')
  {
    for p in "$js" "$js.map" /sw.js /sw.js.map /.env /.git/config /package.json /wrangler.jsonc /docs /openapi.json \
      /swagger.json /api/docs /api/openapi.json /graphql /api/graphql /admin /app/admin /metrics /api/metrics \
      /api/admin/flags /api/admin/usuarios /robots.txt /sitemap.xml /.well-known/security.txt /api /API/health \
      /api/health/ /api/audio/loopback/support; do
      printf '%-38s ' "$p"
      curl -sS -A "$UA" -o "$TMP/probe.bin" -w '%{http_code} %{content_type} %{size_download}B' "$STAGING$p"
      printf ' | %s\n' "$(head -c 80 "$TMP/probe.bin" | tr -d '\n\r' | tr -c '[:print:]' '.')"
    done
  } > "$E/caminhos-expostos.txt"
}

# Baixa os chunks do app do staging e procura segredo de servidor, source map e JWT que não seja `anon`.
bundle_() {
  local B="$TMP/bundle" E="$EV/staging"
  mkdir -p "$B"
  local js; js=$(grep -oE 'src="/assets/index-[^"]+\.js"' "$E/body_app.txt" | head -1 | sed 's/src="\///;s/"//')
  curl -sS -A "$UA" "$STAGING/$js" -o "$B/index.js"
  grep -oE '"assets/[^"]+\.(js|css|wasm|json)"' "$B/index.js" | tr -d '"' | sort -u > "$B/lista.txt"
  xargs -P 4 -I{} sh -c 'curl -sS -A '"$UA"' -o "'"$B"'/$(echo {} | tr / _)" "'"$STAGING"'/{}"' < "$B/lista.txt"
  echo "sourceMappingURL: $(grep -l sourceMappingURL "$B"/* | wc -l)"
  echo "segredos de servidor: $(grep -lE 'sk-or-v1-|gsk_[A-Za-z0-9]{8}|sb_secret_|\$aact_|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*KEY|service_role|ghp_[A-Za-z0-9]{6}|whsec_' "$B"/* | wc -l)"
  grep -ohE 'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}' "$B"/* | sort -u | while read -r t; do
    echo "$t" | cut -d. -f2 | node -e 'const p=JSON.parse(Buffer.from(require("fs").readFileSync(0,"utf8").trim(),"base64url"));console.log("jwt role="+p.role)'
  done
}

inventario_() {
  (cd "$RAIZ" && AUTH_REQUIRED=1 NODE_ENV=production npx tsx security/scripts/matriz-em-execucao.ts > "$EV/matriz/matriz-em-execucao.md")
  (cd "$RAIZ" && node security/scripts/inventario-de-rotas.mjs > security/attack-surface.md)
}

case "${1:-}" in
  gitleaks) gitleaks_ ;;
  osv) osv_ ;;
  semgrep) semgrep_ ;;
  npm-audit) npm_audit_ ;;
  staging) staging_ ;;
  bundle) bundle_ ;;
  inventario) inventario_ ;;
  tudo) gitleaks_; osv_; semgrep_; npm_audit_; staging_; bundle_; inventario_ ;;
  *) echo "uso: $0 gitleaks|osv|semgrep|npm-audit|staging|bundle|inventario|tudo" >&2; exit 2 ;;
esac
