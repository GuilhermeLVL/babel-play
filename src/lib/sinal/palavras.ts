import { useEffect, useState } from 'react';

import type { DesenhoNaHora } from '../../core/sinal/desenhosNaHora';
import type { PalavraDaFala } from '../../core/sinal/palavrasDaFala';
import { noTom, numeroEscrito, separarTom, tomDoPar } from '../../core/sinal/palavrasNaHora';
import { emOutroSentido } from '../../core/sinal/sentidoDaPalavra';
import { baseLang } from '../languages';
import type { NomeDoDesenho } from './desenhos';

/**
 * O DESENHO DE UMA PALAVRA (openspec `visual-sinal`): do conjunto próprio do Frasy, em `public/sinal/desenhos/<n>.webp`. A
 * lista de cada idioma (`public/sinal/palavras/<idioma>.txt`: "número palavra palavra…" por linha) só é baixada quando uma
 * tela pede um desenho daquele idioma. No lugar do número pode vir um desenho feito na hora ("numero:37 thirty-seven",
 * "cor:d9292b red"); o que se escreve com espaço vai com hífen, e "~orange" só é cor junto de um tom ("light orange").
 * Palavra sem desenho devolve `null`, e a tela mostra a onda dela. Origem: `docs/FONTES.md`.
 */
/** O número do arquivo, ou o nome do que é feito na hora. */
export type Achado = number | DesenhoNaHora;
const COM_LISTA = new Set(['en', 'pt', 'es', 'fr', 'it', 'de', 'ja', 'ko', 'zh', 'ru']);
const listas = new Map<string, Promise<Map<string, Achado>>>();
const prontas = new Map<string, Map<string, Achado>>();

function lista(idioma: string): Promise<Map<string, Achado>> {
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
      return new Map<string, Achado>();
    });
  listas.set(idioma, nova);
  return nova;
}

export function lerLista(texto: string): Map<string, Achado> {
  const m = new Map<string, Achado>();
  for (const linha of texto.split('\n')) {
    const [n, ...palavras] = linha.split(' ');
    for (const p of palavras) if (p) m.set(p, /^\d+$/.test(n) ? Number(n) : (n as DesenhoNaHora));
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

const nomeDe = (a: Achado): NomeDoDesenho => (typeof a === 'number' ? `palavra:${a}` : a);
/** Tira a pontuação colada, sem mexer na maiúscula. */
const limpa = (p: string) => p.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '').replace(/['’]s$/, '');

/** O que são duas ou mais palavras numa ideia só: "thirty-seven", "trinta e sete", "light blue", "azul-claro", "hellblau". */
function composto(m: Map<string, Achado>, escrito: string): DesenhoNaHora | null {
  const partes = limpa(escrito)
    .toLocaleLowerCase()
    .split(/[\s-]+/);
  const inteiro = m.get(partes.join('-'));
  if (typeof inteiro === 'string') return inteiro;
  const cor = (p: string) => {
    const a = m.get(`~${p}`) ?? m.get(p);
    return typeof a === 'string' && a.startsWith('cor:') ? a : null;
  };
  const par = partes.length === 1 ? separarTom(partes[0]) : partes.length === 2 ? tomDoPar(partes[0], partes[1]) : null;
  const base = par && cor(par.cor);
  return par && base ? noTom(base, par.tom) : null;
}

const naLista = (m: Map<string, Achado>, palavra: string, idioma: string): NomeDoDesenho | null => {
  /* "March" e "May" são meses só com a maiúscula: a escrita exata vem antes ("march" é marchar). */
  const exata = m.get(limpa(palavra));
  if (exata !== undefined) return nomeDe(exata);
  for (const f of formasDaPalavra(palavra, idioma)) {
    const n = m.get(f);
    if (n !== undefined) return nomeDe(n);
  }
  return composto(m, palavra);
};

/** `frase` é onde a palavra foi dita: se ali ela tem outro sentido ("bank" do rio), não há desenho. */
export async function desenhoDaPalavra(palavra: string, idioma: string, frase?: string): Promise<NomeDoDesenho | null> {
  const l = baseLang(idioma);
  const escrito = palavra && numeroEscrito(palavra);
  if (escrito) return escrito;
  if (!palavra || !COM_LISTA.has(l) || emOutroSentido(palavra, frase, l)) return null;
  return naLista(await lista(l), palavra, l);
}

/** Quantas palavras seguidas podem ser uma ideia só ("noventa e nove", "quatre-vingt-dix-neuf"). */
const SEGUIDAS = /^[\p{L}\p{M}]+(?:[ -][\p{L}\p{M}]+){1,3}/u;

/**
 * O DESENHO DE CADA PALAVRA DE UMA FALA, na ordem. O que é uma ideia só sai uma vez e inteiro: "thirty-seven" é 37, e não 30 e
 * depois 7; "light blue" é um azul claro.
 */
export async function desenhosDaFala(
  palavras: readonly PalavraDaFala[],
  idioma: string,
  texto: string,
): Promise<(PalavraDaFala & { nome: NomeDoDesenho | null })[]> {
  const l = baseLang(idioma);
  const m = COM_LISTA.has(l) ? await lista(l) : null;
  const saem: (PalavraDaFala & { nome: NomeDoDesenho | null })[] = [];
  let ate = 0;
  for (const p of palavras) {
    if (p.inicio < ate) continue;
    let junto = m && SEGUIDAS.exec(texto.slice(p.inicio))?.[0];
    let nome: NomeDoDesenho | null = null;
    while (m && junto && !(nome = composto(m, junto)))
      junto = /[ -]/.test(junto) ? junto.replace(/[ -][^ -]+$/, '') : null;
    if (nome && junto && /[ -]/.test(junto)) {
      ate = p.inicio + junto.length;
      saem.push({ palavra: junto, inicio: p.inicio, nome });
    } else saem.push({ ...p, nome: await desenhoDaPalavra(p.palavra, idioma, texto) });
  }
  return saem;
}

/** O mesmo que `desenhoDaPalavra`, para uma peça de tela: `undefined` enquanto a lista não chegou. */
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
  const escrito = palavra && numeroEscrito(palavra);
  if (escrito) return escrito;
  if (!palavra || !COM_LISTA.has(l) || emOutroSentido(palavra, frase, l)) return null;
  if (!jaTem) return veio ? null : undefined;
  return naLista(jaTem, palavra, l);
}
