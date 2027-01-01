import { useCallback, useEffect, useState } from 'react';

import { compraDeCreditos, premiumCompensaMais } from '../../../core/economia/creditosDeUso';
import { CREDITOS_DE_USO } from '../../../core/planos';
import {
  comprarCreditosDeUso,
  estornarCreditosDeUso,
  lerCreditosDeUso,
  type ResumoDosCreditosDeUso,
} from '../../../data/rotas/creditosDeUso';
import { gravarPermissaoDeCreditos } from '../../../data/rotas/minutosAoVivo';
import { carregarEntitlements } from '../../../lib/entitlements';
import { precoEmReais, t } from '../../../lib/i18n';
import { escolherNivelDosCreditos, nivelDosCreditos, type NivelPagoComCreditos } from '../../../lib/nuvemPorCreditos';

/** O que cada tipo do extrato diz, em palavras de gente. */
function rotuloDoEvento(tipo: string): string {
  if (tipo === 'compra') return t('Compra');
  if (tipo === 'mesada') return t('Mesada do Plus');
  if (tipo === 'debito') return t('Uso na nuvem');
  if (tipo === 'devolucao') return t('Devolvido (a nuvem não respondeu)');
  return t('Estorno');
}

/**
 * OS CRÉDITOS DE USO (openspec `economia-de-uso`, fase 3, D7 e D11; atrás da flag `creditos_de_uso`): comprar o valor que quiser por
 * Pix ou cartão, ver o saldo e o extrato, escolher se o app pode gastá-los sozinho quando a nuvem do mês acabar, e pedir de volta o que
 * não usou em até 7 dias. Só adulto: o servidor responde 403 ao perfil protegido e a tela não aparece. Texto de ajuda, sem
 * urgência, sem desconto que acaba, sem valor alto já marcado, sem contagem regressiva. O CPF vai direto ao processador e não fica na nossa base.
 */
export default function PainelDeCreditosDeUso() {
  const [dados, setDados] = useState<ResumoDosCreditosDeUso | null>(null);
  /* Abre no MENOR valor: quem quer mais, escolhe mais. */
  const [valor, setValor] = useState<string>(String(CREDITOS_DE_USO.valorLivre.minReais));
  const [forma, setForma] = useState<'pix' | 'cartao'>('pix');
  const [nome, setNome] = useState('');
  const [cpf, setCpf] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState('');
  const [nivel, setNivel] = useState(nivelDosCreditos());
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    const r = await lerCreditosDeUso();
    setDados(r.ok === true ? r : null);
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  if (!dados) return null;

  const { minReais, maxReais, faixas } = dados.tabela;
  const reais = /^\d{1,4}$/.test(valor.trim()) ? Number(valor) : NaN;
  const compra = compraDeCreditos(reais, dados.tabela);
  const premium =
    dados.premium &&
    premiumCompensaMais({
      valorCentavos: compra?.valorCentavos ?? 0,
      precoDoPlanoCentavos: dados.precoDoPlanoCentavos,
      precoDoPremiumCentavos: dados.premium.precoCentavos,
    })
      ? dados.premium
      : null;
  const avisoDoPremium = premium && (
    <p role="note" data-testid="premium-compensa">
      {t(
        'Para quem usa a nuvem todo mês, o Premium sai mais barato: {preco} por mês, com até {horas} h de nuvem. Ele renova todo mês; os créditos não renovam e não vencem.',
        { preco: precoEmReais(premium.precoCentavos), horas: Math.floor(premium.minutosMes / 60) },
      )}
    </p>
  );

  const comprar = async () => {
    setErro('');
    setAviso('');
    setOcupado(true);
    const r = await comprarCreditosDeUso({ reais, forma, nome: nome.trim(), cpfCnpj: cpf.replace(/\D/g, '') });
    setOcupado(false);
    if (r.ok === false) return setErro(r.error);
    if (r.linkDePagamento) {
      window.open(r.linkDePagamento, '_blank', 'noopener');
      setAviso(
        t('Abrimos o pagamento em outra aba. Os créditos entram sozinhos assim que o pagamento for confirmado.'),
      );
    } else setErro(t('A cobrança foi criada, mas o link não veio. Tente recarregar a página.'));
  };

  const escolherNivel = (n: NivelPagoComCreditos) => {
    escolherNivelDosCreditos(n);
    setNivel(n);
  };

  const permitir = async (permite: boolean) => {
    setErro('');
    if (await gravarPermissaoDeCreditos(permite)) {
      await carregar();
      /* A captura lê daqui se a nuvem abre para os créditos. */
      void carregarEntitlements();
    } else setErro(t('Não consegui salvar a escolha agora. Tente de novo.'));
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
      r.devolvido
        ? t('Pronto. Devolvemos {valor} pelos {n} créditos que você não usou.', {
            valor: precoEmReais(r.valorCentavos),
            n: r.creditos,
          })
        : t(
            'Recebemos o pedido. A devolução de {valor} está em processamento e chega no mesmo meio de pagamento em até 7 dias; no cartão, na fatura em até 10 dias úteis. Os {n} créditos já saíram do saldo.',
            { valor: precoEmReais(r.valorCentavos), n: r.creditos },
          ),
    );
    await carregar();
  };

  const podeComprar =
    dados.vendaAberta && compra !== null && nome.trim().length >= 2 && /^\d{11}$|^\d{14}$/.test(cpf.replace(/\D/g, ''));

  return (
    <section className="q-card" aria-labelledby="creditos-de-uso-titulo" data-testid="painel-de-creditos-de-uso">
      <h3 id="creditos-de-uso-titulo">{t('Créditos de uso')}</h3>
      <p>
        {dados.gratis
          ? t(
              'Créditos pagam a transcrição e a tradução na nuvem por minuto, sem plano e sem mensalidade. Não vencem. Cada minuto na tradução rápida usa 1 crédito; na nuance, 2. Sem créditos, a legenda continua no aparelho, sem limite.',
            )
          : t(
              'Créditos são uma reserva para quando a tradução na nuvem do mês acabar. Não vencem. Cada minuto de tradução rápida na nuvem usa 1 crédito; na nuance, 2; no polimento, 4.',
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
        {dados.gratis
          ? t('Usar meus créditos na nuvem durante a legenda ao vivo')
          : t('Usar meus créditos automaticamente quando a nuvem do mês acabar')}
      </label>
      {dados.permite === null && <p>{t('Enquanto você não escolher, nada é gasto.')}</p>}
      {dados.gratis && dados.permite === true && (
        <fieldset>
          <legend>{t('Tradução paga com créditos')}</legend>
          <label style={{ display: 'block' }}>
            <input
              type="radio"
              name="nivel-dos-creditos"
              checked={nivel === 'rapida'}
              onChange={() => escolherNivel('rapida')}
            />{' '}
            {t('Rápida: 1 crédito por minuto')}
          </label>
          <label style={{ display: 'block' }}>
            <input
              type="radio"
              name="nivel-dos-creditos"
              checked={nivel === 'nuance'}
              onChange={() => escolherNivel('nuance')}
            />{' '}
            {t('Nuance: 2 créditos por minuto, mais atenta ao tom e às gírias')}
          </label>
        </fieldset>
      )}

      {!dados.podeComprar ? (
        <>
          <p>
            {t(
              'Durante o teste do Premium, a nuvem já está incluída. A compra de créditos abre quando o teste terminar.',
            )}
          </p>
          {avisoDoPremium}
        </>
      ) : dados.vendaAberta ? (
        <fieldset>
          <legend>{t('Comprar créditos')}</legend>
          <label style={{ display: 'block' }} htmlFor="valor-dos-creditos">
            {t('Quanto você quer colocar? De {min} a {max}, em reais inteiros.', {
              min: precoEmReais(minReais * 100),
              max: precoEmReais(maxReais * 100),
            })}
          </label>
          <input
            id="valor-dos-creditos"
            type="number"
            inputMode="numeric"
            min={minReais}
            max={maxReais}
            step={1}
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            aria-describedby="rende-dos-creditos"
            aria-invalid={compra === null}
          />{' '}
          {[minReais, ...faixas.map((x) => x.deReais)].map((r) => (
            <button
              key={r}
              type="button"
              className="btn btn-outline peq"
              aria-pressed={reais === r}
              onClick={() => setValor(String(r))}
            >
              {precoEmReais(r * 100)}
            </button>
          ))}
          <p id="rende-dos-creditos" aria-live="polite" data-testid="rende-dos-creditos">
            {compra === null
              ? t('Escolha um valor de {min} a {max}, sem centavos.', {
                  min: precoEmReais(minReais * 100),
                  max: precoEmReais(maxReais * 100),
                })
              : compra.bonus > 0
                ? t(
                    '{preco} rendem {n} créditos ({pagos} pagos e {bonus} de bônus), ou {n} min de tradução rápida na nuvem.',
                    {
                      preco: precoEmReais(compra.valorCentavos),
                      n: compra.creditos,
                      pagos: compra.creditos - compra.bonus,
                      bonus: compra.bonus,
                    },
                  )
                : t('{preco} rendem {n} créditos, ou {n} min de tradução rápida na nuvem.', {
                    preco: precoEmReais(compra.valorCentavos),
                    n: compra.creditos,
                  })}
          </p>
          <p>{t('Bônus por valor:')}</p>
          <ul data-testid="faixas-de-bonus">
            {faixas.map((x) => (
              <li key={x.deReais}>
                {t('a partir de {preco}: {pct}% a mais de créditos', {
                  preco: precoEmReais(x.deReais * 100),
                  pct: x.bonusPct,
                })}
              </li>
            ))}
          </ul>
          {avisoDoPremium}
          <p>
            {t(
              'Não usou? Peça de volta em até 7 dias: devolvemos o que você pagou e não gastou. O bônus é o último a ser gasto e não vale dinheiro.',
            )}
          </p>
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
