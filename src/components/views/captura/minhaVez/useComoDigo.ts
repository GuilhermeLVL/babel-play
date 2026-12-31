import { useCallback, useEffect, useRef, useState } from 'react';

import { frasePronta } from '../../../../core/legendas/fala/frasesProntas';
import { versoesDaFala } from '../../../../core/legendas/outrosJeitos';
import { baseLang } from '../../../../core/texto/idioma';
import type { FalhaDoAssistente, NomeDoJeito } from '../../../../data/apiDoAssistente';

export type NomeDoJeitoNaTela = NomeDoJeito | 'partes';
export interface JeitoNaTela {
  jeito: NomeDoJeitoNaTela;
  /** Em `partes`, uma frase curta por linha. */
  texto: string;
  traducao: string;
}
export type EstadoDosJeitos =
  | 'nenhum'
  | 'preparando'
  | 'pensando'
  | 'ok'
  | { erro: FalhaDoAssistente | 'sem_tradutor' };

export interface PedidoDeJeitos {
  minhaFala: string;
  lang: string;
  langDaPessoa: string;
  contexto: string[];
  /** A tradução que já está na tela: versão que sai igual a ela não aparece. */
  naTela?: string;
}

/** O que já se pediu nesta aba, por fala: a janela muda de forma, e a página mostra os mesmos. Só memória. */
interface Guardado {
  jeitos: JeitoNaTela[];
  escolhido: NomeDoJeitoNaTela | null;
  comIa: boolean;
}
const guardados = new Map<string, Guardado>();
const TETO = 40;
const guardar = (id: string, g: Guardado) => {
  guardados.set(id, g);
  if (guardados.size > TETO) guardados.delete(guardados.keys().next().value as string);
};

const soLetras = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const igual = (a: string, b: string) => soLetras(a) === soLetras(b);

const ESPERA_DO_TRADUTOR_MS = 90_000;

/**
 * No aparelho, com o tradutor que já está nele: regras mudam a fala no idioma da pessoa, e cada versão é traduzida. Sem custo, sem rede e
 * em décimos de segundo. O tradutor que ainda não foi baixado vem no primeiro toque, e só nele.
 */
async function noAparelho(p: PedidoDeJeitos, preparando: () => void): Promise<JeitoNaTela[]> {
  /* A frase de todo dia já vem escrita: não precisa do tradutor, nem de esperar o download dele. */
  const pronta = frasePronta(p.minhaFala, p.langDaPessoa, p.lang);
  if (pronta)
    return (['natural', 'formal'] as const)
      .map((jeito) => ({ jeito, texto: pronta.dizer[jeito], traducao: pronta.pensei[jeito] }))
      .filter((j) => !igual(j.texto, p.naTela ?? ''));
  const { tradutorLocalDaPreTraducaoDeLegendas } = await import('../../../../gateway');
  const tradutor = tradutorLocalDaPreTraducaoDeLegendas(baseLang(p.langDaPessoa), p.lang);
  const ate = Date.now() + ESPERA_DO_TRADUTOR_MS;
  /* `pronto()` diz que o par existe, não que o modelo já abriu: quem avisa é a primeira tradução (`MotorAindaCarregando`). */
  const traduzir = async (frase: string): Promise<string> => {
    for (;;) {
      try {
        return await tradutor.traduzir(frase);
      } catch (e) {
        if (!(e instanceof Error) || e.name !== 'MotorAindaCarregando' || Date.now() > ate) throw e;
        preparando();
        tradutor.aquecer();
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  };
  const saida: JeitoNaTela[] = [];
  for (const v of versoesDaFala(p.minhaFala, p.langDaPessoa)) {
    const frases = [];
    for (const f of v.frases) frases.push(await traduzir(f));
    /* Em frases curtas a leitura já muda, mesmo com as mesmas palavras; o formal só vale se a frase for outra. */
    if (v.jeito === 'formal' && igual(frases.join(' '), p.naTela ?? '')) continue;
    saida.push({ jeito: v.jeito, texto: frases.join('\n'), traducao: v.frases.join(' ') });
  }
  return saida;
}

/** OUTROS JEITOS DE DIZER: primeiro no aparelho; com IA, só quando a pessoa pede. Trocar de fala descarta a resposta atrasada. */
export function useComoDigo(falaId: string) {
  const [estado, setEstado] = useState<EstadoDosJeitos>('nenhum');
  const [g, setG] = useState<Guardado | undefined>(() => guardados.get(falaId));
  const vez = useRef(0);
  useEffect(() => {
    vez.current++;
    const pronto = guardados.get(falaId);
    setG(pronto);
    setEstado(pronto ? 'ok' : 'nenhum');
  }, [falaId]);
  useEffect(
    () => () => {
      vez.current++;
    },
    [],
  );
  const mudar = useCallback(
    (novo: Guardado) => {
      guardar(falaId, novo);
      setG(novo);
    },
    [falaId],
  );
  const pedirNoAparelho = useCallback(
    async (p: PedidoDeJeitos) => {
      const eu = ++vez.current;
      const valendo = () => vez.current === eu;
      setEstado('pensando');
      try {
        const jeitos = await noAparelho(p, () => valendo() && setEstado('preparando'));
        if (!valendo()) return;
        mudar({ jeitos, escolhido: jeitos[0]?.jeito ?? null, comIa: false });
        setEstado('ok');
      } catch {
        if (valendo()) setEstado({ erro: 'sem_tradutor' });
      }
    },
    [mudar],
  );
  const pedirComIa = useCallback(
    async (p: PedidoDeJeitos) => {
      const eu = ++vez.current;
      setEstado('pensando');
      const r = await import('../../../../data/apiDoAssistente')
        .then((m) =>
          m.comoDigo({ minhaFala: p.minhaFala, lang: p.lang, langDaPessoa: p.langDaPessoa, contexto: p.contexto }),
        )
        .catch(() => ({ ok: false as const, motivo: 'indisponivel' as const, status: 0 }));
      if (vez.current !== eu) return;
      if (r.ok === true) {
        const partes = (guardados.get(falaId)?.jeitos ?? []).filter((j) => j.jeito === 'partes');
        mudar({ jeitos: [...partes, ...r.valor.jeitos], escolhido: 'natural', comIa: true });
        setEstado('ok');
      } else setEstado({ erro: r.motivo });
    },
    [falaId, mudar],
  );
  return {
    estado,
    jeitos: g?.jeitos ?? [],
    escolhido: g?.escolhido ?? null,
    comIa: !!g?.comIa,
    escolher: (escolhido: NomeDoJeitoNaTela | null) => g && mudar({ ...g, escolhido }),
    pedirNoAparelho,
    pedirComIa,
  };
}
