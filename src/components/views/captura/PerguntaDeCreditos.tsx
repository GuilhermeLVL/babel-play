import { Coins } from 'lucide-react';
import { useEffect, useState } from 'react';

import { FLAG_CREDITOS_DE_USO } from '../../../core/planos';
import { gravarPermissaoDeCreditos } from '../../../data/rotas/minutosAoVivo';
import { useFlag } from '../../../lib/flags';
import { t } from '../../../lib/i18n';
import {
  aoMudarAPerguntaDeCreditos,
  encerrarPerguntaDeCreditos,
  perguntaDeCreditosPendente,
} from '../../../lib/perguntaDeCreditos';

/**
 * A PERGUNTA ÚNICA DOS CRÉDITOS (openspec `economia-de-uso`, 2.8; `design.md` D3 e D11): "Quando a nuvem do mês acabar, usar seus
 * créditos?". Aparece na captura PARADA, ao lado dos avisos de franquia, só depois de o servidor dizer que a franquia acabou e que a
 * pessoa (adulta, com saldo) nunca respondeu. Gasto automático de dinheiro sem consentimento é cobrança surpresa: sem resposta, nada
 * é gasto. As respostas têm o mesmo peso, e a escolha muda depois no painel de créditos. Sem preço, sem compra, sem urgência.
 */
export default function PerguntaDeCreditos() {
  const ligada = useFlag(FLAG_CREDITOS_DE_USO);
  const [pendente, setPendente] = useState(perguntaDeCreditosPendente());
  const [erro, setErro] = useState(false);

  useEffect(() => aoMudarAPerguntaDeCreditos(() => setPendente(perguntaDeCreditosPendente())), []);

  if (!ligada || !pendente) return null;

  const responder = async (permite: boolean) => {
    setErro(false);
    if (await gravarPermissaoDeCreditos(permite)) encerrarPerguntaDeCreditos();
    else setErro(true);
  };

  return (
    <section className="aviso-info" role="status" data-testid="pergunta-de-creditos" style={{ margin: '12px 0 0' }}>
      <Coins aria-hidden />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0 }}>
          {t('A tradução na nuvem deste mês acabou. Quer usar seus créditos de uso para continuar nela?')}
        </p>
        <p style={{ margin: '4px 0 0' }}>
          {t('Se disser que não, a legenda continua no aparelho e nada é gasto. Dá para mudar quando quiser.')}
        </p>
        {erro && <p role="alert">{t('Não consegui salvar a resposta agora. Tente de novo.')}</p>}
        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline peq" onClick={() => void responder(true)}>
            {t('Usar meus créditos')}
          </button>
          <button type="button" className="btn btn-outline peq" onClick={() => void responder(false)}>
            {t('Não usar')}
          </button>
          <button type="button" className="btn btn-outline peq" onClick={encerrarPerguntaDeCreditos}>
            {t('Responder depois')}
          </button>
        </div>
      </div>
    </section>
  );
}
