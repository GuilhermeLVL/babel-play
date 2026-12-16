/**
 * SEC-F2-5 — A guarda anti-SSRF aceita como "público" faixas IPv6/IPv4 que não são Internet pública.
 *
 * `isPrivateIp` (server/ai/ssrf.ts:86-101) bloqueia `fe80` só pelo PREFIXO de texto (link-local é `fe80::/10`, até
 * `febf`), não conhece site-local `fec0::/10`, multicast `ff00::/8`, 6to4 `2002::/16` (que embute um IPv4: `2002:7f00:1::`
 * = 127.0.0.1), Teredo `2001::/32`, IPv4-traduzido `::ffff:0:a.b.c.d`, descarte `100::/64` nem as redes de
 * documentação IPv4 (`192.0.2/24`, `198.51.100/24`, `203.0.113/24`).
 *
 * MEDIDO NO MAC DO AUDITOR: nenhum desses endereços alcançou um servidor local (EHOSTUNREACH/timeout) — por isso P3.
 * A conexão de verdade depende das rotas do host (6to4/Teredo/ULA configurados numa VM do self-host): HIPÓTESE.
 * Este PoC só chama a guarda; não abre conexão nenhuma.
 *
 * Rodar (da raiz):  npx vitest run -c security/evidence/F2/vitest.config.ts SEC-F2-5
 */
import { describe, expect, it } from 'vitest'

import { assertPublicUrl } from '../../../../server/ai/ssrf'

const ACEITOS_INDEVIDAMENTE: Array<[string, string]> = [
  ['http://[fe90::1]/', 'link-local fe80::/10 fora do prefixo "fe80"'],
  ['http://[febf::1]/', 'link-local fe80::/10 fora do prefixo "fe80"'],
  ['http://[fec0::1]/', 'site-local fec0::/10 (obsoleto, ainda roteado em redes antigas)'],
  ['http://[ff02::1]/', 'multicast ff00::/8'],
  ['http://[2002:7f00:1::]/', '6to4 embutindo 127.0.0.1'],
  ['http://[2002:a9fe:a9fe::]/', '6to4 embutindo 169.254.169.254'],
  ['http://[2001:0:4136:e378:8000:63bf:80ff:fffe]/', 'Teredo 2001::/32'],
  ['http://[::ffff:0:127.0.0.1]/', 'IPv4-traduzido ::ffff:0:0:0/96 (127.0.0.1)'],
  ['http://[100::1]/', 'descarte 100::/64'],
  ['http://192.0.2.1/', 'TEST-NET-1'],
  ['http://198.51.100.1/', 'TEST-NET-2'],
  ['http://203.0.113.1/', 'TEST-NET-3'],
]

describe('SEC-F2-5 — faixas reservadas que a guarda deixa passar', () => {
  it.each(ACEITOS_INDEVIDAMENTE)('assertPublicUrl(%s) ACEITA (%s)', async (url, motivo) => {
    let aceitou = true
    try {
      await assertPublicUrl(url)
    } catch {
      aceitou = false
    }
    console.log(`[SEC-F2-5] ${aceitou ? 'ACEITA  ' : 'bloqueia'} ${url} — ${motivo}`)
    expect(aceitou).toBe(true)
  })
})
