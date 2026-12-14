import { useCallback, useEffect, useState } from 'react';

import { CREDITOS_DE_USO } from '../../../core/planos';
import {
  comprarCreditosDeUso,
  estornarCreditosDeUso,
  lerCreditosDeUso,
  type ResumoDosCreditosDeUso,
} from '../../../data/rotas/creditosDeUso';
import { gravarPermissaoDeCreditos } from '../../../data/rotas/minutosAoVivo';
import { precoEmReais, t } from '../../../lib/i18n';

/** O que cada tipo do extrato diz, em palavras de gente. */
function rotuloDoEvento(tipo: string): string {
  if (tipo === 'compra') return t('Compra');
  if (tipo === 'mesada') return t('Mesada do Plus');
  if (tipo === 'debito') return t('Uso na nuvem');
  if (tipo === 'devolucao') return t('Devolvido (a nuvem não respondeu)');
  return t('Estorno');
}

/**
 * OS CRÉDITOS DE USO (openspec `economia-de-uso`, fase 3, D7 e D11; atrás da flag `creditos_de_uso`): comprar pacotes por Pix ou
 * cartão, ver o saldo e o extrato, escolher se o app pode gastá-los sozinho quando a nuvem do mês acabar, e pedir de volta o que
 * não usou em até 7 dias. Só adulto: o servidor responde 403 ao perfil protegido e a tela não aparece. Texto de ajuda, sem
 * urgência, sem desconto que acaba, sem contagem regressiva. O CPF vai direto ao processador e não fica na nossa base.
 */
export default function PainelDeCreditosDeUso() {
  const [dados, setDados] = useState<ResumoDosCreditosDeUso | null>(null);
  const [escolhido, setEscolhido] = useState<string>(CREDITOS_DE_USO.pacotes[0].sku);
  const [forma, setForma] = useState<'pix' | 'cartao'>('pix');
  const [nome, setNome] = useState('');
  const [cpf, setCpf] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState('');
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    const r = await lerCreditosDeUso();
    setDados(r.ok === true ? r : null);
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  if (!dados) return null;

  const comprar = async () => {
    setErro('');
    setAviso('');
    setOcupado(true);
    const r = await comprarCreditosDeUso({ sku: escolhido, forma, nome: nome.trim(), cpfCnpj: cpf.replace(/\D/g, '') });
    setOcupado(false);
    if (r.ok === false) return setErro(r.error);
    if (r.linkDePagamento) {
      window.open(r.linkDePagamento, '_blank', 'noopener');
      setAviso(
        t('Abrimos o pagamento em outra aba. Os créditos entram sozinhos assim que o pagamento for confirmado.'),
      );
    } else setErro(t('A cobrança foi criada, mas o link não veio. Tente recarregar a página.'));
  };

  const permitir = async (permite: boolean) => {
    setErro('');
    if (await gravarPermissaoDeCreditos(permite)) await carregar();
    else setErro(t('Não consegui salvar a escolha agora. Tente de novo.'));
  };

  const estornar = async (pedidoId: string) => {
    setErro('');
    setAviso('');
    const r = await estornarCreditosDeUso(pedidoId);
    if (r.ok === false) {
      return setErro(
        r.code === 'estorno_amanha'
          ? t('O Asaas só aceita um estorno por compra por dia. Tente de novo amanhã; seu saldo não mudou.')
          : r.error,
      );
    }
    setAviso(
      t('Pronto. Devolvemos {valor} pelos {n} créditos que você não usou.', {
        valor: precoEmReais(r.valorCentavos),
        n: r.creditos,
      }),
    );
    await carregar();
  };

  const podeComprar = dados.vendaAberta && nome.trim().length >= 2 && /^\d{11}$|^\d{14}$/.test(cpf.replace(/\D/g, ''));

  return (
    <section className="q-card" aria-labelledby="creditos-de-uso-titulo" data-testid="painel-de-creditos-de-uso">
      <h3 id="creditos-de-uso-titulo">{t('Créditos de uso')}</h3>
      <p>
        {t(
          'Créditos são uma reserva para quando a tradução na nuvem do mês acabar. Não vencem. Cada crédito vale 1 min de tradução rápida na nuvem (2 min na nuance, 4 min no polimento).',
        )}
      </p>
      <p data-testid="saldo-de-creditos">
        <strong>{t('Saldo: {n} créditos', { n: dados.saldo.total })}</strong>{' '}
        {t('({comprados} comprados, {mesada} da mesada)', {
          comprados: dados.saldo.comprado,
          mesada: dados.saldo.mesada,
        })}
      </p>
      {erro && <p role="alert">{erro}</p>}
      {aviso && <p role="status">{aviso}</p>}

      <label>
        <input type="checkbox" checked={dados.permite === true} onChange={(e) => void permitir(e.target.checked)} />{' '}
        {t('Usar meus créditos automaticamente quando a nuvem do mês acabar')}
      </label>
      {dados.permite === null && <p>{t('Enquanto você não escolher, nada é gasto.')}</p>}

      {dados.vendaAberta ? (
        <fieldset>
          <legend>{t('Comprar créditos')}</legend>
          {dados.pacotes.map((p) => (
            <label key={p.sku} style={{ display: 'block' }}>
              <input
                type="radio"
                name="pacote-de-uso"
                checked={escolhido === p.sku}
                onChange={() => setEscolhido(p.sku)}
              />{' '}
              {t('{n} créditos por {preco}', { n: p.creditos, preco: precoEmReais(p.precoCentavos) })}
            </label>
          ))}
          <p>{t('Se não usar, devolvemos em até 7 dias.')}</p>
          <label style={{ display: 'block' }}>
            <input type="radio" name="forma-de-uso" checked={forma === 'pix'} onChange={() => setForma('pix')} />{' '}
            {t('Pix')}
          </label>
          <label style={{ display: 'block' }}>
            <input type="radio" name="forma-de-uso" checked={forma === 'cartao'} onChange={() => setForma('cartao')} />{' '}
            {t('Cartão')}
          </label>
          <label style={{ display: 'block' }}>
            {t('Nome completo')}
            <input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" maxLength={120} />
          </label>
          <label style={{ display: 'block' }}>
            {t('CPF')}
            <input value={cpf} onChange={(e) => setCpf(e.target.value)} inputMode="numeric" maxLength={18} />
          </label>
          <p>{t('O CPF vai direto ao processador do pagamento e não fica guardado aqui.')}</p>
          <button
            type="button"
            className="btn btn-outline"
            disabled={!podeComprar || ocupado}
            onClick={() => void comprar()}
          >
            {t('Ir para o pagamento')}
          </button>
        </fieldset>
      ) : (
        <p>{t('A compra de créditos não está disponível agora.')}</p>
      )}

      {dados.estornaveis.length > 0 && (
        <div>
          <h4>{t('Pedir de volta o que não usou')}</h4>
          <ul>
            {dados.estornaveis.map((e) => (
              <li key={e.pedidoId}>
                {t('{n} créditos sem uso: devolvemos {valor}.', {
                  n: e.creditos,
                  valor: precoEmReais(e.valorCentavos),
                })}{' '}
                <button type="button" className="btn btn-outline peq" onClick={() => void estornar(e.pedidoId)}>
                  {t('Pedir de volta')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {dados.extrato.length > 0 && (
        <div>
          <h4>{t('Extrato')}</h4>
          <ul data-testid="extrato-de-creditos">
            {dados.extrato.map((e, i) => (
              <li key={`${e.em}-${i}`}>
                {new Date(e.em).toLocaleDateString()} · {rotuloDoEvento(e.tipo)} · {e.creditos > 0 ? '+' : ''}
                {e.creditos}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
