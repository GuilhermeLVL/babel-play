import { useCallback, useEffect, useRef, useState } from 'react';

import type { FalhaDoAssistente, JeitoDeDizer, NomeDoJeito } from '../../../../data/apiDoAssistente';

export type EstadoDosJeitos =
  | { estado: 'nenhum' }
  | { estado: 'pensando' }
  | { estado: 'ok'; jeitos: JeitoDeDizer[] }
  | { estado: 'erro'; motivo: FalhaDoAssistente };

/** Os jeitos já pedidos nesta aba, por fala: a janela e a página mostram os mesmos, sem pedir duas vezes. Só memória. */
const prontos = new Map<string, JeitoDeDizer[]>();
const GUARDADOS = 40;
/** O jeito escolhido por fala: a janela muda de forma e o painel nasce de novo, mas a escolha fica. */
const escolhas = new Map<string, NomeDoJeito | null>();

/**
 * "COMO EU DIGO ISSO?": três jeitos de dizer o que a pessoa falou no idioma dela. Só sai com um toque (custa uma chamada do
 * assistente), e trocar de fala no meio descarta a resposta atrasada.
 */
export function useComoDigo(falaId: string | undefined) {
  const [estado, setEstado] = useState<EstadoDosJeitos>({ estado: 'nenhum' });
  const [escolhido, setEscolhido] = useState<NomeDoJeito | null>(() => (falaId && escolhas.get(falaId)) || null);
  const vez = useRef(0);
  useEffect(() => {
    vez.current++;
    setEscolhido((falaId && escolhas.get(falaId)) || null);
    const jeitos = falaId ? prontos.get(falaId) : undefined;
    setEstado(jeitos ? { estado: 'ok', jeitos } : { estado: 'nenhum' });
  }, [falaId]);
  useEffect(
    () => () => {
      vez.current++;
    },
    [],
  );
  const pedir = useCallback(
    async (p: { minhaFala: string; lang: string; langDaPessoa: string; contexto: string[] }) => {
      if (!falaId) return;
      const eu = ++vez.current;
      setEstado({ estado: 'pensando' });
      const r = await import('../../../../data/apiDoAssistente')
        .then((m) => m.comoDigo(p))
        .catch(() => ({ ok: false as const, motivo: 'indisponivel' as const, status: 0 }));
      if (r.ok === true) {
        prontos.set(falaId, r.valor.jeitos);
        if (prontos.size > GUARDADOS) {
          const velha = prontos.keys().next().value as string;
          prontos.delete(velha);
          escolhas.delete(velha);
        }
      }
      if (vez.current !== eu) return;
      if (r.ok === true) setEstado({ estado: 'ok', jeitos: r.valor.jeitos });
      else setEstado({ estado: 'erro', motivo: r.motivo });
    },
    [falaId],
  );
  const escolher = (j: NomeDoJeito | null) => {
    if (falaId) escolhas.set(falaId, j);
    setEscolhido(j);
  };
  return { estado, pedir, escolhido, escolher };
}
