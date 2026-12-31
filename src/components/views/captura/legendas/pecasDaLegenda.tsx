import { MARCADOR } from '@core/moderacao/legendaSegura';
import { memo, type RefObject, useEffect, useLayoutEffect, useState } from 'react';

import { NIVEL_DE_SOM, type Tamanho } from '../../../../core/legendas/janelaFlutuante';
import { chaveDaPalavraDaSessao, type MarcaDaPalavra, segundosSemSom } from '../../../../core/legendas/legendaEstudo';
import { palavrasDoPedaco } from '../../../../lib/captura/trechosTocaveis';
import type { EscutaDaJanela } from './EstadoVazio';
import type { LegendaAoVivo } from './LinhaDaLegenda';
import { TextoComOcultas } from './TextoComOcultas';

/** A palavra de um pedaço do texto, sem a pontuação colada ("today?" → "today"). */
export function limparPalavra(pedaco: string): string {
  return pedaco.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

export type MarcaDe = (palavra: string, lang: string) => MarcaDaPalavra | undefined;

/**
 * O TEXTO DE UMA FALA EM PALAVRAS TOCÁVEIS, sem recriar nada que não mudou: cada pedaço mantém a POSIÇÃO dele na lista (o
 * React reconcilia pelo índice), então a fala que cresce só ACRESCENTA spans, a palavra corrigida troca só o próprio texto e
 * a cauda provisória troca só de classe (`le-prov`). É o que impede o "pisca" do parcial. A marca da força (`data-marca`,
 * e `data-forca` com a flag `forca_na_legenda`) só vale para o que já foi confirmado. O `•••` da legenda segura nunca é
 * palavra: não se toca nem se salva.
 */
export const PalavrasDaFala = memo(function PalavrasDaFala({
  texto,
  confirmados,
  lang,
  marcaDe,
  forcaDe,
  foco,
  grifadas,
}: {
  texto: string;
  /** Quantos caracteres do começo já estão confirmados (o resto é a cauda provisória). */
  confirmados: number;
  lang: string;
  marcaDe: MarcaDe;
  forcaDe?: (palavra: string, lang: string) => number | undefined;
  foco: string;
  /** As palavras que a pessoa grifou nesta fala (as chaves). */
  grifadas?: ReadonlySet<string>;
}) {
  const pedacos = texto.split(/(\s+)/).flatMap((p) => palavrasDoPedaco(p, lang));
  let pos = 0;
  return (
    <>
      {pedacos.map((p, i) => {
        const ini = pos;
        pos += p.length;
        if (!p.trim()) return p;
        if (p.includes(MARCADOR)) return <TextoComOcultas key={i} texto={p} />;
        const palavra = limparPalavra(p);
        if (!palavra) return p;
        const provisoria = ini >= confirmados;
        const marca = provisoria ? undefined : marcaDe(palavra, lang);
        const forca = provisoria ? undefined : forcaDe?.(palavra, lang);
        const chave = chaveDaPalavraDaSessao(palavra);
        const classes = [provisoria ? 'le-prov' : '', foco && chave === foco ? 'le-foco' : '']
          .filter(Boolean)
          .join(' ');
        return (
          <span
            key={i}
            data-palavra={palavra}
            data-marca={marca}
            data-forca={forca}
            data-provisorio={provisoria ? '' : undefined}
            data-grifada={grifadas?.has(chave) ? '' : undefined}
            className={classes || undefined}
          >
            {p}
          </span>
        );
      })}
    </>
  );
});

/** Quantos caracteres do começo da fala estão confirmados. Sem parcial vivo (ou já final), todos. */
export function confirmadosDa(f: LegendaAoVivo): number {
  if (!f.parcial || !f.confirmado || !f.original.startsWith(f.confirmado)) return f.original.length;
  return f.confirmado.length;
}

/**
 * HÁ QUANTO TEMPO SEM SOM (em s, de 10 em 10, a partir de 30 s), enquanto há falas na tela. Antes da primeira fala quem lê o
 * nível é o estado vazio (o nível é um pico que o leitor zera: dois leitores ao mesmo tempo brigariam).
 */
export function useSemSom(escuta: EscutaDaJanela | undefined, ativo: boolean, dono: () => Window): number | null {
  const [segundos, setSegundos] = useState<number | null>(null);
  const gravando = escuta?.gravando ?? false;
  const nivelRef = escuta?.nivelRef;
  useEffect(() => {
    setSegundos(null);
    if (!ativo || !gravando || !nivelRef) return;
    const win = dono();
    let ultimoSom = Date.now();
    const id = win.setInterval(() => {
      const bruto = nivelRef.current;
      nivelRef.current = 0;
      if (bruto >= NIVEL_DE_SOM) ultimoSom = Date.now();
      const s = segundosSemSom(Date.now() - ultimoSom);
      setSegundos((x) => (x === s ? x : s));
    }, 1000);
    return () => win.clearInterval(id);
  }, [ativo, gravando, nivelRef, dono]);
  return segundos;
}

/** O tamanho de verdade da raiz (a janela inteira na PiP; a caixa no app), medido por quem mora na mesma janela que ela. */
export function useMedida(raiz: RefObject<HTMLElement | null>): Tamanho | null {
  const [medida, setMedida] = useState<Tamanho | null>(null);
  useLayoutEffect(() => {
    const el = raiz.current;
    const win = el?.ownerDocument.defaultView;
    if (!el || !win) return;
    const medir = () => {
      const r = el.getBoundingClientRect();
      const largura = Math.round(r.width);
      const altura = Math.round(r.height);
      setMedida((m) => (m && m.largura === largura && m.altura === altura ? m : { largura, altura }));
    };
    medir();
    const RO = (win as unknown as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
    const obs = RO ? new RO(medir) : null;
    obs?.observe(el);
    win.addEventListener('resize', medir);
    return () => {
      obs?.disconnect();
      win.removeEventListener('resize', medir);
    };
  }, [raiz]);
  return medida;
}
