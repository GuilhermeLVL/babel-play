import React, { Suspense, useState } from 'react';

import { assuntoDoLivro } from '../../../core/livros/assuntoDoLivro';
import type { LivroDoCatalogo } from '../../../core/livros/tipos';
import { FLAG_LIVRO_EM_HISTORIA } from '../../../core/planos';
import { useFlag } from '../../../lib/flags';
import { capitulosDaHistoria } from '../../../lib/historia/pacotes';
import { t } from '../../../lib/i18n';
import { useLangConfig } from '../../../lib/langConfig';
import { direcaoDoTexto } from '../../../lib/languages';
import { lazyComRecarga } from '../../../lib/lazyComRecarga';
import { desenhoDoAssunto } from '../../../lib/sinal/desenhos';
import CenaSinal from '../../sinal/CenaSinal';
import { autoresDe, rotuloDoTempo } from '../livros/CartaoDoLivro';

const HistoriaDoLivro = lazyComRecarga(() => import('../livros/historia/HistoriaDoLivro'));

/** O LIVRO EM VISTA no desenho do Sinal (flag `visual_sinal`): o desenho dele em partículas, do que se trata e o "Ler". */
export default function LivroNaVitrine({
  livro,
  aoLer,
  aoVerMais,
}: {
  livro: LivroDoCatalogo;
  aoLer: () => void;
  aoVerMais: () => void;
}) {
  const { mine } = useLangConfig();
  const comHistoria = useFlag(FLAG_LIVRO_EM_HISTORIA);
  const historia = comHistoria ? capitulosDaHistoria(livro.id, mine) : null;
  const [vendo, setVendo] = useState(false);
  return (
    <aside className="s-vitrine" aria-label={t('Livro em vista')} data-testid="livro-em-vista">
      <CenaSinal
        className="s-cena-da-vitrine"
        cena={{ tipo: 'desenho', nome: desenhoDoAssunto(assuntoDoLivro(livro)) }}
      />
      <h2 lang={livro.idioma} dir={direcaoDoTexto(livro.idioma)}>
        {livro.titulo}
      </h2>
      <p className="s-vitrine-como">
        {[autoresDe(livro), livro.nivel, rotuloDoTempo(livro.minutosEstimados)].filter(Boolean).join(' · ')}
      </p>
      {livro.resumo && (
        <p className="s-resumo" lang={livro.idioma} dir={direcaoDoTexto(livro.idioma)}>
          {livro.resumo}
        </p>
      )}
      <div className="s-vitrine-acoes">
        <button type="button" className="q-ctl pri" onClick={aoLer} data-testid="ler-da-vitrine">
          {t('Ler')}
        </button>
        {historia && (
          <button type="button" className="q-ctl" onClick={() => setVendo(true)}>
            {t('Ver a história')}
          </button>
        )}
        <button type="button" className="s-link" onClick={aoVerMais}>
          {t('Sobre o livro')}
        </button>
      </div>
      {historia && vendo && (
        <Suspense fallback={null}>
          <HistoriaDoLivro
            livroId={livro.id}
            capitulos={historia}
            aoFechar={() => setVendo(false)}
            aoLer={() => {
              setVendo(false);
              aoLer();
            }}
          />
        </Suspense>
      )}
    </aside>
  );
}
