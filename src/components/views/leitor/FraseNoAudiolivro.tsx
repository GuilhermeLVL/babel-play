/**
 * "FRASE POR FRASE" NO AUDIOLIVRO (openspec `repetir-e-pausar-por-frase` 5.2): os controles do modo na barra do
 * narrador, só com `audiolivros` e `frase_por_frase` ligadas e o áudio gravado tocando.
 *
 * A lógica é a máquina pura de `core/learning/frasePorFrase`, aplicada pelo reprodutor ao `t1` de cada frase
 * (`Narrador.definirFrasePorFrase`). A escolha é a mesma da tela da sessão, por aparelho (`localStorage` protegido).
 * Sem tempo cobrado, sem ponto, sem prêmio: o ritmo é da pessoa.
 */
import { useCallback, useEffect, useState } from 'react';

import {
  type ConfigDeFrase,
  limitarPausa,
  limitarRepeticoes,
  normalizarConfig,
} from '../../../core/learning/frasePorFrase';
import { type EscolhaDeFrase, gravarEscolhaDeFrase, lerEscolhaDeFrase } from '../../../lib/analise/usarFrasePorFrase';
import { t } from '../../../lib/i18n';
import type { Narrador } from '../../../lib/leitor/narrador';
import { PAUSAS } from '../analise/FrasePorFrase';

export default function FraseNoAudiolivro({ narrador }: { narrador: Narrador | null }) {
  const [escolha, setEscolha] = useState<EscolhaDeFrase>(lerEscolhaDeFrase);

  /* O narrador recebe a configuração a cada mudança e some com ela ao sair da tela (o modo desliga). */
  useEffect(() => {
    narrador?.definirFrasePorFrase(escolha.ligado ? (normalizarConfig(escolha) as ConfigDeFrase) : null);
    return () => narrador?.definirFrasePorFrase(null);
  }, [narrador, escolha]);

  const mudar = useCallback((parcial: Partial<EscolhaDeFrase>) => {
    setEscolha((e) => {
      const novo = { ...e, ...parcial, ...normalizarConfig({ ...e, ...parcial }) };
      gravarEscolhaDeFrase(novo);
      return novo;
    });
  }, []);

  return (
    <div
      className="leitor-narrador-frase"
      role="group"
      aria-label={t('Frase por frase')}
      data-testid="frase-no-audiolivro"
    >
      <label>
        <input
          type="checkbox"
          checked={escolha.ligado}
          data-testid="frase-ligar"
          onChange={(e) => mudar({ ligado: e.target.checked })}
        />{' '}
        <span>{t('Frase por frase')}</span>
      </label>
      {escolha.ligado && (
        <>
          <label>
            <span>{t('Repetir')}</span>{' '}
            <select
              className="campo"
              value={escolha.repeticoes}
              onChange={(e) => mudar({ repeticoes: limitarRepeticoes(e.target.value) })}
            >
              <option value={1}>{t('1 vez')}</option>
              <option value={2}>{t('2 vezes')}</option>
              <option value={3}>{t('3 vezes')}</option>
            </select>
          </label>
          <label>
            <span>{t('Pausa para repetir')}</span>{' '}
            <select
              className="campo"
              value={escolha.pausa}
              disabled={escolha.pararNoFim}
              onChange={(e) => mudar({ pausa: limitarPausa(e.target.value) })}
            >
              {PAUSAS.map((p) => (
                <option key={p.valor} value={p.valor}>
                  {p.rotulo()}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={escolha.pararNoFim}
              onChange={(e) => mudar({ pararNoFim: e.target.checked })}
            />{' '}
            <span>{t('Parar no fim da frase')}</span>
          </label>
        </>
      )}
    </div>
  );
}
