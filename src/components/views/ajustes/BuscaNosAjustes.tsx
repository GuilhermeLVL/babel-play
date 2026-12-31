import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import { t } from '../../../lib/i18n';
import { movimentoReduzido } from '../../../lib/movimento/reduzido';
import { type AjusteAchavel, procurarAjuste } from './indiceDosAjustes';
import type { AbaDoQuest } from './quest/AbasDoQuest';

/** Rola até a linha do ajuste e a acende por um instante. A aba acabou de abrir, e parte dela chega sob demanda: tenta por 2 s. */
function mostrarAjuste(rotulo: string, ate = performance.now() + 2000): void {
  const nome = t(rotulo);
  const titulo = [...document.querySelectorAll<HTMLElement>('.q-aju-painel :is(b, h2, h3)')].find(
    (e) => e.textContent?.trim() === nome,
  );
  if (!titulo) {
    if (performance.now() < ate) requestAnimationFrame(() => mostrarAjuste(rotulo, ate));
    return;
  }
  const linha = titulo.closest<HTMLElement>('.q-ajuste, .q-secao') ?? titulo;
  linha.scrollIntoView({ block: 'center', behavior: movimentoReduzido() ? 'auto' : 'smooth' });
  linha.dataset.achado = '';
  window.setTimeout(() => delete linha.dataset.achado, 2400);
  linha.querySelector<HTMLElement>('button, input, select')?.focus({ preventScroll: true });
}

/** A BUSCA DOS AJUSTES: digita "voz", "letra" ou "senha" e cai na linha certa, sem procurar em qual aba ela mora. */
export default function BuscaNosAjustes({
  abas,
  aoAbrir,
}: {
  abas: readonly AbaDoQuest[];
  aoAbrir: (aba: string) => void;
}) {
  const [texto, setTexto] = useState('');
  const ids = useMemo(() => new Set(abas.map((a) => a.id)), [abas]);
  const achados = useMemo(() => procurarAjuste(texto, t, ids), [texto, ids]);
  const nomeDaAba = (id: string) => abas.find((a) => a.id === id)?.rotulo;
  const abrir = (a: AjusteAchavel) => {
    setTexto('');
    aoAbrir(a.aba);
    requestAnimationFrame(() => mostrarAjuste(a.rotulo));
  };
  return (
    <div className="q-aju-busca" role="search">
      <label>
        <Search aria-hidden />
        <input
          type="search"
          autoComplete="off"
          placeholder={t('Buscar um ajuste')}
          aria-label={t('Buscar um ajuste')}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && achados[0]) abrir(achados[0]);
            if (e.key === 'Escape' && texto) {
              e.stopPropagation();
              setTexto('');
            }
          }}
          data-testid="busca-nos-ajustes"
        />
      </label>
      {texto.trim() && (
        <ul aria-live="polite">
          {achados.map((a) => (
            <li key={a.rotulo}>
              <button type="button" onClick={() => abrir(a)}>
                <b>{t(a.rotulo)}</b>
                <small>{nomeDaAba(a.aba)}</small>
              </button>
            </li>
          ))}
          {!achados.length && <li className="q-aju-nada">{t('Nenhum ajuste com esse nome.')}</li>}
        </ul>
      )}
    </div>
  );
}
