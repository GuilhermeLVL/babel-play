import { Gauge, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { FLAG_MINUTOS_AO_VIVO } from '../../../core/planos';
import { type AvisoDaFranquia as Aviso, verificarFranquias } from '../../../lib/avisoDaFranquia';
import { diaQueACotaVolta } from '../../../lib/diaQueACotaVolta';
import { useFlag } from '../../../lib/flags';
import { t } from '../../../lib/i18n';
import { duracaoLegivel } from '../../../lib/uso';

/** A frase do aviso: o fato, a data em que renova e o que continua funcionando. Sem preço, plano nem crédito. */
function fraseDaFranquia(a: Aviso): string {
  const data = diaQueACotaVolta(new Date(), a.renovaEm);
  if (a.franquia === 'nuvem') {
    return a.limiar === 100
      ? t(
          'A tradução na nuvem deste mês acabou. Renova em {data}. A legenda continua no aparelho, e você pode tocar numa frase para traduzir.',
          { data },
        )
      : t(
          'Você usou {usado} das {teto} de tradução na nuvem deste mês. Renova em {data}. Quando acabar, a legenda continua no aparelho.',
          { usado: duracaoLegivel(a.usado), teto: duracaoLegivel(a.teto), data },
        );
  }
  return a.limiar === 100
    ? t('O limite de IA deste mês acabou. Renova em {data}. A legenda continua no aparelho.', { data })
    : t(
        'Você já usou 80% do limite de IA deste mês. Renova em {data}. Quando acabar, a legenda continua no aparelho.',
        { data },
      );
}

/**
 * O AVISO DE 80% E DE 100% DA FRANQUIA (openspec `economia-de-uso`, 2.9; `design.md` D3 e D11). Mora ao lado do aviso do uso justo do
 * dia, na captura PARADA (nunca durante a captura nem a rodada: não cobre a legenda). Um por limiar e por franquia por mês, nunca
 * entre 22h e 8h, e sem nenhum botão de compra: é informação. Igual para adulto e para o perfil protegido (sem plano, preço nem
 * crédito). Só com a flag `minutos_ao_vivo`.
 */
export default function AvisoDaFranquia() {
  const ligada = useFlag(FLAG_MINUTOS_AO_VIVO);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [dispensado, setDispensado] = useState(false);

  useEffect(() => {
    if (!ligada) return;
    let vivo = true;
    void verificarFranquias().then((a) => {
      if (vivo && a) setAviso(a);
    });
    return () => {
      vivo = false;
    };
  }, [ligada]);

  if (!ligada || !aviso || dispensado) return null;
  return (
    <section className="aviso-info" role="status" data-testid="aviso-da-franquia" style={{ margin: '12px 0 0' }}>
      <Gauge aria-hidden />
      <span style={{ flex: 1, minWidth: 0 }}>{fraseDaFranquia(aviso)}</span>
      <button
        type="button"
        className="shrink-0 text-ink-faint hover:text-ink cursor-pointer"
        aria-label={t('Dispensar aviso')}
        onClick={() => setDispensado(true)}
      >
        <X className="w-4 h-4" aria-hidden />
      </button>
    </section>
  );
}
