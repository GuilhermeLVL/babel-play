import { useEffect, useRef, useState } from 'react';

import { palavrasDaFala } from '../../core/sinal/palavrasDaFala';
import type { NomeDoDesenho } from './desenhos';
import { desenhoDaPalavra } from './palavras';

export interface ObjetoDaFala {
  nome: NomeDoDesenho;
  palavra: string;
  lang: string;
}
export interface FalaDeAgora {
  /** Muda quando começa outra fala. O texto de uma mesma fala pode crescer. */
  id: string;
  texto: string;
  lang: string;
}

/** Quanto um objeto fica formado: menos que isto a pessoa não chega a reconhecê-lo. */
const FICA_MS = 1900;
/** Quanto o desenho da frase anterior ainda fica depois que outra começa: o bastante para as partículas não darem um solavanco. */
const SAI_LOGO_MS = 500;
/** Em quanto tempo o objeto se forma, e a onda volta. */
export const FORMA_MS = 620;
/** A mesma palavra não volta logo em seguida (a fala parcial e a pronta trazem o mesmo texto). */
const REPOUSO_MS = 9000;
/** Uma fala que chega inteira de uma vez mostra só os primeiros objetos: o resto já passou. */
const NA_FILA = 4;
/** Letras por segundo de uma voz lendo em velocidade 1. */
const LETRAS_POR_S = 14.5;

/**
 * O OBJETO QUE ESTÁ SENDO DITO (protótipo "Frasy Sinal"): cada palavra com desenho vira o objeto dela e, entre uma e outra,
 * `null` (a onda volta). Na legenda a fala chega aos pedaços e cada palavra nova entra na fila; na narração
 * (`narrada`) o texto inteiro é conhecido e cada uma sai no instante em que a voz chega nela, pela velocidade.
 * `segurar`: a pessoa está com o ponteiro ou o foco no cartão da palavra, e ele não troca debaixo da mão dela.
 */
export function useObjetoDaFala(
  fala: FalaDeAgora | null,
  {
    narrada = false,
    velocidade = 1,
    segurar = false,
  }: { narrada?: boolean; velocidade?: number; segurar?: boolean } = {},
): ObjetoDaFala | null {
  const [agora, setAgora] = useState<ObjetoDaFala | null>(null);
  const seguro = useRef(segurar);
  seguro.current = segurar;
  const e = useRef({ id: '', lidas: 0, fila: [] as (ObjetoDaFala & { em: number })[], relogio: 0, desde: 0, a: false });
  const ditas = useRef(new Map<string, number>());

  const andar = useRef(() => {});
  andar.current = () => {
    const s = e.current;
    window.clearTimeout(s.relogio);
    const t = performance.now();
    const livre = s.desde + FICA_MS;
    /* Na narração o objeto que perdeu a vez não aparece atrasado. */
    if (narrada) while (s.fila[0] && Math.max(s.fila[0].em, s.a ? livre : 0) - s.fila[0].em > 1300) s.fila.shift();
    const proximo = s.fila[0];
    const em = proximo ? Math.max(proximo.em, s.a ? livre : 0) : Infinity;
    if (s.a && em > livre + 500) {
      s.relogio = window.setTimeout(
        () => {
          if (seguro.current) return void (s.relogio = window.setTimeout(andar.current, 400));
          s.a = false;
          setAgora(null);
          andar.current();
        },
        Math.max(0, livre - t),
      );
      return;
    }
    if (!proximo) return;
    s.relogio = window.setTimeout(
      () => {
        if (seguro.current) return void (s.relogio = window.setTimeout(andar.current, 400));
        s.fila.shift();
        s.a = true;
        s.desde = performance.now();
        setAgora({ nome: proximo.nome, palavra: proximo.palavra, lang: proximo.lang });
        andar.current();
      },
      Math.max(0, em - t),
    );
  };

  const { id = '', texto = '', lang = '' } = fala ?? {};
  useEffect(() => {
    const s = e.current;
    if (!id) {
      s.fila = [];
      s.id = '';
      andar.current();
      return;
    }
    if (id !== s.id) {
      s.id = id;
      s.lidas = 0;
      /* O desenho é da frase que está na tela: o que sobrou da anterior não aparece atrasado, e o que está à vista sai logo. */
      s.fila = [];
      if (!narrada) s.desde = Math.min(s.desde, performance.now() - FICA_MS + SAI_LOGO_MS);
    }
    const palavras = palavrasDaFala(texto, lang);
    const novas = palavras.slice(s.lidas);
    s.lidas = palavras.length;
    if (!novas.length) return;
    const comeco = performance.now();
    let vivo = true;
    void Promise.all(novas.map(async (p) => ({ p, nome: await desenhoDaPalavra(p.palavra, lang, texto) }))).then(
      (l) => {
        if (!vivo && narrada) return;
        const t = performance.now();
        const entram = l.flatMap(({ p, nome }) => {
          if (!nome || t - (ditas.current.get(nome) ?? -REPOUSO_MS) < REPOUSO_MS) return [];
          ditas.current.set(nome, t);
          const em = comeco + (narrada ? (p.inicio / LETRAS_POR_S / velocidade) * 1000 : 0);
          return [{ nome, palavra: p.palavra, lang, em }];
        });
        if (!entram.length) return;
        s.fila.push(...entram);
        if (!narrada) s.fila = s.fila.slice(0, NA_FILA);
        andar.current();
      },
    );
    return () => {
      vivo = false;
    };
  }, [id, texto, lang, narrada, velocidade]);
  useEffect(() => {
    const s = e.current;
    return () => window.clearTimeout(s.relogio);
  }, []);
  return agora;
}
