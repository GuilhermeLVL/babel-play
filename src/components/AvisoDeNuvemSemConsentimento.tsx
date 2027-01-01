import { Cloud } from 'lucide-react';

import { useConsentimentoDeNuvem } from '../lib/consentimentoDeNuvem';
import { edicaoEstatica } from '../lib/edicaoEstatica';
import { getEntitlements } from '../lib/entitlements';
import { t } from '../lib/i18n';
import { creditosAbremANuvem } from '../lib/nuvemPorCreditos';
import { dispensarAvisoDeNuvem, useAvisoDeNuvemAVista } from '../lib/sinal/avisoDeNuvem';
import { toast } from './Toast';

/**
 * POR QUE A NUVEM DO SEU PLANO NÃO ESTÁ SENDO USADA — e o botão para autorizar ali mesmo.
 *
 * Sem o consentimento de nuvem (Ajustes → Privacidade), o gateway pula a tradução, a transcrição e o
 * tutor de nuvem (Fase 2 do lançamento). Para quem PAGA por eles isso pareceria defeito do plano;
 * esta faixa diz o motivo e grava o "sim" com data, do mesmo jeito que Ajustes grava. Para quem não
 * tem nuvem no plano, não aparece: rodar no aparelho é o produto, não um aviso.
 */
export default function AvisoDeNuvemSemConsentimento() {
  const { autorizar } = useConsentimentoDeNuvem();
  if (!useNuvemPorAutorizar()) return null;
  return (
    <div className="aviso-info" role="status" style={{ marginBottom: 12 }}>
      <Cloud aria-hidden />
      <span style={{ flex: 1 }}>
        {creditosAbremANuvem()
          ? t(
              'Seus créditos pagam a nuvem, mas ela está desligada porque você ainda não autorizou. Enquanto isso, tudo roda no seu aparelho e nada é gasto.',
            )
          : t(
              'Seu plano inclui IA de nuvem, mas ela está desligada porque você ainda não autorizou. Enquanto isso, tudo roda no seu aparelho.',
            )}
      </span>
      <button type="button" className="btn btn-outline peq" onClick={() => void registrar(autorizar)}>
        {t('Autorizar IA de nuvem')}
      </button>
    </div>
  );
}

/** O plano tem nuvem e falta só o "sim" da pessoa. */
export function useNuvemPorAutorizar(): boolean {
  const { consentiu } = useConsentimentoDeNuvem();
  const e = getEntitlements();
  // Edição estática: não há nuvem nenhuma a autorizar (os direitos já dizem isso; esta é a trava extra).
  return !edicaoEstatica() && !consentiu && (e.managedCloudLlm || e.managedCloudStt || e.nuvemPorCreditos === true);
}

const registrar = (autorizar: () => Promise<boolean>) =>
  autorizar().then((ok) =>
    ok ? toast.ok(t('Autorização registrada')) : toast.warn(t('Não consegui registrar a autorização agora.')),
  );

/** O mesmo aviso no Ao vivo do Sinal: uma linha curta, que a pessoa dispensa, e que não aparece sozinha sobre a legenda. */
export function AvisoDeNuvemDoSinal({ pronta }: { pronta: boolean }) {
  const { autorizar } = useConsentimentoDeNuvem();
  const falta = useNuvemPorAutorizar();
  const aVista = useAvisoDeNuvemAVista(pronta);
  if (!falta || !aVista) return null;
  return (
    <p role="status" data-testid="aviso-de-nuvem">
      {creditosAbremANuvem()
        ? t('A nuvem paga com seus créditos está desligada: tudo roda no seu aparelho.')
        : t('A IA de nuvem do seu plano está desligada: tudo roda no seu aparelho.')}{' '}
      <button type="button" className="st-lk" onClick={() => void registrar(autorizar)}>
        {t('Autorizar IA de nuvem')}
      </button>{' '}
      <button type="button" className="st-lk" onClick={dispensarAvisoDeNuvem}>
        {t('Agora não')}
      </button>
    </p>
  );
}
