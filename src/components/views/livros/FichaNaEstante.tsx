import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

import { t } from '../../../lib/i18n';
import { abrirPeca } from '../../../lib/movimento/superficie';

/**
 * A FICHA DO LIVRO POR CIMA DA ESTANTE (desenho do Sinal): ao lado das capas no computador, a tela toda no celular. A estante
 * continua montada atrás, com a prateleira, a busca e a página como estavam. Fecha no X, no Esc e tocando fora; o "voltar" do
 * navegador também fecha, porque a ficha tem endereço (`/livros/<id>`).
 */
export default function FichaNaEstante({ aoFechar, children }: { aoFechar: () => void; children: ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null);
  const veu = useRef<HTMLDivElement>(null);
  const fechar = useRef(aoFechar);
  useEffect(() => {
    fechar.current = aoFechar;
  });
  /* A gaveta corre inteira, opaca: antes ela esmaecia no lugar e o texto dela se misturava com as capas de trás. */
  useLayoutEffect(
    () =>
      caixa.current
        ? abrirPeca(caixa.current, { jeito: 'gaveta', chave: 'ficha-do-livro', veu: veu.current })
        : undefined,
    [],
  );
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    caixa.current?.focus({ preventScroll: true });
    const tecla = (e: KeyboardEvent) => {
      /* O que abriu por cima dela (trocar a capa, a história) fecha primeiro. */
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const abertos = document.querySelectorAll('dialog[open], [role="dialog"]:not([inert], [inert] *)');
      if ([...abertos].some((d) => d !== caixa.current)) return;
      fechar.current();
    };
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('keydown', tecla);
      antes?.focus?.({ preventScroll: true });
    };
  }, []);
  /* No `body`: a área da tela tem medida e recorte próprios, e o cabeçalho ficaria por cima. */
  return createPortal(
    <div ref={veu} className="st-ficha-fundo" onClick={(e) => e.target === e.currentTarget && aoFechar()}>
      <div
        ref={caixa}
        className="st-ficha"
        role="dialog"
        aria-modal="true"
        aria-label={t('Sobre o livro')}
        tabIndex={-1}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
