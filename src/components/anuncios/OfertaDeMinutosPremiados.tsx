import { useEffect, useReducer, useState } from 'react';

import { podeMostrar } from '../../core/anuncios/politicaDeAnuncio';
import { ESPACO_DOS_MINUTOS } from '../../core/anuncios/premiado';
import { FLAG_MINUTOS_AO_VIVO, FLAG_PREMIADO_MINUTOS, MINUTOS_AO_VIVO } from '../../core/planos';
import { minutosGanhosHoje } from '../../data/rotas/anuncios';
import { demonstracaoAtiva, montarPedidoDeAnuncio } from '../../lib/anuncios/pedido';
import { useFlag } from '../../lib/flags';
import { t } from '../../lib/i18n';
import EspacoDeAnuncio from './EspacoDeAnuncio';
import { useProvedorDeAnuncios } from './useProvedorDeAnuncios';

/**
 * "VEJA UM ANÚNCIO E GANHE MAIS {20} MIN DE AO VIVO HOJE" (espaço `minutos-20`, premiado; openspec `economia-de-uso`, D5 e
 * tarefa 3.3; decisões assumidas de 29/11/2026). Fica no painel do modo leve (Ao vivo) e no Início do Grátis.
 *
 * É ESCOLHA da pessoa e nunca pressão: um convite curto, sem contagem regressiva, que some quando não cabe:
 *  - flag `premiado_minutos` (ou `minutos_ao_vivo`) desligada (de fábrica) ou sem provedor de anúncios: nada, e nenhuma pergunta à rede;
 *  - a política diz não (menor ou idade não conferida, sem conta, assinante, conta com menos de 3 dias, sem consentimento,
 *    captura ativa, rodada ou revisão em curso, sem rede): nada. O premiado não precisa de pausa natural, por ser escolha;
 *  - os {3} do dia já foram usados (o servidor conta, no fuso gravado da conta): nada.
 * A recompensa é do servidor (+20 min no teto do dia do aparelho); ao creditar, o saldo de Ao vivo é relido (`useMinutosAoVivo`).
 */
export default function OfertaDeMinutosPremiados() {
  /* Sem o teto de Ao vivo (`minutos_ao_vivo`) não há o que somar a ele: as duas flags. */
  const premiadoLigado = useFlag(FLAG_PREMIADO_MINUTOS);
  const aoVivoLigado = useFlag(FLAG_MINUTOS_AO_VIVO);
  const ligada = (premiadoLigado && aoVivoLigado) || demonstracaoAtiva();
  const provedor = useProvedorDeAnuncios();
  const [, reavaliar] = useReducer((n: number) => n + 1, 0);
  const [restantes, setRestantes] = useState<number | null>(null);

  /* O que a política lê muda: o fim de uma rodada ou revisão, a rede, o consentimento. */
  useEffect(() => {
    if (!ligada) return;
    const eventos = ['babel:rodada-fechou', 'babel:consentimento-anuncios', 'online', 'offline'] as const;
    for (const e of eventos) window.addEventListener(e, reavaliar);
    return () => {
      for (const e of eventos) window.removeEventListener(e, reavaliar);
    };
  }, [ligada]);

  const cabe = ligada && !!provedor && podeMostrar(montarPedidoDeAnuncio(ESPACO_DOS_MINUTOS, 'premiado')).pode;

  /* Quantas das 3 sobram hoje: pergunta ao servidor (só leitura) e de novo depois de cada recompensa. */
  useEffect(() => {
    if (!cabe || demonstracaoAtiva()) return;
    let vivo = true;
    const ler = () =>
      void minutosGanhosHoje().then((r) => {
        if (vivo && r.ok !== false) setRestantes(r.restantes);
      });
    ler();
    window.addEventListener('babel:recompensa-anuncio', ler);
    return () => {
      vivo = false;
      window.removeEventListener('babel:recompensa-anuncio', ler);
    };
  }, [cabe]);

  if (!cabe || restantes === 0) return null;
  return (
    <div data-testid="oferta-de-minutos-premiados" style={{ margin: '12px 0 0' }}>
      <p style={{ margin: '0 0 6px' }}>
        {t('Se quiser, veja um anúncio e ganhe mais {min} min de Ao vivo hoje. É opcional.', {
          min: String(MINUTOS_AO_VIVO.premiado.min),
        })}
      </p>
      <EspacoDeAnuncio espaco={ESPACO_DOS_MINUTOS} formato="premiado" />
    </div>
  );
}
