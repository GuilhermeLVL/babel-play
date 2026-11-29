import { Gauge } from 'lucide-react';

import type { ProximoGanho } from '../../../core/economia/ganhosPorEstudo';
import { CREDITOS_DE_USO, FLAG_CREDITOS_DE_USO, MINUTOS_AO_VIVO } from '../../../core/planos';
import { useFlag } from '../../../lib/flags';
import { t } from '../../../lib/i18n';
import type { AoVivoNaTela } from '../../../lib/minutosAoVivo/useMinutosAoVivo';
import { navegarPara } from '../../../lib/rotas';
import { duracaoLegivel } from '../../../lib/uso';
import OfertaDeMinutosPremiados from '../../anuncios/OfertaDeMinutosPremiados';

/** O que falta para o próximo ganho por estudo, em uma frase de fato (sem pressa, sem culpa). */
function fraseDoProximoGanho(p: ProximoGanho): string {
  if (!p) return t('Os ganhos de hoje já chegaram ao máximo. Amanhã tem mais.');
  const g = MINUTOS_AO_VIVO.ganhos;
  if (p.tipo === 'meta')
    return t('Fechar a meta do dia rende mais {min} min de Ao vivo hoje.', { min: String(g.metaDoDia.min) });
  if (p.tipo === 'rodada')
    return t('Uma rodada com 80% de acerto rende mais {min} min de Ao vivo hoje.', { min: String(g.rodada80.min) });
  return t('Mais {faltam} revisões certas rendem {min} min de Ao vivo hoje.', {
    faltam: String(p.faltam),
    min: String(g.revisoes20.min),
  });
}

/**
 * O PAINEL DO MODO LEVE (openspec `economia-de-uso`, 2.6; `design.md` D2 e D11): depois do teto do dia de Ao vivo a captura SEGUE, a
 * transcrição continua e a tradução vem ao tocar na frase. O painel diz isso e mostra as saídas, nesta ordem:
 *   1. esperar (a renovação é à meia-noite do fuso da conta);
 *   2. ganhar estudando (o que falta para o próximo ganho; sem a flag `ganhos_por_estudo`, a saída some);
 *   3. créditos (só adulto, e só com `creditos_de_uso` ligada).
 * Perfil protegido: só esperar e a dica de estudo, sem minutos ganhos, sem crédito, sem preço, sem plano. Nada de contagem
 * regressiva nem de aviso piscando: é uma informação, e dispensável não é preciso porque ela não cobre a legenda.
 */
export default function PainelDoModoLeve({ ao }: { ao: AoVivoNaTela }) {
  const creditos = useFlag(FLAG_CREDITOS_DE_USO) && !ao.protegido;
  if (!ao.modoLeve || !ao.saldo) return null;
  const usado = duracaoLegivel(Math.round(ao.saldo.usadoMin * 60));
  const estudar = () => navegarPara({ view: 'cartoes' });
  const ganharMinutos = ao.ganhosAtivos && !ao.protegido;

  return (
    <section className="aviso-info" role="status" data-testid="painel-do-modo-leve" style={{ margin: '12px 0 0' }}>
      <Gauge aria-hidden />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0 }}>
          {ao.protegido
            ? t('Hoje você já usou {usado} de Ao vivo. A legenda continua: toque na frase para ver a tradução.', {
                usado,
              })
            : t(
                'Hoje você já usou {usado} de Ao vivo. A legenda continua: o texto aparece e a tradução vem quando você tocar na frase.',
                { usado },
              )}
        </p>
        <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
          <li data-testid="saida-esperar">{t('Esperar: a tradução automática volta amanhã, às 0h.')}</li>
          <li data-testid="saida-estudar">
            {ganharMinutos ? fraseDoProximoGanho(ao.proximo) : t('Estudar: cartões, jogos e leitor seguem sem limite.')}{' '}
            <button type="button" className="btn btn-outline peq" onClick={estudar}>
              {t('Ir estudar')}
            </button>
          </li>
          {creditos && (
            <li data-testid="saida-creditos">
              {t('Créditos: cada crédito vale {min} min de Ao vivo a mais no dia.', {
                min: String(CREDITOS_DE_USO.minutosNoAparelhoPorCredito),
              })}{' '}
              <button
                type="button"
                className="btn btn-outline peq"
                onClick={() => navegarPara({ view: 'loja', lojaTab: 'loja' })}
              >
                {t('Ver créditos')}
              </button>
            </li>
          )}
        </ul>
        {/* O premiado `minutos-20`, escolha da pessoa e só adulto: a própria política some com ele no perfil protegido. */}
        {!ao.protegido && <OfertaDeMinutosPremiados />}
      </div>
    </section>
  );
}
