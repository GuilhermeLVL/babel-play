import { Sparkles, X } from 'lucide-react';
import { useState } from 'react';

import { FLAG_VENDA_PLANOS_V4, FLAG_VENDA_PLANOS_V5, menorPrecoDeAssinatura } from '../core/planos';
import { getEntitlements } from '../lib/entitlements';
import { useFlag } from '../lib/flags';
import { t } from '../lib/i18n';
import { useFlagsConhecidas } from '../lib/planoAVenda';
import { readStoredValue } from '../lib/profile';
import { usePedacoDoQuest } from './conta/quest/usePedacoDoQuest';

const carregarFaixaDoQuest = () => import('./conta/quest/FaixaDeAvisoDoQuest');

/**
 * CARD DE PLANOS — a peça de descobribilidade que faltava (spec planos-visiveis).
 *
 * O PROBLEMA: a tela de Planos existia atrás do menu do avatar e nem o dono a achou. A linha
 * discreta que a auditoria de UX acrescentou ao Hub informava, mas não tinha o peso que "toda
 * aplicação" dá a isso — a queixa literal do dono (31/08).
 *
 * AS REGRAS, todas aqui dentro para nenhum chamador esquecer uma:
 *  - Só para quem está no Grátis ou sem conta. Assinante e self-host NUNCA veem anúncio.
 *  - Dispensável: o X grava em localStorage e o card não volta — anúncio que reaparece depois
 *    de dispensado é exatamente o padrão hostil que o registro de produto proíbe. A variante de
 *    armazenamento (>90%) tem dispensa PRÓPRIA com teto de frequência (7 dias) e "Não mostrar
 *    novamente" (Fase 8).
 *  - O preço vem da PLAN_MATRIX (menor plano de assinatura), nunca escrito à mão.
 */

const CHAVE_DISPENSA = 'babel.card_planos_dispensado';
/** Quando o card foi dispensado pela última vez (ms), em qualquer das duas variantes. */
const CHAVE_DISPENSADO_EM = 'babel.card_planos_dispensado_em';
/** "Não mostrar novamente" do aviso de armazenamento — permanente. */
const CHAVE_NUNCA_DA_COTA = 'babel.card_planos_cota_nunca';
/** O aviso de armazenamento volta, no máximo, uma vez a cada 7 dias depois de dispensado. */
export const INTERVALO_DO_AVISO_DE_COTA_MS = 7 * 24 * 60 * 60_000;

function lerNumero(chave: string): number | null {
  const v = Number(readStoredValue(chave));
  return Number.isFinite(v) && v > 0 ? v : null;
}

/* `menorPreco` mudou para `core/planos.ts` (mudança vender-onde-se-ve): três telas o
   calculavam, e preço calculado em três lugares é preço que diverge em três lugares. */

/** `true` quando o usuário atual deve ver material de planos (Grátis ou anônimo). */
export function planoAnunciavel(): boolean {
  const plan = getEntitlements().plan;
  return plan === 'free' || plan === 'anonimo';
}

export default function CardDePlanos({ onVerPlanos }: { onVerPlanos: () => void }) {
  const [dispensado, setDispensado] = useState(() => readStoredValue(CHAVE_DISPENSA) === '1');
  const [cotaDispensadaEm, setCotaDispensadaEm] = useState(() => lerNumero(CHAVE_DISPENSADO_EM));
  const [cotaNunca, setCotaNunca] = useState(() => readStoredValue(CHAVE_NUNCA_DA_COTA) === '1');
  /* Se o desenho do headset não chegar, vale o card de sempre (um convite nunca recarrega a página). */
  const doQuest = usePedacoDoQuest(carregarFaixaDoQuest, true);
  /* Com a v4 o menor plano à venda é o Plus (R$ 14,90): "a partir de R$ 9,90" seria prometer o que não se vende.
     E ANTES de as flags chegarem não há preço: logo depois de entrar o Início mostrava "a partir de R$ 19,90"
     e trocava para R$ 14,90 quando elas chegavam. Sem saber, o convite fala dos planos sem número. */
  const v4 = useFlag(FLAG_VENDA_PLANOS_V4);
  const v5 = useFlag(FLAG_VENDA_PLANOS_V5);
  const conhecidas = useFlagsConhecidas();
  const precoDaMatriz = menorPrecoDeAssinatura(
    (chave) => (chave === FLAG_VENDA_PLANOS_V4 && v4) || (chave === FLAG_VENDA_PLANOS_V5 && v5),
  );
  const preco = conhecidas ? precoDaMatriz : null;
  /* Quota de armazenamento estourando (>90%) é o momento em que o upgrade deixa de ser anúncio e
     vira solução — o card fala do problema real mesmo para quem dispensou o anúncio comum. Mas a
     dispensa É RESPEITADA (Fase 8): depois de qualquer dispensa, o aviso de armazenamento volta no
     máximo uma vez a cada 7 dias, e "Não mostrar novamente" o cala para sempre. Antes ele ignorava a dispensa e
     reaparecia a cada abertura do Hub. */
  const arm = getEntitlements().armazenamento;
  const quotaApertada = !!arm && arm.teto !== null && arm.teto > 0 && arm.usados / arm.teto > 0.9;
  const cotaEmSilencio =
    cotaNunca || (cotaDispensadaEm !== null && Date.now() - cotaDispensadaEm < INTERVALO_DO_AVISO_DE_COTA_MS);
  const oculto = quotaApertada ? cotaEmSilencio : dispensado;
  if (oculto || !planoAnunciavel() || !precoDaMatriz) return null;
  const tituloDoConvite =
    preco === null ? t('Conheça os planos pagos') : t('Planos a partir de {moeda} {preco}/mês', { moeda: 'R$', preco });
  const textoDoArmazenamento =
    preco === null
      ? t('Os planos pagos dão mais espaço. Ou apague sessões antigas.')
      : t('Os planos pagos (a partir de {moeda} {preco}/mês) dão mais espaço. Ou apague sessões antigas.', {
          moeda: 'R$',
          preco,
        });

  const gravar = (chave: string, valor: string) => {
    try {
      localStorage.setItem(chave, valor);
    } catch {
      /* aba privada: some só nesta sessão */
    }
  };
  /* Toda dispensa marca a hora: é ela que o teto de 7 dias do aviso de armazenamento respeita —
     quem acabou de dispensar o anúncio comum não é cobrado pelo de armazenamento no dia seguinte. */
  const dispensar = () => {
    const agora = Date.now();
    gravar(CHAVE_DISPENSADO_EM, String(agora));
    setCotaDispensadaEm(agora);
    if (quotaApertada) return;
    gravar(CHAVE_DISPENSA, '1');
    setDispensado(true);
  };

  /* QUEST: o mesmo convite, com as mesmas saídas (ver planos, não mostrar de novo, dispensar), numa
     faixa do headset. O preço continua vindo da matriz. */
  if (doQuest.Componente) {
    const FaixaDeAvisoDoQuest = doQuest.Componente;
    return (
      <FaixaDeAvisoDoQuest
        icone={Sparkles}
        testId="card-de-planos"
        tom={quotaApertada ? 'alerta' : 'acento'}
        titulo={quotaApertada ? t('Seu armazenamento está quase cheio') : tituloDoConvite}
        texto={
          quotaApertada
            ? textoDoArmazenamento
            : t('Tradução com IA de nuvem e mais armazenamento. Você está no Grátis, que continua inteiro.')
        }
        acoes={[
          { rotulo: t('Ver planos'), aoClicar: onVerPlanos, principal: true },
          ...(quotaApertada
            ? [
                {
                  rotulo: t('Não mostrar novamente'),
                  aoClicar: () => {
                    gravar(CHAVE_NUNCA_DA_COTA, '1');
                    setCotaNunca(true);
                  },
                },
              ]
            : []),
        ]}
        aoDispensar={dispensar}
        rotuloDeDispensar={t('Dispensar este aviso de planos')}
      />
    );
  }
  /* O convite não bloqueia nada: enquanto o desenho do headset não chega, ele só espera. */
  if (!doQuest.falhou) return null;

  return (
    <div
      data-testid="card-de-planos"
      className="card-panel bg-accent-soft/30 border-accent/30 px-4 py-3 mb-8 flex items-center gap-3"
    >
      <Sparkles className="w-4 h-4 text-accent-ink shrink-0" aria-hidden />
      <p className="text-[13px] text-ink flex-1 min-w-0">
        {/* As mesmas frases do desenho do headset (as chaves do catálogo são as mesmas nos dois). */}
        {quotaApertada ? (
          <>
            <strong>{t('Seu armazenamento está quase cheio')}</strong>. {textoDoArmazenamento}
          </>
        ) : (
          <>
            <strong>{tituloDoConvite}</strong>.{' '}
            {t('Tradução com IA de nuvem e mais armazenamento. Você está no Grátis, que continua inteiro.')}
          </>
        )}
      </p>
      <button onClick={onVerPlanos} className="btn-outline shrink-0">
        {t('Ver planos')}
      </button>
      {quotaApertada && (
        <button
          type="button"
          className="link text-[12px] shrink-0"
          onClick={() => {
            gravar(CHAVE_NUNCA_DA_COTA, '1');
            setCotaNunca(true);
          }}
        >
          {t('Não mostrar novamente')}
        </button>
      )}
      <button
        onClick={dispensar}
        aria-label={t('Dispensar este aviso de planos')}
        title={t('Dispensar')}
        className="w-7 h-7 rounded-lg text-ink-faint hover:bg-surface-hover hover:text-ink flex items-center justify-center cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" aria-hidden />
      </button>
    </div>
  );
}
