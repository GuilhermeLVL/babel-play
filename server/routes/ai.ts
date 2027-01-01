/**
 * Rotas do AI Gateway (montadas em `/api/ai`). Proxy de LLM (segredo), teste de
 * provider e CRUD de credenciais (segredo write-only). Perfis entram na próxima
 * etapa da Fase 1.
 */
import { raw, Router } from 'express'

import { alternativasProxy } from '../ai/alternativas'
import { exigirFlagDoAssistente, rotaDoAssistente, tetoDoAssistente } from '../ai/assistente'
import { diarioProxy } from '../ai/diario'
import { escritaProxy } from '../ai/escrita'
import { explicarProxy } from '../ai/explicar'
import { registrarFeedback, tetoDoFeedback } from '../ai/feedback'
import { mtTranslateProxy } from '../ai/mtProxy'
import { parceiroProxy } from '../ai/parceiro'
import { polirProxy } from '../ai/polimento'
import { llmChatProxy, providerTest } from '../ai/proxy'
// F14-02: a leitura de env sai do handler. B1 (Fase B): a pergunta é do registro de provedores, a
// MESMA que a porta da transcrição faz — as duas discordavam (B0).
import { sttDeNuvemConfigurado } from '../ai/registroDeProvedores'
import { resumirProxy } from '../ai/resumir'
import { listarVozes } from '../ai/rotaDeVozes'
import { apagarDoGlossario, gravarNoGlossario, listarGlossario } from '../ai/rotasDoGlossario'
import { portaDoStt, sttTranscribeProxy } from '../ai/sttProxy'
import { ttsProxy } from '../ai/ttsProxy'
import { credentialsRepo } from '../db/repositories/credentials'
import { nuvemPorCreditos } from '../lib/creditosDeUso'
import { getPlanForUser, hasEntitlement, resolverPlano } from '../lib/entitlements'
import { erroDeRota } from '../lib/erroDeRota'
import { flagLigada } from '../lib/flags'
import { avaliarAlivio, pedeAlivio } from '../lib/nuvemDeAlivio'
import { portaoDaNuvem } from '../lib/orcamentoDeIa'
import { createCredentialSchema, idParamSchema, parseOr400 } from '../validation'

export const aiRouter = Router({ caseSensitive: true })

aiRouter.post('/llm/chat/completions', llmChatProxy)
aiRouter.post('/providers/test', providerTest)
/* STT de nuvem (áudio do sistema → Whisper). Corpo = bytes Ogg Opus ou WAV crus (raw), não JSON.
   A PORTA vem ANTES do `raw()` (ADR 0007; fase 2 §2.3): plano (402), portão (503), configuração
   (501) e admissão (429 `nuvem_ocupada`) respondem sem ler um byte do corpo de até 25 MB. */
aiRouter.post(
  '/stt',
  portaDoStt,
  raw({ type: ['audio/wav', 'audio/ogg', 'application/octet-stream'], limit: '25mb' }),
  sttTranscribeProxy,
)
// Tradução via LLM (Groq) — 501 sem chave; sustenta a cadeia de MT e o modo multi-idioma.
aiRouter.post('/mt', mtTranslateProxy)
/* "Outras formas" ao tocar numa frase (D4 da Fase D): até 3 opções e uma nota, só com a Tradução
   Nuance (402 `exige_nuance` pelo entitlement), com a cota, a admissão e o custo das outras funções. */
aiRouter.post('/mt/alternativas', alternativasProxy)
/* "Polir a tradução da sessão" (D5 da Fase D): um bloco de até 40 falas por pedido, lidas do banco,
   no nível `polimento`; a polida vai AO LADO da original, e o bloco já polido não é cobrado de novo. */
aiRouter.post('/mt/polir', polirProxy)
/* A EXPLICAÇÃO DA FRASE (IA de estudo, planos v4, etapa 2): o porquê, a gramática, o registro e as gírias de uma
   frase tocada. Atrás da flag `ia_de_estudo` (404 `recurso_indisponivel`); o plano tem `explicacoesMes`, o Grátis a
   amostra do dia (402 `amostra_acabou`), com a admissão, o orçamento e a retenção zero das outras funções. */
aiRouter.post('/explicar', explicarProxy)
/* O RESUMO DA SESSÃO (IA de estudo, etapa 2, Task 3): 3 pontos e até 10 cartões com a frase da cena, lidos das falas
   da sessão DO DONO (alheia = 404 `sessao_inexistente`). Mesma flag, franquia (`resumosMes`; Grátis 1 por semana),
   menor, retenção zero, admissão e orçamento da explicação. */
aiRouter.post('/resumir', resumirProxy)
/* O ASSISTENTE AO VIVO (`docs/specs/2026-10-25-assistente-ao-vivo.md`): expressões e gírias da linha, termo ou sigla em
   uma linha, "Como respondo?" e a correção gentil da própria fala. Atrás da flag `assistente_ao_vivo` (404
   `recurso_indisponivel`), só nos pagos (`assistenteDia`; Grátis 402 `sem_plano`, teto do dia 429
   `teto_do_assistente`), com o balde próprio de 30/min, a admissão, o orçamento, o menor e a retenção zero. */
aiRouter.post('/assistente/expressoes', exigirFlagDoAssistente, tetoDoAssistente, rotaDoAssistente('expressoes'))
aiRouter.post('/assistente/termos', exigirFlagDoAssistente, tetoDoAssistente, rotaDoAssistente('termos'))
aiRouter.post('/assistente/como-respondo', exigirFlagDoAssistente, tetoDoAssistente, rotaDoAssistente('comoRespondo'))
aiRouter.post('/assistente/correcao', exigirFlagDoAssistente, tetoDoAssistente, rotaDoAssistente('correcao'))
aiRouter.post('/assistente/como-digo', exigirFlagDoAssistente, tetoDoAssistente, rotaDoAssistente('comoDigo'))
/* O PARCEIRO DE LEITURA (L4 de Livros & Leitura): explicar o trecho, analogia, pergunta com citação do capítulo,
   curiosidade da ficha, ideia para discutir e o que observar. Atrás da flag `parceiro_de_leitura` (404
   `recurso_indisponivel`), só nos pagos e no teste (`parceiroDia`; Grátis 402 `sem_plano`, teto do dia 429
   `teto_do_parceiro`), com cache compartilhado nos livros PD, o menor, a retenção zero, a admissão e o orçamento. */
aiRouter.post('/leitura/parceiro', parceiroProxy)
/* A ESCRITA DA LEITURA ATIVA (openspec `leitura-ativa-textos-simples`): 1 elogio e até 3 pontos sobre o texto que a
   pessoa escreveu depois de ler. Atrás da flag `leitura_ativa` (404), dados pessoais recusados (422 `dado_pessoal`),
   só nos pagos (`escritasMes`; Grátis/convidado/teste 403, esgotada 429 `cota_esgotada`), com o menor, a retenção
   zero, a admissão e o orçamento. Nada do texto é guardado. */
aiRouter.post('/escrita', escritaProxy)
/* O DIÁRIO COM CORREÇÃO (openspec `diario-com-correcao-que-vira-cartao`): 1 elogio e até 3 pontos sobre o que a pessoa
   escreveu sobre o dia, no idioma que aprende (en|es). Atrás da flag `diario` (404), SÓ ADULTO DECLARADO na v1 (menor 403),
   dados pessoais e sinais de risco recusados (422), só nos pagos (a MESMA `escritasMes`; esgotada 429 `cota_esgotada`), com a
   retenção zero, a admissão e o orçamento. Nada do texto é guardado. */
aiRouter.post('/diario', diarioProxy)
/* O FEEDBACK DE IA (Fase B da IA paga): 👍/👎 com função, modelo, nível e motivo de LISTA FECHADA — nada de texto
   livre nem conteúdo da frase. Vira métrica e nota no Langfuse; nenhuma tabela. Adulto, menor e convidado. */
aiRouter.post('/feedback', tetoDoFeedback, registrarFeedback)
/* A VOZ NATURAL do modo intérprete (E4 da Fase E): a tradução lida em voz alta pela nuvem, só com o
   `vozNatural` (402 pelo entitlement) e a flag `voz_natural` (503), com a admissão `tts`, a cota de
   caracteres no mês e no dia e o custo das outras funções. Sem clonagem de voz. O cliente cai na voz
   do aparelho a qualquer recusa (`src/lib/voz/vozDaNuvem.ts`). */
aiRouter.post('/tts', ttsProxy)
/* O CATÁLOGO DE VOZES do idioma, com o gênero conferido de cada voz pronta (openspec `interprete-vozes-por-falante`).
   Atrás da flag `interprete_voz_por_falante` (404 `recurso_indisponivel`); sem a voz da nuvem no plano, 200 e lista vazia. */
aiRouter.get('/vozes', listarVozes)
/* O GLOSSÁRIO PESSOAL da Tradução Nuance (D3 da Fase D): ler e apagar em qualquer plano (é dado da
   pessoa), gravar só com `traducaoNuance` (`server/ai/rotasDoGlossario.ts`). */
aiRouter.get('/glossario', listarGlossario)
aiRouter.post('/glossario', gravarNoGlossario)
aiRouter.delete('/glossario/:id', apagarDoGlossario)
/*
 * O roteador de STT pergunta se a nuvem está disponível SEM gastar chamada de API — e a resposta
 * é POR USUÁRIO, não só por configuração.
 *
 * A versão anterior respondia "disponível" para qualquer um se houvesse chave no servidor. Com um
 * plano sem STT gerenciado, o cliente era roteado para a nuvem (`sttRouter.ts` escolhe
 * `preferCloud`) e só descobria o 402 AO ENVIAR ÁUDIO — no meio da captura ao vivo, a pior hora.
 * É o espelho exato do defeito já corrigido no MT (ver `serverLlmMt.ts:42-44`). Credencial BYOK
 * libera em qualquer plano: a chave é do usuário, o custo é dele.
 */
aiRouter.get('/stt/available', async (req, res) => {
  try {
    if (!sttDeNuvemConfigurado()) {
      // Sem chave no servidor, BYOK ainda serve — o proxy aceita credencial própria.
      const temByok = (await credentialsRepo.list(req.userId)).length > 0
      res.status(temByok ? 200 : 501).json({ available: temByok })
      return
    }
    const byok = (await credentialsRepo.list(req.userId)).length > 0
    if (byok) {
      res.json({ available: true })
      return
    }
    /* A nuvem GERENCIADA também precisa do portão global (chave de emergência e orçamento do mês):
       responder "disponível" com a nuvem fechada mandaria o roteador para um 503 no meio da captura. */
    /* Fase 7: o convidado só tem nuvem com a flag `nuvem_convidado` ligada (`server/lib/convidado.ts`). */
    const convidadoSemNuvem = req.convidado === true && !(await flagLigada(req, 'nuvem_convidado'))
    /* A NUVEM DE ALÍVIO (A10): a conta Grátis que aceitou a oferta pergunta com `x-nuvem-alivio: 1`,
       e a resposta é o MESMO veredicto da porta (flag, perfil protegido, franquia, pool do dia) —
       dizer "disponível" e recusar na primeira fala seria o defeito que esta rota existe para evitar. */
    const alivio =
      req.convidado !== true && pedeAlivio(req) && (await getPlanForUser(req.userId)) === 'free'
        ? await avaliarAlivio(req)
        : null
    /* Os CRÉDITOS de uso do Grátis: o mesmo veredicto da porta (flag, adulto, permissão, saldo). Entram quando o alívio não atende. */
    const comCreditos =
      alivio?.ok !== true &&
      req.convidado !== true &&
      (await nuvemPorCreditos(req, (await resolverPlano(req.userId)).plano))
    if (alivio && alivio.ok === false && !comCreditos) {
      res.status(501).json({ available: false, motivo: alivio.code })
      return
    }
    const direito =
      alivio?.ok === true ||
      comCreditos ||
      (!convidadoSemNuvem && (await hasEntitlement(req.userId, 'managedCloudStt')))
    const portao = direito ? await portaoDaNuvem() : null
    const ok = !!portao?.ok
    res
      .status(ok ? 200 : 501)
      .json(ok ? { available: true } : { available: false, ...(portao ? { motivo: portao.motivo } : {}) })
  } catch (err) {
    // Indeciso = indisponível: mandar o usuário para a nuvem no escuro é o defeito que esta rota corrige.
    res.status(501).json({ available: false, error: erroDeRota(err, { event: 'stt_available_error' }) })
  }
})

aiRouter.get('/credentials', async (req, res) => {
  res.json(await credentialsRepo.list(req.userId))
})

aiRouter.post('/credentials', async (req, res) => {
  const payload = parseOr400(createCredentialSchema, req.body, res)
  if (!payload) return
  try {
    res.json(await credentialsRepo.create(req.userId, payload))
  } catch (err) {
    res.status(400).json({
      error: erroDeRota(err, { status: 400, event: 'ai_route_error', route: req.path, requestId: req.requestId }),
    })
  }
})

aiRouter.delete('/credentials/:id', async (req, res) => {
  const p = parseOr400(idParamSchema, req.params, res)
  if (!p) return
  // P2-N4: 404 quando nada foi afetado — antes respondia ok até para credencial de outro dono.
  const removeu = await credentialsRepo.remove(req.userId, p.id)
  if (!removeu) {
    res.status(404).json({ error: 'credencial não encontrada' })
    return
  }
  res.json({ ok: true })
})
