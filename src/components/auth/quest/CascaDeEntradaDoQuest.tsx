import '../../../styles/questEntrada.css';

import { ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';

import { FLAG_VISUAL_SINAL } from '../../../core/planos';
import { useFlag } from '../../../lib/flags';
import { t } from '../../../lib/i18n';
import type { CenaDoSinal } from '../../../lib/sinal/cenas';
import { T } from '../../../lib/T';
import PortaSinal from '../../views/sinal/PortaSinal';
import VitrineDaEntrada from './VitrineDaEntrada';

/** `subtitle` chega JÁ TRADUZIDO: quem monta a casca é quem sabe a frase. */
interface AuthHero {
  title?: ReactNode;
  subtitle?: string;
}

/**
 * A CASCA DAS TELAS DE ANTES DO APP NO META QUEST: entrar, criar conta, recuperar e redefinir a senha,
 * o segundo fator, a pergunta de idade e o aceite do responsável.
 *
 * A marca de um lado, o formulário do outro, nas medidas do headset.
 * Estas telas montam ANTES do trilho, que é quem traz `quest.css`: o CSS delas é `questEntrada.css`,
 * com as próprias peças (`.qen-*`). `semMarca` dá uma coluna só, com o conteúdo num cartão ao centro
 * (a pergunta de idade e o aceite do responsável, que nas telas de sempre também não têm o painel).
 *
 * Sem `hero` (entrar e criar conta), o painel traz a VITRINE VIVA (`VitrineDaEntrada`): quatro momentos
 * reais do app num carrossel. Com `hero` (recuperar, redefinir, segundo fator), a frase da tela no lugar.
 *
 * Com a flag `visual_sinal` a casca é a `PortaSinal` (o palco de partículas de um lado): `cena` diz o que ele mostra.
 *
 * Só apresentação: quem monta a casca é a tela de sempre, com o estado e os efeitos dela.
 */
export default function CascaDeEntradaDoQuest({
  hero,
  semMarca = false,
  testId = 'entrada-do-quest',
  cena,
  children,
}: {
  hero?: AuthHero;
  cena?: CenaDoSinal;
  semMarca?: boolean;
  testId?: string;
  children: ReactNode;
}) {
  const sinal = useFlag(FLAG_VISUAL_SINAL);
  const comVitrine = !hero;
  if (sinal)
    return (
      <PortaSinal cena={cena} frase={hero?.subtitle} testId={testId}>
        {children}
      </PortaSinal>
    );
  return (
    <div className={semMarca ? 'qen qen-uma' : 'qen'} data-testid={testId}>
      {!semMarca && (
        <aside className={comVitrine ? 'qen-marca qen-com-vitrine' : 'qen-marca'}>
          <p className="qen-logo">Frasy</p>
          <div className="qen-heroi">
            <h2>{hero?.title ?? <T txt="Capture.<br>Traduza.<br>Aprenda." />}</h2>
            <p className="qen-frase">
              {hero?.subtitle ?? t('Vídeos, reuniões, podcasts: cada conversa vira prática de idioma, no seu ritmo.')}
            </p>
          </div>
          {comVitrine && <VitrineDaEntrada />}
          <p className="qen-pe">
            <ShieldCheck aria-hidden /> {t('Sua conta, seus dados, isolados e seguros.')}
          </p>
        </aside>
      )}
      <main className="qen-miolo">
        <div className="qen-caixa">{children}</div>
      </main>
    </div>
  );
}
