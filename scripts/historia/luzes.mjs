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
p.bolinhas = true
p.episodios.forEach((e, i) => marcar(e.trechos, luzes.episodios[i] ?? {}))
marcar(p.resumo.trechos, {})
fs.writeFileSync(arquivo, JSON.stringify(p))
const conta = p.episodios
  .flatMap((e) => e.trechos)
  .reduce((c, t) => ((c[`${t.luz} ${t.bola}`] = (c[`${t.luz} ${t.bola}`] ?? 0) + 1), c), {})
console.log(nome, conta)
