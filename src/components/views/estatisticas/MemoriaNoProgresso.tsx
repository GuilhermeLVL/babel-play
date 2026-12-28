import '../../../styles/questVocabulario.css';
import '../../../styles/questRevisao.css';
import '../../../styles/cartoesDoApp.css';

import { useEffect, useState } from 'react';

import type { ResumoDosCartoes } from '../../../core/learning/resumoDosCartoes';
import { FLAG_ESTUDO_PALAVRAS_V2, FLAG_ESTUDO_REVISAO_V2 } from '../../../core/planos';
import { type AppMetrics, lerResumoDosCartoes } from '../../../data/api';
import { escolherConteudo, useConteudo } from '../../../lib/conteudo/loja';
import { useContagensDeConteudo } from '../../../lib/conteudo/useContagens';
import { useFlag } from '../../../lib/flags';
import { t } from '../../../lib/i18n';
import { lerOpcoesDaRevisao } from '../../../lib/revisao/preferencias';
import Memoria from '../cartoes/Memoria';

/**
 * A MEMÓRIA DOS CARTÕES DENTRO DO PROGRESSO: a retenção medida contra a meta, a carga dos próximos 30 dias, os botões usados e
 * a memória por fonte. Era uma tela à parte de Cartões (`/cartoes/memoria`) até 27/12/2026. Só pede o resumo quando se abre.
 */
export default function MemoriaNoProgresso({
  metrics,
  onChangeView,
}: {
  metrics: AppMetrics | null;
  onChangeView: (view: string, data?: Record<string, unknown>) => void;
}) {
  const revisaoV2 = useFlag(FLAG_ESTUDO_REVISAO_V2);
  const palavrasV2 = useFlag(FLAG_ESTUDO_PALAVRAS_V2);
  const { contagens } = useContagensDeConteudo(useConteudo().idioma);
  const [resumo, setResumo] = useState<ResumoDosCartoes | null | undefined>();
  useEffect(() => {
    let vivo = true;
    void lerResumoDosCartoes(undefined, revisaoV2).then((r) => {
      if (vivo) setResumo(r);
    });
    return () => {
      vivo = false;
    };
  }, [revisaoV2]);
  if (resumo === undefined) return <p role="status">{t('Carregando…')}</p>;
  return (
    <Memoria
      resumo={resumo}
      metaDeRetencao={lerOpcoesDaRevisao().retencao}
      sequencia={metrics?.streakDays ?? null}
      maiorSequencia={metrics?.maiorSequenciaPresenca ?? null}
      contagens={palavrasV2 ? contagens : null}
      aoHoje={() => onChangeView('cartoes')}
      aoVerDificeis={() => {
        escolherConteudo({ tipo: 'dificeis' });
        onChangeView('cartoes', { aba: 'palavras' });
      }}
    />
  );
}
