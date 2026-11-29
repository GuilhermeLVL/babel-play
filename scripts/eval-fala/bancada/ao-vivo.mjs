/**
 * BANCADA DO "AO VIVO" — modo ENSAIO GRÁTIS (openspec `interprete-ao-vivo`, 1.2).
 *
 * Alimenta o MESMO roteiro de conversa à cascata (modelada) e ao provedor de ENSAIO (`src/core/aoVivo/provedorDeEnsaio.ts`) e
 * mede: atraso até o fim da fala traduzida (End Offset), custo por hora e as quedas para a cascata (latência, teto, rede,
 * cobertura). NÃO FAZ REDE, NÃO LÊ CHAVE E NÃO GASTA NADA: o relógio é virtual e os números são DO ROTEIRO — servem para provar
 * que a bancada, o orquestrador e o relatório funcionam, NUNCA para o portão do spike.
 *
 * O MODO REAL (Gemini Live Translate, Hibiki-Zero, Seamless; COMET sobre a transcrição; LAAL por palavra; erros de voz e de
 * gênero ouvidos numa amostra) depende do dono: chave e termos do provedor e o limite de custo por hora (tasks 1.1, 1.3 e 1.4).
 * `--real` recusa e diz isso. Antes de gastar, rode o ensaio, combine a régua e peça aprovação.
 *
 * Uso: node node_modules/tsx/dist/cli.mjs scripts/eval-fala/bancada/ao-vivo.mjs [--escrever docs/auditoria/eval/ao-vivo.md]
 */
import { writeFileSync } from 'node:fs'

import {
  abrirInterpreteAoVivo,
  criarMedidorAoVivo,
  LIMITE_DE_ATRASO_MS,
} from '../../../src/core/aoVivo/interpreteAoVivo.ts'
import { criarProvedorDeEnsaio } from '../../../src/core/aoVivo/provedorDeEnsaio.ts'
import { CUSTO_POR_HORA_DE_REFERENCIA_USD, PARES_DO_PORTAO } from '../../../src/core/aoVivo/provedorAoVivo.ts'
import { opt } from './comum.mjs'

if (process.argv.includes('--real')) {
  console.error(
    'Modo real NÃO implementado: depende do dono (chave e termos do provedor, limite de custo por hora; tasks 1.1, 1.3 e 1.4 de interprete-ao-vivo). Rode sem --real para o ensaio grátis.',
  )
  process.exit(2)
}

const TAXA = 16000
const PASSO_MS = 100

/** A conversa do ensaio: falas curtas pt↔en, com o atraso que o provedor simulado leva a terminar. */
const ROTEIRO = {
  'meu-para-outro': [
    { entrada: 'Bom dia, tudo bem?', saida: 'Good morning, how are you?', duracaoMs: 1800, atrasoMs: 1400 },
    {
      entrada: 'Eu queria reservar uma mesa para duas pessoas.',
      saida: 'I would like to book a table for two.',
      duracaoMs: 3200,
      atrasoMs: 1900,
    },
    { entrada: 'Pode ser às oito da noite.', saida: 'Eight in the evening works.', duracaoMs: 2000, atrasoMs: 1500 },
  ],
  'outro-para-meu': [
    {
      entrada: 'Of course, what time would you like?',
      saida: 'Claro, que horas você gostaria?',
      duracaoMs: 2600,
      atrasoMs: 1600,
    },
    {
      entrada: 'Perfect, a table for two at eight.',
      saida: 'Perfeito, uma mesa para duas às oito.',
      duracaoMs: 2400,
      atrasoMs: 1700,
    },
  ],
}

/** O atraso da CASCATA modelado: espera do silêncio (VAD) + reconhecer + traduzir + sintetizar o começo. Números do ensaio. */
const CASCATA_MODELADA_MS = { vad: 800, stt: 900, mt: 350, tts: 600 }
const atrasoDaCascata =
  CASCATA_MODELADA_MS.vad + CASCATA_MODELADA_MS.stt + CASCATA_MODELADA_MS.mt + CASCATA_MODELADA_MS.tts

/** Roda uma conversa do roteiro e devolve o que foi observado. */
function rodar({ roteiro, cobertura, falharDepoisDe, tetoMin = 60, limiteDeAtrasoMs }) {
  const quedas = []
  const atrasos = []
  const medidor = criarMedidorAoVivo({ tetoMin })
  const provedor = criarProvedorDeEnsaio({ roteiro, cobertura, falharDepoisDe })
  const ao = abrirInterpreteAoVivo({
    provedor,
    idiomas: { meu: 'pt', outro: 'en' },
    modelo: 'ensaio-v0',
    medidor,
    aoCair: (m) => quedas.push(m),
    aoTexto: () => {},
    ...(limiteDeAtrasoMs ? { limiteDeAtrasoMs } : {}),
  })
  for (const [sentido, falas] of Object.entries(roteiro)) {
    const total = falas.reduce((s, f) => s + f.duracaoMs, 0)
    const bloco = new Float32Array(Math.round((PASSO_MS / 1000) * TAXA))
    for (let ms = 0; ms < total + PASSO_MS; ms += PASSO_MS) ao.enviarAudio(sentido, bloco, TAXA)
    atrasos.push(...falas.map((f) => f.atrasoMs))
  }
  ao.fechar()
  return { nivel: ao.nivel(), quedas, atrasos, minutos: medidor.minutos(), custoUsd: medidor.custoUsd() }
}

const media = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length
const p95 = (xs) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(0.95 * xs.length))]
const arred = (n, d = 0) => Number(n.toFixed(d))

const normal = rodar({ roteiro: ROTEIRO })
const lento = rodar({
  roteiro: {
    ...ROTEIRO,
    'meu-para-outro': ROTEIRO['meu-para-outro'].map((f) => ({ ...f, atrasoMs: LIMITE_DE_ATRASO_MS + 500 })),
  },
})
const semCobertura = rodar({ roteiro: ROTEIRO, cobertura: (o, d) => !(o === 'en' && d === 'pt') })
const caiRede = rodar({ roteiro: ROTEIRO, falharDepoisDe: { falas: 1, motivo: 'rede' } })
const semTeto = rodar({ roteiro: ROTEIRO, tetoMin: 0.05 })

const horasDoEnsaio = normal.minutos / 60
const linhas = [
  '# Bancada do "Ao vivo" — ENSAIO (grátis)',
  '',
  '> **ENSAIO: os números abaixo são do roteiro simulado e NÃO valem para o portão do spike.** Nenhuma rede, chave ou chamada paga. O',
  '> modo real (Gemini Live Translate, Hibiki-Zero, Seamless; COMET; LAAL; erros de voz e gênero) depende do dono: chave, termos e limite',
  '> de custo por hora (decisão de 02/10/2026). Ligar o nível "Ao vivo" depende de custo.',
  '',
  '## O que o ensaio prova (o desenho funciona)',
  '',
  '| Cenário | Nível no fim | Queda | Observação |',
  '| --- | --- | --- | --- |',
  `| Conversa normal | ${normal.nivel} | ${normal.quedas.join(', ') || 'nenhuma'} | atraso médio ${arred(media(normal.atrasos))} ms, p95 ${p95(normal.atrasos)} ms |`,
  `| 3 falas lentas seguidas (> ${LIMITE_DE_ATRASO_MS} ms) | ${lento.nivel} | ${lento.quedas.join(', ') || 'nenhuma'} | cai para a cascata sem fechar a conversa |`,
  `| Provedor sem cobertura de um sentido | ${semCobertura.nivel} | ${semCobertura.quedas.join(', ') || 'nenhuma'} | nem abre |`,
  `| Erro de rede depois da 1ª fala | ${caiRede.nivel} | ${caiRede.quedas.join(', ') || 'nenhuma'} | aviso único |`,
  `| Teto de minutos atingido | ${semTeto.nivel} | ${semTeto.quedas.join(', ') || 'nenhuma'} | cai para "Precisão", não bloqueia |`,
  '',
  '## Atraso até o fim da fala traduzida (End Offset), em ms — do ROTEIRO',
  '',
  '| Sistema | Média | p95 |',
  '| --- | --- | --- |',
  `| Cascata modelada (VAD ${CASCATA_MODELADA_MS.vad} + STT ${CASCATA_MODELADA_MS.stt} + MT ${CASCATA_MODELADA_MS.mt} + voz ${CASCATA_MODELADA_MS.tts}) | ${atrasoDaCascata} | ${atrasoDaCascata} |`,
  `| Provedor de ensaio | ${arred(media(normal.atrasos))} | ${p95(normal.atrasos)} |`,
  '',
  '## Custo',
  '',
  `Referência: US$ ${CUSTO_POR_HORA_DE_REFERENCIA_USD.toFixed(2)} por hora. O ensaio mediu ${arred(normal.minutos, 2)} min (${arred(horasDoEnsaio, 4)} h) = US$ ${normal.custoUsd.toFixed(4)} — custo simulado, nada foi cobrado.`,
  '',
  '## Pares do portão (d)',
  '',
  `O portão exige cobertura dos ${PARES_DO_PORTAO.length} sentidos: ${PARES_DO_PORTAO.map(([a, b]) => `${a}→${b}`).join(', ')}.`,
  '',
  '## O que falta (só com o dono)',
  '',
  '- 1.1 chave, termos e limite de custo por hora do provedor;',
  '- 1.3 COMET sobre a transcrição e contagem de erros de voz e gênero numa amostra ouvida (pt↔en, pt↔es, pt↔zh, en↔zh);',
  '- 1.4 Hibiki-Zero e Seamless nos pares que cobrem;',
  '- 1.5 relatório com IC 95% pareado e a decisão do portão (este arquivo é só o ensaio).',
  '',
]

const destino = opt('escrever', '')
const texto = linhas.join('\n')
if (destino) writeFileSync(destino, texto)
else console.log(texto)
