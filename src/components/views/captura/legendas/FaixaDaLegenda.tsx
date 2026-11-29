import {
  forwardRef,
  type ReactNode,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  type Exibicao,
  type FalaNaFila,
  proximaExibicao,
  tempoDeLeitura,
} from '../../../../core/legendas/legendaEstudo';
import { direcaoDoTexto } from '../../../../lib/languages';
import { TextoComOcultas } from './TextoComOcultas';

/** Uma fala na faixa: a da captura (com o parcial vivo) ou a do histórico da sessão. */
export interface FalaDaFaixa {
  id: string;
  original: string;
  traducao: string;
  lang?: string;
  parcial?: boolean;
  /** O prefixo confirmado do parcial vivo: o resto é a cauda provisória (itálico). */
  confirmado?: string;
}

/** Onde a faixa está: seguindo o ao vivo, ou parada numa fala de antes (quantas atrás). */
export interface NavegacaoDaFaixa {
  aoVivo: boolean;
  atras: number;
}

export interface ControleDaFaixa {
  navegar: (passo: 1 | -1) => void;
  aoVivo: () => void;
}

interface Props {
  fila: readonly FalaDaFaixa[];
  /**
   * A fala em que a pessoa parou (←, o histórico), ou `null` = seguindo o ao vivo. Mora em quem desenha a faixa: a janela
   * cresce para mostrar o histórico (vira lista) e volta, e a fala escolhida tem de continuar lá.
   */
  fixada: string | null;
  aoFixar: (id: string | null) => void;
  linhas: ReadonlyArray<'original' | 'traducao'>;
  /** A letra em px (já calculada pela altura). */
  letra: number;
  /** A pessoa está segurando (mouse por cima, pausada): a fala em exibição não troca. */
  segurar: boolean;
  aoMudarNavegacao?: (n: NavegacaoDaFaixa) => void;
  /** O que aparece quando ainda não há fala (o estado vazio da escuta). */
  vazio: ReactNode;
}

/**
 * As linhas desta fala: com as duas e sem tradução ainda, só o original (a de baixo espera, sem repetir); só a tradução e ela
 * ainda não chegou, o original no lugar.
 */
function linhasDaFala(
  linhas: ReadonlyArray<'original' | 'traducao'>,
  temTraducao: boolean,
): Array<'original' | 'traducao'> {
  if (linhas.length > 1) return temTraducao ? ['original', 'traducao'] : ['original'];
  return [linhas[0] === 'traducao' && !temTraducao ? 'original' : linhas[0]];
}

/** O texto de uma linha da faixa; a fala que não foi vista ao vivo e não cabe vai de página em página (legenda de TV). */
function LinhaDaFaixa({
  chave,
  children,
  paginar,
  segurar,
  duracao,
  lang,
  classe,
}: {
  chave: string;
  children: ReactNode;
  paginar: boolean;
  segurar: boolean;
  duracao: number;
  lang?: string;
  classe: string;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [pagina, setPagina] = useState(0);
  const [paginas, setPaginas] = useState(1);
  useEffect(() => setPagina(0), [chave]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- mede a cada render: o texto cresce sem mudar as props de layout
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !el.clientHeight) return;
    const n = Math.max(1, Math.round(el.scrollHeight / el.clientHeight));
    setPaginas((p) => (p === n ? p : n));
    /* Ao vivo (ou já vista enquanto crescia): a última linha, como a legenda de TV que sobe. Senão, a página da vez. */
    el.scrollTop = paginar ? Math.min(pagina, n - 1) * el.clientHeight : el.scrollHeight;
  });
  useEffect(() => {
    if (!paginar || segurar || pagina >= paginas - 1) return;
    const win = ref.current?.ownerDocument.defaultView ?? window;
    const id = win.setTimeout(() => setPagina((p) => p + 1), Math.max(1800, duracao / paginas));
    return () => win.clearTimeout(id);
  }, [paginar, segurar, pagina, paginas, duracao]);
  return (
    <p ref={ref} className={classe} lang={lang} dir={lang ? direcaoDoTexto(lang) : undefined}>
      {children}
    </p>
  );
}

/**
 * A FAIXA (a janela baixa e larga, `modoDaJanela` = `faixa`): só a fala em exibição, original e tradução numa linha cada (ou só
 * a tradução, se a altura não der), em letra grande. A fala fica o TEMPO DE LEITURA dela antes de ceder o lugar à seguinte
 * (`proximaExibicao`); o mouse por cima segura a troca; ← e → voltam e avançam fala a fala sem perder o ao vivo (a pílula e
 * a tecla "Ao vivo" voltam). Sem topo, sem legenda das marcas e sem coluna: os controles moram na pílula de quem a desenha.
 */
const FaixaDaLegenda = forwardRef<ControleDaFaixa, Props>(function FaixaDaLegenda(
  { fila, fixada: fixadaPedida, aoFixar, linhas, letra, segurar, aoMudarNavegacao, vazio },
  ref,
) {
  const raiz = useRef<HTMLDivElement>(null);
  /* Quando cada fala mudou por último (o texto ou a tradução): o tempo de leitura conta daí. */
  const mudou = useRef(new Map<string, { sig: string; em: number }>());
  const filaDaRegra: FalaNaFila[] = useMemo(() => {
    const agora = Date.now();
    return fila.map((f) => {
      const sig = `${f.original}\u0000${f.traducao}\u0000${f.parcial ? 1 : 0}`;
      let r = mudou.current.get(f.id);
      if (!r || r.sig !== sig) {
        r = { sig, em: agora };
        mudou.current.set(f.id, r);
      }
      return { id: f.id, final: !f.parcial, texto: `${f.original} ${f.traducao}`, mudouEm: r.em };
    });
  }, [fila]);

  const [exibicao, setExibicao] = useState<Exibicao>({ id: null, desde: 0 });
  /* A fixada que saiu da fila (o histórico foi apagado) solta: volta ao ao vivo. */
  const fixada = fixadaPedida !== null && fila.some((f) => f.id === fixadaPedida) ? fixadaPedida : null;
  const filaRef = useRef(filaDaRegra);
  filaRef.current = filaDaRegra;
  const segurarRef = useRef(segurar || fixada !== null);
  segurarRef.current = segurar || fixada !== null;

  const passo = useCallback(() => {
    setExibicao((e) => {
      const n = proximaExibicao(filaRef.current, e, Date.now(), segurarRef.current);
      return n.id === e.id && n.desde === e.desde ? e : n;
    });
  }, []);
  useEffect(passo, [filaDaRegra, segurar, fixada, passo]);
  useEffect(() => {
    const win = raiz.current?.ownerDocument.defaultView ?? window;
    const id = win.setInterval(passo, 250);
    return () => win.clearInterval(id);
  }, [passo]);

  const idMostrado = fixada ?? exibicao.id;
  const indice = idMostrado === null ? -1 : fila.findIndex((f) => f.id === idMostrado);
  const fala = indice >= 0 ? fila[indice] : fila[fila.length - 1];
  const aoVivo = fixada === null;
  const atras = aoVivo || indice < 0 ? 0 : fila.length - 1 - indice;

  /* As que a pessoa viu crescer ao vivo: ficam na última linha. As outras (atrasadas, navegadas) paginam do começo. */
  const vistasAoVivo = useRef(new Set<string>());
  if (fala?.parcial && aoVivo) vistasAoVivo.current.add(fala.id);

  const navegacao = useRef<NavegacaoDaFaixa>({ aoVivo: true, atras: 0 });
  useEffect(() => {
    if (navegacao.current.aoVivo === aoVivo && navegacao.current.atras === atras) return;
    navegacao.current = { aoVivo, atras };
    aoMudarNavegacao?.(navegacao.current);
  }, [aoVivo, atras, aoMudarNavegacao]);

  useImperativeHandle(
    ref,
    () => ({
      navegar: (p) => {
        const lista = filaRef.current;
        if (lista.length === 0) return;
        const de = fixada ?? exibicao.id;
        const i =
          de === null
            ? lista.length - 1
            : Math.max(
                0,
                lista.findIndex((f) => f.id === de),
              );
        const j = Math.min(lista.length - 1, Math.max(0, i + p));
        if (j === lista.length - 1 && p > 0) {
          aoFixar(null);
          setExibicao({ id: lista[j].id, desde: Date.now() });
          return;
        }
        aoFixar(lista[j].id);
      },
      aoVivo: () => {
        aoFixar(null);
        const lista = filaRef.current;
        if (lista.length) setExibicao({ id: lista[lista.length - 1].id, desde: Date.now() });
      },
    }),
    [fixada, exibicao.id, aoFixar],
  );

  const paginar = !!fala && !fala.parcial && !vistasAoVivo.current.has(fala.id);
  const duracao = fala ? tempoDeLeitura(`${fala.original} ${fala.traducao}`) : 0;
  const cauda =
    fala?.parcial && fala.confirmado && fala.original.startsWith(fala.confirmado) ? fala.confirmado.length : -1;

  return (
    <div ref={raiz} className="le-faixa" style={{ ['--le-faixa' as string]: `${letra}px` }}>
      {!fala ? (
        <div className="le-faixa-vazia">{vazio}</div>
      ) : (
        <div className="le-faixa-falas" data-fala={fala.id}>
          {linhasDaFala(linhas, !!fala.traducao).map((qual) => {
            const original = qual === 'original';
            return (
              <LinhaDaFaixa
                key={qual}
                chave={`${fala.id}:${qual}`}
                paginar={paginar}
                segurar={segurar}
                duracao={duracao}
                lang={original ? fala.lang || undefined : undefined}
                classe={original ? 'le-faixa-o' : 'le-faixa-t'}
              >
                {original ? (
                  cauda >= 0 ? (
                    <>
                      <TextoComOcultas texto={fala.original.slice(0, cauda)} />
                      <span className="le-prov">
                        <TextoComOcultas texto={fala.original.slice(cauda)} />
                      </span>
                    </>
                  ) : (
                    <TextoComOcultas texto={fala.original} />
                  )
                ) : (
                  <TextoComOcultas texto={fala.traducao} />
                )}
              </LinhaDaFaixa>
            );
          })}
        </div>
      )}
    </div>
  );
});

export default FaixaDaLegenda;
