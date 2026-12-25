import React, { type ReactNode, useEffect, useState } from 'react';

import { t } from '../../../lib/i18n';
import { movimentoReduzido } from '../../../lib/movimento/reduzido';
import type { AgeProfileType } from '../../../lib/profile';
import type { CenaDoSinal } from '../../../lib/sinal/cenas';
import PortaSinal from './PortaSinal';

export type PassoDaChegada = 'welcome' | 'idioma' | 'perfil' | 'laco' | 'permissoes' | 'privacidade';

/** O primeiro oi no idioma escolhido, escrito pelas partículas. */
const OI: Record<string, string> = {
  en: 'hello',
  es: 'hola',
  fr: 'bonjour',
  de: 'hallo',
  it: 'ciao',
  ja: 'こんにちは',
  pt: 'olá',
};
const DO_PERFIL: Record<AgeProfileType, CenaDoSinal> = {
  kids: { tipo: 'objeto', nome: 'controle' },
  pro: { tipo: 'objeto', nome: 'notebook' },
  senior: { tipo: 'objeto', nome: 'livro' },
};
/** Uma cena por parte do laço: ouvir, traduzir, analisar, estudar. */
const DO_LACO: CenaDoSinal[] = [
  { tipo: 'objeto', nome: 'fone' },
  { tipo: 'objeto', nome: 'baloes' },
  { tipo: 'objeto', nome: 'lupa' },
  { tipo: 'objeto', nome: 'controle' },
];

/** As quatro partes acendem uma vez, em ordem; apontar para uma mostra a dela. */
function useLaco(ligado: boolean) {
  const [parte, setParte] = useState(0);
  const [solto, setSolto] = useState(true);
  useEffect(() => {
    if (!ligado || !solto || parte >= DO_LACO.length - 1 || movimentoReduzido()) return;
    const id = window.setTimeout(() => setParte((n) => n + 1), 2600);
    return () => window.clearTimeout(id);
  }, [ligado, solto, parte]);
  const apontar = (n: number) => {
    setSolto(false);
    setParte(n);
  };
  return { parte, apontar };
}

/**
 * OS PRIMEIROS PASSOS NO SINAL: os mesmos seis passos de `Onboarding` (que segue dono do estado, das gravações e da
 * permissão do microfone), na casca da porta. A cena acompanha a escolha: o oi no idioma tocado, o objeto do jeito de usar,
 * o microfone que vira um anel cheio quando é liberado.
 */
export default function PrimeirosPassosSinal({
  passo,
  n,
  total,
  titulo,
  desc,
  idioma,
  perfil,
  micLiberado,
  laco,
  children,
  pe,
}: {
  passo: PassoDaChegada;
  n: number;
  total: number;
  titulo: string;
  desc: string;
  idioma: string;
  perfil: AgeProfileType;
  micLiberado: boolean;
  laco: [titulo: string, desc: string][];
  /** O que o passo pede (escolhas, permissão, exceções da privacidade). */
  children: ReactNode;
  pe: ReactNode;
}) {
  const { parte, apontar } = useLaco(passo === 'laco');
  const cena: CenaDoSinal =
    passo === 'welcome'
      ? { tipo: 'texto', texto: 'Frasy' }
      : passo === 'idioma'
        ? { tipo: 'texto', texto: OI[idioma] ?? 'hello' }
        : passo === 'perfil'
          ? DO_PERFIL[perfil]
          : passo === 'laco'
            ? DO_LACO[parte]
            : passo === 'permissoes'
              ? micLiberado
                ? { tipo: 'medida', fracao: 1, texto: 'ok' }
                : { tipo: 'objeto', nome: 'microfone' }
              : { tipo: 'objeto', nome: 'casa' };
  return (
    <PortaSinal cena={cena} testId="primeiros-passos-do-sinal">
      <section className="sp-passo" key={passo} aria-labelledby="sp-titulo">
        <p className="sp-conta" aria-label={t('Etapa {n} de {total}', { n, total })}>
          {t('{n} de {total}', { n, total })}
        </p>
        <h1 id="sp-titulo">{passo === 'welcome' ? t('Bem-vindo ao Frasy') : titulo}</h1>
        {desc && <p className="sp-desc">{desc}</p>}
        {passo === 'laco' ? (
          <ol className="sp-laco">
            {laco.map(([nome, oque], k) => (
              <li key={nome} data-agora={k === parte || undefined} onPointerEnter={() => apontar(k)}>
                <b>{nome}</b>
                <span>{oque}</span>
              </li>
            ))}
          </ol>
        ) : (
          children
        )}
      </section>
      <div className="sp-pe">{pe}</div>
    </PortaSinal>
  );
}
