import '../../../styles/sinalApp.css';
import '../../../styles/sinalTemas.css';
import '../../../styles/sinalTelas.css';
import '../../../styles/sinalPorta.css';

import React, { type ReactNode, Suspense, useEffect, useState } from 'react';

import { t } from '../../../lib/i18n';
import { lazyComRecarga } from '../../../lib/lazyComRecarga';
import { movimentoReduzido } from '../../../lib/movimento/reduzido';
import type { CenaDoSinal } from '../../../lib/sinal/cenas';
import CenaSinal from '../../sinal/CenaSinal';

const PalcoSinal = lazyComRecarga(() => import('../../sinal/PalcoSinal'));

/** O que o app faz, nas mesmas frases da vitrine de antes: as partículas mostram e a frase diz. */
const MOMENTOS: { nome: string; frase: string; cena: CenaDoSinal }[] = [
  { nome: 'Ouça', frase: 'A legenda acompanha quem fala.', cena: { tipo: 'objeto', nome: 'fone' } },
  { nome: 'Guarde', frase: 'Toque na palavra e ela fica com você.', cena: { tipo: 'texto', texto: 'island' } },
  { nome: 'Jogue', frase: 'Revise brincando.', cena: { tipo: 'objeto', nome: 'controle' } },
  { nome: 'Leia', frase: 'Livros no seu nível.', cena: { tipo: 'objeto', nome: 'livro' } },
];
const FICA_MS = 5200;

/** Os quatro momentos: dão uma volta sozinhos e param no primeiro. Quem escolhe um fica nele. */
function useMomentos(ligado: boolean) {
  const [qual, setQual] = useState(0);
  const [parou, setParou] = useState(false);
  useEffect(() => {
    if (!ligado || parou || movimentoReduzido()) return;
    const id = window.setTimeout(() => {
      const proximo = (qual + 1) % MOMENTOS.length;
      setQual(proximo);
      if (proximo === 0) setParou(true);
    }, FICA_MS);
    return () => window.clearTimeout(id);
  }, [ligado, parou, qual]);
  const escolher = (i: number) => {
    setParou(true);
    setQual(i);
  };
  return { qual, escolher };
}

/**
 * ANTES DO APP, NO DESENHO DO SINAL (flag `visual_sinal`): entrar, criar conta, recuperar e redefinir a senha, o segundo
 * fator, a idade, o aceite do responsável e os primeiros passos. O palco de um lado, o que a tela pede do outro; no
 * celular, o palco em cima. Só apresentação: os formulários são os de sempre (`.qen-*`), vestidos por `sinalPorta.css`.
 *
 * O app ainda não montou, então o palco de partículas é desta casca.
 */
export default function PortaSinal({
  cena,
  frase,
  testId,
  children,
}: {
  /** Sem cena, os quatro momentos do app se revezam (entrar e criar conta). */
  cena?: CenaDoSinal;
  /** O que se lê embaixo da cena, já traduzido. */
  frase?: ReactNode;
  testId: string;
  children: ReactNode;
}) {
  const momentos = !cena;
  const { qual, escolher } = useMomentos(momentos);
  const agora = MOMENTOS[qual];
  return (
    <div className="st st-porta" data-testid={testId}>
      <Suspense fallback={null}>
        <PalcoSinal movimento={movimentoReduzido() ? 'parado' : 'cheio'} />
      </Suspense>
      <aside className="sp-palco">
        <p className="sp-marca">Frasy</p>
        <CenaSinal cena={cena ?? agora.cena} className="sp-cena" />
        <div className="sp-frase">
          <p key={momentos ? qual : 'fixa'}>{momentos ? t(agora.frase) : frase}</p>
          {momentos && (
            <div className="sp-momentos" role="group" aria-label={t('O Frasy por dentro')}>
              {MOMENTOS.map((m, i) => (
                <button
                  key={m.nome}
                  type="button"
                  className="st-lk"
                  aria-pressed={i === qual}
                  onClick={() => escolher(i)}
                >
                  {t(m.nome)}
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>
      <main className="sp-miolo">
        <div className="sp-caixa">{children}</div>
      </main>
    </div>
  );
}
