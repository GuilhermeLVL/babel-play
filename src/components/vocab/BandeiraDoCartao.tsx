import { useEffect, useState } from 'react';

import { BANDEIRAS } from '../../core/palavras/baralhosPessoais';
import { FLAG_ESTUDO_REVISAO_V2 } from '../../core/planos';
import { salvarBandeiraDoCartao } from '../../data/rotas/historicoDaPalavra';
import { useFlag } from '../../lib/flags';
import { t } from '../../lib/i18n';

/**
 * A BANDEIRA DO CARTÃO (openspec `cartoes` 3.6; flag `estudo_revisao_v2`): sete cores para a pessoa marcar o que quiser
 * (uma palavra para rever com calma, uma que confunde). Só marca: não muda a agenda, a fila nem os jogos. Tocar na cor
 * atual tira a bandeira. Se o servidor não gravar, a escolha volta ao que estava e o aviso diz.
 */
export default function BandeiraDoCartao({ cardId, inicial }: { cardId: string; inicial: number | null }) {
  const ligada = useFlag(FLAG_ESTUDO_REVISAO_V2);
  const [atual, setAtual] = useState<number | null>(inicial);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState('');
  useEffect(() => setAtual(inicial), [inicial]);
  if (!ligada) return null;
  const nomes = [t('Vermelha'), t('Laranja'), t('Verde'), t('Azul'), t('Rosa'), t('Turquesa'), t('Roxa')];

  const escolher = async (n: number) => {
    if (salvando) return;
    const proxima = atual === n ? null : n;
    setSalvando(true);
    setAviso('');
    const ok = await salvarBandeiraDoCartao(cardId, proxima);
    setSalvando(false);
    if (!ok) return setAviso(t('Não deu para salvar a bandeira agora.'));
    setAtual(proxima);
  };

  return (
    <div className="hist-bandeira" data-testid="bandeira-do-cartao">
      <h4 id={`bandeira-${cardId}`}>{t('Bandeira')}</h4>
      <div role="group" aria-labelledby={`bandeira-${cardId}`} className="hist-bandeira-lista">
        {BANDEIRAS.map((b, i) => (
          <button
            key={b.n}
            type="button"
            className={`hist-bandeira-cor b${b.n}`}
            aria-pressed={atual === b.n}
            aria-label={nomes[i]}
            title={nomes[i]}
            disabled={salvando}
            onClick={() => void escolher(b.n)}
          />
        ))}
      </div>
      {aviso && (
        <p className="hist-bandeira-aviso" role="status">
          {aviso}
        </p>
      )}
    </div>
  );
}
