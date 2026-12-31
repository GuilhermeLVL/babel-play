/**
 * AS LUZES DO CAPÍTULO: escreve em cada trecho do pacote se é dia ou noite e se a bolinha é fina ou grande.
 *
 *   node scripts/historia/luzes.mjs alice-1
 *
 * A luz segue a história (a tarde no rio é dia, a queda é noite, o jardim e os sonhos são claros) e a bolinha segue o
 * enquadramento: fina onde há muito detalhe, grande no close e no susto. Os desenhos soltos herdam a luz da cena de antes.
 */
import fs from 'node:fs'
import path from 'node:path'

const nome = process.argv[2] ?? 'alice-1'
const aqui = import.meta.dirname
const { luzes } = JSON.parse(fs.readFileSync(path.join(aqui, `${nome}.json`), 'utf8'))
const arquivo = path.join(aqui, '../../public/historias', nome, 'pacote.json')
const p = JSON.parse(fs.readFileSync(arquivo, 'utf8'))
const marcar = (trechos, trocas) => {
  let luz = 'dia'
  trechos.forEach((t, i) => {
    const [l, b] = (trocas[i] ?? '').split(' ')
    const cena = luzes.cenas[t.cena]
    luz = l || (cena ? cena[0] : luz)
    t.luz = luz
    t.bola = b || (cena ? cena[1] : t.desenhos.length === 1 ? 'grande' : 'fina')
  })
}
/**
 * A luz e a bolinha não piscam: um trecho rápido demais fica com as de antes. Só não se mexe no que tem de ser noite (`escuras`: o
 * salão e o poço, que de dia ficariam errados).
 */
const LUZ_AO_MENOS = 8
const BOLA_AO_MENOS = 5
function acalmar(e, campo, minimo) {
  const tempos = (e.vozes?.emma ?? Object.values(e.vozes ?? {})[0])?.tempos
  if (!tempos) return
  const ts = e.trechos
  for (let volta = 0; volta < 20; volta++) {
    const faixas = []
    ts.forEach((t, i) => {
      const f = faixas.at(-1)
      if (f && f.v === t[campo]) f.ate = i
      else faixas.push({ v: t[campo], de: i, ate: i })
    })
    const dura = (f) => ts.slice(f.de, f.ate + 1).reduce((s, _, i) => s + tempos[f.de + i].dura + 0.9, 0)
    const presa = (f) =>
      campo === 'luz' &&
      f.v === 'noite' &&
      ts.slice(f.de, f.ate + 1).some((t) => (luzes.escuras ?? []).includes(t.cena))
    const curtas = faixas.filter((f) => faixas.length > 1 && dura(f) < minimo && !presa(f))
    if (!curtas.length) return
    const f = curtas.sort((a, b) => dura(a) - dura(b))[0]
    const vizinha = faixas[faixas.indexOf(f) - 1] ?? faixas[1]
    for (let i = f.de; i <= f.ate; i++) ts[i][campo] = vizinha.v
  }
}
p.bolinhas = true
p.episodios.forEach((e, i) => marcar(e.trechos, luzes.episodios[i] ?? {}))
marcar(p.resumo.trechos, {})
for (const e of [...p.episodios, p.resumo]) {
  acalmar(e, 'luz', LUZ_AO_MENOS)
  acalmar(e, 'bola', BOLA_AO_MENOS)
}
fs.writeFileSync(arquivo, JSON.stringify(p))
const conta = p.episodios
  .flatMap((e) => e.trechos)
  .reduce((c, t) => ((c[`${t.luz} ${t.bola}`] = (c[`${t.luz} ${t.bola}`] ?? 0) + 1), c), {})
console.log(nome, conta)
