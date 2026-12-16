#!/usr/bin/env bash
# Roda um PoC da F4 (ou todos) contra o app LOCAL em processo e grava o resumo em
# security/evidence/F4/<ID>/resultado.txt. Uso, da raiz do repositório:
#   security/evidence/F4/rodar.sh SEC-F4-1        # um
#   security/evidence/F4/rodar.sh                 # todos
set -euo pipefail
cd "$(dirname "$0")/../../.."
alvos=("${@:-}")
if [ -z "${alvos[0]}" ]; then alvos=($(cd security/evidence/F4 && ls -d SEC-F4-* HIPOTESES/*)); fi
for id in "${alvos[@]}"; do
  dir="security/evidence/F4/$id"
  echo "== $id"
  { echo "# $id — $(date -u +%Y-%m-%dT%H:%M:%SZ) — commit $(git rev-parse --short HEAD)"
    npx vitest run --config security/evidence/F4/vitest.f4.config.ts "$dir" --silent=false --reporter=verbose 2>&1 \
      | grep -E '^\[F4\]|✓|✗|×|FAIL|Tests |Test Files ' || true
  } | tee "$dir/resultado.txt"
done
