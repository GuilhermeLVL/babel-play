import React, { type RefObject, useMemo, useState } from 'react';

import type { TrechoDaHistoria } from '../../../../core/historia/tipos';
import type { AlvoNaTela } from '../../../../lib/historia/palco';
import { t } from '../../../../lib/i18n';

/** Onde as palavras flutuam, em % da janela: longe umas das outras e acima do texto. */
const LUGARES = [
  [19, 44],
  [50, 22],
  [81, 38],
];

/**
 * A INTERAÇÃO OPCIONAL de alguns trechos: tocar no desenho certo, ou pescar a palavra certa entre as que flutuam. Fica
 * na cor de destaque (é o que diz "isto se toca") e nunca segura a história: sem resposta, ela segue sozinha.
 */
export default function InteracaoDoTrecho({
  trecho,
  alvos,
  aoAcertar,
}: {
  trecho: TrechoDaHistoria;
  /** Os botões dos desenhos, que o palco move a cada quadro (`moverAlvos`). */
  alvos: RefObject<(HTMLButtonElement | null)[]>;
  aoAcertar: (x: number, y: number) => void;
}) {
  const q = trecho.interacao;
  const [certo, setCerto] = useState<number | null>(null);
  const [errados, setErrados] = useState<number[]>([]);
  const opcoes = useMemo(() => {
    if (q?.tipo !== 'pescar') return [];
    return q.opcoes
      .map((texto, i) => ({ texto, certa: i === 0, sorte: Math.random() }))
      .sort((a, b) => a.sorte - b.sorte);
  }, [q]);
  if (!q) return null;

  const responder = (e: React.MouseEvent<HTMLButtonElement>, i: number, acertou: boolean) => {
    if (certo !== null) return;
    if (!acertou) {
      setErrados((l) => [...l, i]);
      return;
    }
    setCerto(i);
    const r = e.currentTarget.getBoundingClientRect();
    aoAcertar(r.left + r.width / 2, r.top + r.height / 2);
  };
  const classe = (base: string, i: number) =>
    [base, certo === i && 'ganhou', certo !== null && certo !== i && 'fora', errados.includes(i) && 'errou']
      .filter(Boolean)
      .join(' ');

  return (
    <>
      <p className={certo !== null ? 'hq-desafio ok' : 'hq-desafio'} role="status">
        {certo !== null
          ? q.tipo === 'pescar'
            ? t('Isso! {palavra} é {traducao}.', { palavra: q.opcoes[0], traducao: q.pt })
            : t('Isso!')
          : q.tipo === 'pescar'
            ? t('Pesque a palavra: {palavra}', { palavra: q.pt })
            : t('Toque no desenho: {palavra}', { palavra: q.pt })}
      </p>
      <div className="hq-jogaveis">
        {q.tipo === 'tocar'
          ? trecho.desenhos?.map((d, i) => (
              <button
                key={d.d}
                ref={(el) => {
                  alvos.current[i] = el;
                }}
                type="button"
                className={classe('hq-alvo', i)}
                aria-label={t('Desenho {n}', { n: i + 1 })}
                disabled={errados.includes(i)}
                onClick={(e) => responder(e, i, d.d === q.d)}
              />
            ))
          : opcoes.map((o, i) => (
              <button
                key={o.texto}
                type="button"
                lang="en"
                className={classe('hq-peixe', i)}
                style={{ left: `${LUGARES[i][0]}%`, top: `${LUGARES[i][1]}%`, animationDelay: `${-i * 1.9}s` }}
                disabled={errados.includes(i)}
                onClick={(e) => responder(e, i, o.certa)}
              >
                {o.texto}
              </button>
            ))}
      </div>
    </>
  );
}

/** Leva os anéis dos desenhos para onde as partículas estão agora (sem passar pelo React: é a cada quadro). */
export function moverAlvos(botoes: (HTMLButtonElement | null)[], alvos: AlvoNaTela[]): void {
  alvos.forEach((a, i) => {
    const b = botoes[i];
    if (!b) return;
    b.style.left = `${a.x * 100}%`;
    b.style.top = `${a.y * 100}%`;
    b.style.width = `${a.lado * 100}%`;
    b.toggleAttribute('data-visivel', a.visivel);
  });
}
