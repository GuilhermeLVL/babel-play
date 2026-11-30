import { useEffect, useState } from 'react';

import type { LadoDoFalante } from '../../core/voz/vozPorFalante';
import { t } from '../../lib/i18n';
import type { VozesDoInterprete } from '../../lib/voz/vozesDoInterprete';

/** Quem fala e em que idioma a tradução do que essa pessoa diz é lida. */
export interface FalanteDaConversa {
  lado: LadoDoFalante;
  /** "o que você diz", "o que a outra pessoa diz". */
  quem: string;
  /** O idioma (BCP-47) em que a tradução da fala dessa pessoa é lida. */
  idiomaDaLeitura: string;
}

const AUTOMATICA = '@automatica';
const DE_SEMPRE = '@de-sempre';

/**
 * A VOZ DE CADA PESSOA DA CONVERSA (openspec `interprete-vozes-por-falante`, 2.3): atrás da flag
 * `interprete_voz_por_falante`, a folha das vozes ganha, por pessoa, a escolha de uma voz pronta da nuvem. O app estima o
 * tom da fala só como DICA e diz "voz aproximada"; a escolha manual diz "voz escolhida". Nunca afirma o gênero de ninguém.
 * Sem vozes no catálogo do idioma (ou sem a voz natural no plano), a seção nem aparece.
 */
export default function VozDoFalante({
  vozes,
  falantes,
}: {
  vozes: VozesDoInterprete;
  falantes: readonly FalanteDaConversa[];
}) {
  const [, atualizar] = useState(0);
  useEffect(() => vozes.aoMudar(() => atualizar((n) => n + 1)), [vozes]);
  const comEscolha = falantes.filter((f) => vozes.haEscolha(f.idiomaDaLeitura));
  if (!vozes.ativo() || comEscolha.length === 0) return null;

  return (
    <section className="voz-lado" data-testid="voz-por-falante">
      <span className="q-rotulo">{t('Voz de cada pessoa')}</span>
      <p className="pj-como-ajudas">
        {t(
          'O app tenta usar uma voz parecida com o tom de quem fala. É só uma estimativa, feita aqui no aparelho, e você pode trocar.',
        )}
      </p>
      <label className="voz-sempre-igual">
        <input
          type="checkbox"
          checked={vozes.sempreAMesma()}
          onChange={(e) => vozes.definirSempreAMesma(e.target.checked)}
        />
        <span>{t('Sempre a mesma voz')}</span>
      </label>
      {!vozes.sempreAMesma() &&
        comEscolha.map((f) => {
          const atual = vozes.vozDoLado(f.lado, f.idiomaDaLeitura);
          const valor = atual.rotulo === 'escolhida' ? (atual.voz?.id ?? DE_SEMPRE) : AUTOMATICA;
          return (
            <div key={f.lado} className="voz-falante" data-voz-falante={f.lado}>
              <label>
                <span className="q-rotulo">{t('Voz para {quem}', { quem: f.quem })}</span>
                <select
                  value={valor}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === AUTOMATICA) vozes.usarAutomatica(f.lado);
                    else vozes.escolher(f.lado, v === DE_SEMPRE ? null : v);
                  }}
                >
                  <option value={AUTOMATICA}>{t('Parecida com quem fala (automática)')}</option>
                  <option value={DE_SEMPRE}>{t('A voz de sempre')}</option>
                  {vozes.catalogo(f.idiomaDaLeitura).map((v) => (
                    <option key={`${v.motor}:${v.id}`} value={v.id}>
                      {v.nome} · {v.genero === 'feminina' ? t('voz feminina') : t('voz masculina')}
                    </option>
                  ))}
                </select>
              </label>
              <p className="pj-como-ajudas" data-testid="voz-rotulo" aria-live="polite">
                {atual.rotulo === 'aproximada' && t('Voz aproximada: {nome}.', { nome: atual.voz?.nome ?? '' })}
                {atual.rotulo === 'escolhida' && t('Voz escolhida: {nome}.', { nome: atual.voz?.nome ?? '' })}
                {atual.rotulo === 'sem-parecida' && t('Não há voz parecida neste idioma; a voz de sempre lê.')}
                {atual.rotulo === 'padrao' &&
                  t('A voz de sempre lê. A parecida entra depois de alguns segundos de fala.')}
              </p>
            </div>
          );
        })}
    </section>
  );
}
