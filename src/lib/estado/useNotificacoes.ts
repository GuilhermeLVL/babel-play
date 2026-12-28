import type { EstadoDasMissoes } from '@core';
import { useEffect, useRef } from 'react';

import type { AppMetrics } from '../../data/api';
import { t, tp } from '../i18n';
import { podeAvisarMissao, registrarAvisoDeMissao } from '../metaDoDia';
import { diaLocal, jaNotificado, notificar, retirar } from '../notificacoes';
import { podeAvisarOfensiva, registrarAvisoDeOfensiva } from '../ofensiva';
import type { DerivedProgress } from '../progress';
import { perfilProtegido } from '../protecaoDoMenor';

/** Dia local "2026-09-24" — a chave das notificações que valem por dia. */
const hojeLocal = diaLocal;

/**
 * OS FATOS QUE VIRAM NOTIFICAÇÃO — só o que o app já produz:
 *   · palavras vencidas hoje (`metrics.dueToday`), uma por dia, atualizada se o número mudar;
 *   · ofensiva em risco: ofensiva ativa, nada estudado hoje, entre 18h e 22h (uma por dia —
 *     `lib/ofensiva`; nunca entre 22h e 8h; nunca para o perfil protegido);
 *   · missão quase completa: falta uma das três missões do dia (uma por dia, nunca entre 22h e
 *     8h, nunca para o perfil protegido — `lib/metaDoDia`);
 * A sessão salva é registrada no próprio `handleSaveRecording` (ver `notificarSessaoSalva`).
 */
export function useNotificacoes({
  metrics,
  progress,
  missoes = null,
}: {
  metrics: AppMetrics | null;
  progress: DerivedProgress;
  missoes?: EstadoDasMissoes | null;
}): void {
  const vencidas = metrics?.dueToday ?? 0;
  const vencidasAntes = useRef<number | null>(null);
  useEffect(() => {
    if (!metrics) return;
    const chave = `revisao:${hojeLocal()}`;
    const antes = vencidasAntes.current;
    vencidasAntes.current = vencidas;
    /* Revisou tudo: o aviso deixou de valer e sai do sino. */
    if (vencidas <= 0) return retirar(chave);
    notificar({
      chave,
      tipo: 'revisao',
      icone: 'target',
      titulo: tp(vencidas, '{n} palavra esperando revisão', '{n} palavras esperando revisão'),
      detalhe: t('Voltaram a vencer hoje. Uma rodada curta resolve.'),
      ir: 'study',
      /* Diminuiu porque a pessoa revisou: atualiza o número sem acender o sino de novo. */
      silenciosa: antes !== null && vencidas < antes,
    });
  }, [metrics, vencidas]);

  const { available, streakDays, practicedToday } = progress;
  useEffect(() => {
    if (!available || streakDays <= 0 || practicedToday) return;
    const verificar = () => {
      /* PERFIL PROTEGIDO (Fase 4 — ECA Digital): sem pressão por sequência para menor (ou idade
         desconhecida). Conferido a cada verificação porque a idade pode chegar depois da montagem. */
      const agora = new Date();
      if (!podeAvisarOfensiva({ streakDays, estudouHoje: practicedToday, protegido: perfilProtegido() }, agora)) return;
      const chave = `ofensiva:${hojeLocal(agora)}`;
      registrarAvisoDeOfensiva(agora);
      if (jaNotificado(chave)) return;
      notificar({
        chave,
        tipo: 'revisao',
        icone: 'flame',
        tom: 'warn',
        titulo: tp(streakDays, 'Sua ofensiva de {n} dia está em risco', 'Sua ofensiva de {n} dias está em risco'),
        detalhe: t('Uma revisão ou uma rodada hoje mantém a sequência.'),
        ir: 'study',
      });
    };
    verificar();
    const id = window.setInterval(verificar, 10 * 60_000);
    return () => window.clearInterval(id);
  }, [available, streakDays, practicedToday]);

  /* MISSÃO QUASE COMPLETA: conferido quando o estado das missões muda (o servidor recontou). */
  useEffect(() => {
    if (!missoes) return;
    const agora = new Date();
    if (!podeAvisarMissao({ missoes: missoes.missoes, protegido: perfilProtegido() }, agora)) return;
    const chave = `missao:${missoes.dia}`;
    registrarAvisoDeMissao(agora);
    if (jaNotificado(chave)) return;
    notificar({
      chave,
      tipo: 'revisao',
      icone: 'target',
      titulo: t('Falta uma missão para a meta do dia'),
      detalhe: t('Feche a última e o dia está completo.'),
      ir: 'hub',
    });
  }, [missoes]);
}

/** A sessão que acabou de ser salva (captura encerrada ou importação processada). */
export function notificarSessaoSalva(rec: { id: string; title?: string }): void {
  notificar({
    chave: `sessao:${rec.id}`,
    tipo: 'sessao',
    icone: 'library',
    tom: 'rare',
    titulo: t('Sessão salva: {titulo}', { titulo: rec.title?.trim() || t('sem título') }),
    detalhe: t('Está na Biblioteca, com vocabulário e jogos prontos.'),
    ir: 'analysis',
    dado: { id: rec.id },
  });
}
