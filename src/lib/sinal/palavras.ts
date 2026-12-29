import { useEffect, useState } from 'react';

import { emOutroSentido } from '../../core/sinal/sentidoDaPalavra';
import { baseLang } from '../languages';
import type { NomeDoDesenho } from './desenhos';

/**
 * O DESENHO DE UMA PALAVRA (openspec `visual-sinal`): do conjunto próprio do Frasy, em `public/sinal/desenhos/<n>.webp`. A
 * lista de cada idioma (`public/sinal/palavras/<idioma>.txt`: "número palavra palavra…" por linha) só é baixada quando uma
 * tela pede um desenho daquele idioma. Palavra sem desenho devolve `null`, e a tela mostra a onda dela. Origem: `docs/FONTES.md`.
 */
const COM_LISTA = new Set(['en', 'pt', 'es', 'fr', 'it', 'de', 'ja', 'ko', 'zh', 'ru']);
const listas = new Map<string, Promise<Map<string, number>>>();
const prontas = new Map<string, Map<string, number>>();

function lista(idioma: string): Promise<Map<string, number>> {
  const pedida = listas.get(idioma);
  if (pedida) return pedida;
  const nova = fetch(`${import.meta.env.BASE_URL}sinal/palavras/${idioma}.txt`)
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`sinal: palavras ${idioma} (${r.status})`))))
    .then((texto) => {
      const m = lerLista(texto);
      prontas.set(idioma, m);
      return m;
    })
    .catch(() => {
      listas.delete(idioma);
      return new Map<string, number>();
    });
  listas.set(idioma, nova);
  return nova;
}

export function lerLista(texto: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const linha of texto.split('\n')) {
    const [n, ...palavras] = linha.split(' ');
    for (const p of palavras) if (p) m.set(p, Number(n));
  }
  return m;
}

/** As formas a tentar, da escrita à mais simples (plurais e tempos regulares do inglês e das línguas latinas). */
export function formasDaPalavra(palavra: string, idioma: string): string[] {
  const p = palavra
    .toLocaleLowerCase()
    .trim()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '')
    .replace(/['’]s$/, '');
  const f = [p];
  if (idioma === 'en') {
    f.push(p.replace(/ies$/, 'y'), p.replace(/s$/, ''), p.replace(/es$/, ''), p.replace(/ied$/, 'y'));
    f.push(p.replace(/ed$/, ''), p.replace(/d$/, ''), p.replace(/([^aeiou])\1(ed|ing)$/, '$1'));
    f.push(p.replace(/ing$/, ''), p.replace(/ing$/, 'e'));
  } else if (idioma === 'pt' || idioma === 'es') {
    f.push(p.replace(/s$/, ''), p.replace(/es$/, ''), p.replace(/ns$/, 'm'), p.replace(/ões$/, 'ão'));
  } else if (idioma === 'fr' || idioma === 'it') f.push(p.replace(/^\p{L}{1,5}['’]/u, ''), p.replace(/s$/, ''));
  return [...new Set(f)].filter((x) => x.length > 1 || !/^\p{Script=Latin}$/u.test(x));
}

const naLista = (m: Map<string, number>, palavra: string, idioma: string): NomeDoDesenho | null => {
  /* "March" e "May" são meses só com a maiúscula: a escrita exata vem antes ("march" é marchar). */
  const exata = m.get(palavra.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '').replace(/['’]s$/, ''));
  if (exata !== undefined) return `palavra:${exata}`;
  for (const f of formasDaPalavra(palavra, idioma)) {
    const n = m.get(f);
    if (n !== undefined) return `palavra:${n}`;
  }
  return null;
};

/** `frase` é onde a palavra foi dita: se ali ela tem outro sentido ("bank" do rio), não há desenho. */
export async function desenhoDaPalavra(palavra: string, idioma: string, frase?: string): Promise<NomeDoDesenho | null> {
  const l = baseLang(idioma);
  if (!palavra || !COM_LISTA.has(l) || emOutroSentido(palavra, frase, l)) return null;
  return naLista(await lista(l), palavra, l);
}

/** O mesmo, para uma peça de tela: `undefined` enquanto a lista não chegou. */
export function useDesenhoDaPalavra(
  palavra: string | undefined,
  idioma: string,
  frase?: string,
): NomeDoDesenho | null | undefined {
  const l = baseLang(idioma);
  const jaTem = prontas.get(l);
  const [veio, setVeio] = useState(0);
  const falta = !!palavra && COM_LISTA.has(l) && !jaTem;
  useEffect(() => {
    if (!falta) return;
    let vivo = true;
    void lista(l).then(() => vivo && setVeio((n) => n + 1));
    return () => {
      vivo = false;
    };
  }, [falta, l]);
  if (!palavra || !COM_LISTA.has(l) || emOutroSentido(palavra, frase, l)) return null;
  if (!jaTem) return veio ? null : undefined;
  return naLista(jaTem, palavra, l);
}
