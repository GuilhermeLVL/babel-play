/**
 * OS MINUTOS DE AO VIVO DO DIA, NO APARELHO (openspec `economia-de-uso`, 1.1). Só com a flag `medicao_de_uso` ligada (quem chama
 * confere): soma o tempo de captura do dia LOCAL em `localStorage` e, nos dias seguintes, monta o relato daquele dia (só a data, os
 * minutos e se o aparelho tem IA local) para `POST /api/me/medicao-do-dia`. Nada de texto, idioma ou vídeo sai daqui.
 *
 * Guarda no máximo `DIAS_GUARDADOS` dias; o que não foi enviado até lá é descartado (o servidor só aceita relato de até 2 dias).
 * `localStorage` indisponível (janela privada, cota) = nada é contado, sem erro.
 */
import { type RelatoDoDia, VERSAO_DO_RELATO } from '../../core/economia/medicaoDeUso';

export const CHAVE_DOS_MINUTOS = 'babel.medicao.ao-vivo';
export const DIAS_GUARDADOS = 3;
const DIA_MS = 86_400_000;

/** O dia LOCAL do aparelho, `AAAA-MM-DD`. */
export function diaLocal(agora: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}`;
}

type Mapa = Record<string, number>;

function ler(armazem: Storage): Mapa {
  try {
    const bruto = JSON.parse(armazem.getItem(CHAVE_DOS_MINUTOS) ?? '{}') as unknown;
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return {};
    const saida: Mapa = {};
    for (const [dia, ms] of Object.entries(bruto as Record<string, unknown>)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(dia) && typeof ms === 'number' && Number.isFinite(ms) && ms >= 0) saida[dia] = ms;
    }
    return saida;
  } catch {
    return {};
  }
}

function gravar(armazem: Storage, mapa: Mapa): void {
  try {
    if (Object.keys(mapa).length === 0) armazem.removeItem(CHAVE_DOS_MINUTOS);
    else armazem.setItem(CHAVE_DOS_MINUTOS, JSON.stringify(mapa));
  } catch {
    /* sem armazenamento: a medição deste aparelho simplesmente não conta */
  }
}

/** Esquece os dias mais velhos que `DIAS_GUARDADOS`. */
function podar(mapa: Mapa, agora: Date): Mapa {
  const corte = diaLocal(new Date(agora.getTime() - (DIAS_GUARDADOS - 1) * DIA_MS));
  return Object.fromEntries(Object.entries(mapa).filter(([dia]) => dia >= corte));
}

/** Soma `ms` de Ao vivo ao dia local de `agora`. */
export function somarAoVivo(ms: number, agora: Date, armazem: Storage): void {
  if (!Number.isFinite(ms) || ms <= 0) return;
  const mapa = podar(ler(armazem), agora);
  const dia = diaLocal(agora);
  mapa[dia] = (mapa[dia] ?? 0) + ms;
  gravar(armazem, mapa);
}

/** Os relatos dos dias que JÁ ACABARAM (antes de hoje), prontos para enviar. */
export function relatosPendentes(agora: Date, armazem: Storage, aparelhoSemIaLocal: boolean): RelatoDoDia[] {
  const hoje = diaLocal(agora);
  return Object.entries(podar(ler(armazem), agora))
    .filter(([dia]) => dia < hoje)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dia, ms]) => ({ v: VERSAO_DO_RELATO, dia, minutosAoVivo: Math.round(ms / 60_000), aparelhoSemIaLocal }));
}

/** Tira um dia já enviado (ou recusado pelo servidor). */
export function esquecerDia(dia: string, armazem: Storage): void {
  const mapa = ler(armazem);
  delete mapa[dia];
  gravar(armazem, mapa);
}

/** Apaga tudo (a flag foi desligada): nenhum minuto fica guardado sem ter para onde ir. */
export function esquecerTudo(armazem: Storage | null): void {
  try {
    armazem?.removeItem(CHAVE_DOS_MINUTOS);
  } catch {
    /* sem armazenamento: nada guardado */
  }
}
