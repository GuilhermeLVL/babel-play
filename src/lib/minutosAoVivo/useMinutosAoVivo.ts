/**
 * O AO VIVO DO DIA NA TELA DE CAPTURA (openspec `economia-de-uso`, 2.5 e 2.6). Com a flag `minutos_ao_vivo` DESLIGADA o hook não
 * conta, não grava, não pergunta nada ao servidor e devolve o estado "sem teto": a captura é a de sempre (só apaga o que tenha
 * sobrado de quando a flag estava ligada). Ligada:
 *   - soma o tempo de captura (gravando e sem pausa) no contador do aparelho, por dia do FUSO GRAVADO (`core/economia/minutosAoVivo`);
 *   - pergunta ao servidor o saldo de ganhos por estudo (e pede a conferência do dia) ao montar, ao começar a captura e ao chegar
 *     no teto; o servidor é a autoridade do fuso, do plano, do perfil protegido e dos ganhos;
 *   - no teto, `modoLeve` fica ligado: a captura NÃO para (quem usa o hook troca só a tradução automática, entre duas falas).
 * A meia-noite do fuso gravado o dia vira sozinho, com a captura aberta ou parada.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { ProximoGanho } from '../../core/economia/ganhosPorEstudo';
import {
  aplicarSaldoDoServidor,
  type ContadorDoAoVivo,
  proximaMeiaNoite,
  rolarDoDia,
  type SaldoDoAoVivo,
  saldoDoAoVivo,
  somarNoDia,
} from '../../core/economia/minutosAoVivo';
import { FUSO_PADRAO } from '../../core/learning/economia';
import { ehPlanoPago, FLAG_MINUTOS_AO_VIVO } from '../../core/planos';
import { buscarSaldoDeMinutos, conferirGanhosDeMinutos, type SaldoDoServidor } from '../../data/rotas/minutosAoVivo';
import { getEntitlements } from '../entitlements';
import { useFlag } from '../flags';
import { estadoDeIdentidade } from '../identidade';
import { perfilProtegido } from '../protecaoDoMenor';
import { esquecerContador, fusoDoNavegador, gravarContador, lerContador } from './contador';

/** De quanto em quanto tempo o contador soma (um corte no meio perde no máximo isto). */
export const PASSO_DO_CONTADOR_MS = 5_000;
/** Duas conferências com o servidor nunca mais perto que isto, salvo ao chegar no teto. */
export const ESPACO_ENTRE_CONFERENCIAS_MS = 20_000;

export interface AoVivoNaTela {
  /** A flag `minutos_ao_vivo`. */
  ligada: boolean;
  /** O teto do dia foi atingido: tradução automática parada, a captura segue. */
  modoLeve: boolean;
  saldo: SaldoDoAoVivo | null;
  /** Quando o dia vira (ms), o que o painel mostra como "volta amanhã, às 0h". */
  renovaEm: number | null;
  protegido: boolean;
  /** A flag `ganhos_por_estudo`, como o servidor a vê. */
  ganhosAtivos: boolean;
  proximo: ProximoGanho;
}

const DESLIGADO: AoVivoNaTela = Object.freeze({
  ligada: false,
  modoLeve: false,
  saldo: null,
  renovaEm: null,
  protegido: false,
  ganhosAtivos: false,
  proximo: null,
});

/** Quem não tem teto sem a resposta do servidor: o plano pago e o self-host (o dono da própria máquina). */
function semTetoLocal(): boolean {
  const plano = getEntitlements().plan;
  return ehPlanoPago(plano) || plano === 'selfhost';
}

export function useMinutosAoVivo(ativo: boolean, opcoes: { aoAtingirOTeto?: () => void } = {}): AoVivoNaTela {
  const ligada = useFlag(FLAG_MINUTOS_AO_VIVO);
  const contador = useRef<ContadorDoAoVivo | null>(null);
  const servidor = useRef<SaldoDoServidor | null>(null);
  const ultimaConferencia = useRef(0);
  const noTetoAntes = useRef(false);
  const aoAtingir = useRef(opcoes.aoAtingirOTeto);
  aoAtingir.current = opcoes.aoAtingirOTeto;
  const [estado, setEstado] = useState<AoVivoNaTela>(DESLIGADO);

  /** Recalcula o estado da tela a partir do contador. Devolve `true` se o teto acabou de ser atingido. */
  const publicar = useCallback((agora: number) => {
    const base = contador.current ?? lerContador();
    const c = rolarDoDia(base, agora, fusoDoNavegador());
    contador.current = c;
    const s = servidor.current;
    const semTeto = s?.semTeto ?? semTetoLocal();
    const protegido = s?.protegido ?? perfilProtegido();
    const saldo = saldoDoAoVivo(c, { semTeto, protegido });
    const noTeto = saldo.noTeto;
    const virou = noTeto && !noTetoAntes.current;
    noTetoAntes.current = noTeto;
    if (virou) aoAtingir.current?.();
    setEstado({
      ligada: true,
      modoLeve: noTeto,
      saldo,
      renovaEm: proximaMeiaNoite(agora, c.fuso.fuso ?? FUSO_PADRAO),
      protegido,
      ganhosAtivos: s?.ganhosAtivos ?? false,
      proximo: s?.proximo ?? null,
    });
    return virou;
  }, []);

  /** Pergunta ao servidor (e pede a conferência do dia, se há o que ganhar). Sem conta não há para quem perguntar. */
  const sincronizar = useCallback(
    async (forcar: boolean) => {
      if (estadoDeIdentidade() === 'anonimo' || estadoDeIdentidade() === 'carregando') return;
      const agora = Date.now();
      if (!forcar && agora - ultimaConferencia.current < ESPACO_ENTRE_CONFERENCIAS_MS) return;
      ultimaConferencia.current = agora;
      const fuso = fusoDoNavegador();
      let s = await buscarSaldoDeMinutos(fuso);
      if (!s) return;
      if (s.ganhosAtivos && !s.semTeto && !s.protegido) s = (await conferirGanhosDeMinutos(fuso)) ?? s;
      servidor.current = s;
      const hoje = Date.now();
      const base = contador.current ?? lerContador();
      contador.current = aplicarSaldoDoServidor(
        base,
        { dia: s.dia, fuso: s.fuso, ganhosMin: s.ganhosMin, premiadoMin: s.premiadoMin },
        hoje,
      );
      gravarContador(contador.current);
      publicar(hoje);
    },
    [publicar],
  );

  /* A flag: desligada, só apaga o que sobrou. Ligada, lê o contador, põe no dia de hoje e pergunta ao servidor. */
  useEffect(() => {
    if (!ligada) {
      esquecerContador();
      contador.current = null;
      servidor.current = null;
      noTetoAntes.current = false;
      setEstado(DESLIGADO);
      return;
    }
    contador.current = lerContador();
    noTetoAntes.current = false;
    publicar(Date.now());
    /* O teto que já estava atingido ao abrir não é "atingir agora": não congela nada (não há fala em curso). */
    void sincronizar(true);
  }, [ligada, publicar, sincronizar]);

  /* Contando: enquanto grava e sem pausa, a cada passo. Ao parar, soma o resto. */
  useEffect(() => {
    if (!ligada || !ativo) return;
    let ultimo = Date.now();
    void sincronizar(false);
    const somar = () => {
      const agora = Date.now();
      const base = contador.current ?? lerContador();
      contador.current = somarNoDia(base, agora - ultimo, agora, fusoDoNavegador());
      ultimo = agora;
      gravarContador(contador.current);
      if (publicar(agora)) void sincronizar(true);
    };
    const id = setInterval(somar, PASSO_DO_CONTADOR_MS);
    return () => {
      clearInterval(id);
      somar();
    };
  }, [ligada, ativo, publicar, sincronizar]);

  /* O premiado `minutos-20` creditou: o servidor é quem conta o ganho, então o saldo é relido (não se soma nada aqui). */
  useEffect(() => {
    if (!ligada) return;
    const aoRecompensar = (e: Event) => {
      if ((e as CustomEvent<{ tipo?: string }>).detail?.tipo === 'minutos') void sincronizar(true);
    };
    window.addEventListener('babel:recompensa-anuncio', aoRecompensar);
    return () => window.removeEventListener('babel:recompensa-anuncio', aoRecompensar);
  }, [ligada, sincronizar]);

  /* A virada do dia, com a captura aberta ou parada: o teto renova à meia-noite do fuso gravado. */
  const renovaEm = estado.renovaEm;
  useEffect(() => {
    if (!ligada || renovaEm === null) return;
    const espera = Math.max(1000, renovaEm - Date.now() + 1000);
    const id = setTimeout(() => {
      publicar(Date.now());
      void sincronizar(true);
    }, espera);
    return () => clearTimeout(id);
  }, [ligada, renovaEm, publicar, sincronizar]);

  return ligada ? estado : DESLIGADO;
}
