import { useCallback, useRef, useSyncExternalStore } from 'react';

/**
 * O ENCAIXE DA NAVEGAÇÃO (flag `navegacao_simples`): uma tela que é toda da tarefa (o leitor de livros) oferece um lugar
 * na PRÓPRIA barra para a busca, o sino e o avatar. Enquanto o lugar existe, o cabeçalho fino não desenha a faixa dele
 * em cima (os 64 px voltam para o texto) e põe os três botões ali, por portal: os painéis, o foco e o Esc continuam os
 * mesmos. A tela sai, o lugar some, e o cabeçalho volta. Com a flag desligada ninguém lê o lugar: ele fica vazio
 * (e o CSS o esconde com `:empty`).
 */
let encaixe: HTMLElement | null = null;
const ouvintes = new Set<() => void>();

function definir(el: HTMLElement | null) {
  if (encaixe === el) return;
  encaixe = el;
  for (const f of ouvintes) f();
}

function assinar(f: () => void): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

/**
 * O `ref` do lugar oferecido. Cada tela devolve só o lugar dela: na troca de uma tela por outra, o `null` da que sai
 * pode chegar depois do elemento da que entra.
 */
export function useOferecerEncaixe(): (el: HTMLElement | null) => void {
  const meu = useRef<HTMLElement | null>(null);
  return useCallback((el: HTMLElement | null) => {
    if (el) {
      meu.current = el;
      definir(el);
      return;
    }
    if (encaixe === meu.current) definir(null);
    meu.current = null;
  }, []);
}

/** O lugar oferecido agora (ou `null`, e o cabeçalho fica em cima, como sempre). */
export function useEncaixeDaNavegacao(): HTMLElement | null {
  return useSyncExternalStore(
    assinar,
    () => encaixe,
    () => null,
  );
}
