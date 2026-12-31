import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { palavrasDaFala } from '../../core/sinal/palavrasDaFala';
import type { NomeDoDesenho } from './desenhos';
import { desenhosDaFala } from './palavras';

export interface PassoDaFrase {
  palavra: string;
  inicio: number;
  nome: NomeDoDesenho;
}
/** Quantas imagens contam uma frase: mais que isto cansa, e a frase seguinte já chegou. */
const NO_MAXIMO = 8;
/** Quanto cada imagem fica: o tempo de as partículas a formarem e de a pessoa a ligar à palavra. */
export const FICA_MS = 1500;

/**
 * A FRASE EM IMAGENS: as palavras dela que têm desenho, na ordem em que são ditas, mostradas uma de cada vez. `passo` é o que está à vista (`null` =
 * parada). Quem chama desenha; aqui só o ritmo.
 */
export function useFraseEmImagens(frase: { id: string; texto: string; lang: string } | null) {
  const [passos, setPassos] = useState<{ id: string; lista: PassoDaFrase[] } | null>(null);
  const [i, setI] = useState<number | null>(null);
  const [tocando, setTocando] = useState(false);
  const pedida = useRef<string | null>(null);
  const { id = '', texto = '', lang = '' } = frase ?? {};
  useEffect(() => {
    setI(null);
    setTocando(false);
    if (!id) return setPassos(null);
    let vivo = true;
    void desenhosDaFala(palavrasDaFala(texto, lang), lang, texto).then((l) => {
      if (!vivo) return;
      const vistas = new Set<string>();
      const lista = l
        .filter((p): p is typeof p & PassoDaFrase => !!p.nome && !vistas.has(p.nome) && !!vistas.add(p.nome))
        .slice(0, NO_MAXIMO);
      setPassos({ id, lista });
      if (pedida.current === id && lista.length) {
        setI(0);
        setTocando(true);
      }
      pedida.current = null;
    });
    return () => {
      vivo = false;
    };
  }, [id, texto, lang]);
  const lista = useMemo(() => (passos?.id === id ? passos.lista : []), [passos, id]);
  useEffect(() => {
    if (!tocando || i === null) return;
    const relogio = setTimeout(() => {
      if (i + 1 < lista.length) setI(i + 1);
      else setTocando(false); /* a última fica à vista: é a pessoa quem fecha */
    }, FICA_MS);
    return () => clearTimeout(relogio);
  }, [tocando, i, lista.length]);

  return {
    /** `null` = ainda procurando. */
    passos: passos?.id === id ? lista : null,
    i,
    passo: i === null ? undefined : lista[i],
    tocando,
    /** Do começo. Com a lista ainda chegando, toca assim que ela chegar. */
    tocar: useCallback(
      (quem = id) => {
        if (quem !== id || passos?.id !== id) return void (pedida.current = quem);
        if (!lista.length) return;
        setI(0);
        setTocando(true);
      },
      [id, passos?.id, lista.length],
    ),
    ir: useCallback((n: number | null) => {
      setTocando(false);
      setI(n);
    }, []),
    parar: useCallback(() => setTocando(false), []),
  };
}

/** A tradução da palavra que está à vista. Consulta uma vez por palavra; `''` enquanto não chega ou quando não há. */
export function useGlosaDoPasso(
  palavra: string | undefined,
  frase: string,
  lang: string | undefined,
  consultar?: (palavra: string, frase: string, lang?: string) => Promise<{ traducao: string }>,
  sabida?: string,
): string {
  const [achada, setAchada] = useState<{ palavra: string; glosa: string } | null>(null);
  useEffect(() => {
    if (!palavra || sabida || !consultar) return;
    let vivo = true;
    consultar(palavra, frase, lang).then(
      (g) => vivo && setAchada({ palavra, glosa: g.traducao || '' }),
      () => undefined,
    );
    return () => {
      vivo = false;
    };
  }, [palavra, frase, lang, consultar, sabida]);
  return sabida || (achada?.palavra === palavra ? (achada?.glosa ?? '') : '');
}
