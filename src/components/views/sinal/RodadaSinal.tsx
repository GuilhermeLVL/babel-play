import '../../../styles/movimentoJogos.css';

import React, { type ComponentProps, useEffect, useLayoutEffect, useRef } from 'react';

import { useRevisaoEmCurso } from '../../../lib/anuncios/pausas';
import { t, tp } from '../../../lib/i18n';
import { subirNumeros } from '../../../lib/polimento/numeros';
import { responderNaPeca } from '../../../lib/polimento/resposta';
import {
  armarDeslize,
  assentarCarta,
  chegarCarta,
  revelarResposta,
  sairComNota,
  VOLTA_SE_NAO_TROCAR_MS,
} from '../../../lib/polimento/rodadaSinal';
import { sentir } from '../../../lib/polimento/sentidos';
import { cabeNoPalco, reagirNoPalco } from '../../../lib/sinal/cenas';
import { jeitoAgora } from '../../../lib/sinal/gosto';
import { guia } from '../../../lib/sinal/guia';
import FraseComLacuna from '../../FraseComLacuna';
import CenaSinal from '../../sinal/CenaSinal';
import OndaDoProgresso from '../../sinal/OndaDoProgresso';
import { FraseMarcada } from '../revisao/enxuta/pecas';
import type { FimDaRodadaNoQuest, NotaDoQuest, RodadaDoQuest } from '../revisao/quest/RevisaoDoQuest';
import CenaDaRodada from './CenaDaRodada';
import { Numeros, Seg, TelaSinal } from './pecas';

/**
 * A RODADA NO DESENHO DO SINAL (flag `visual_sinal`; protótipo "Frasy Sinal"): a barra com o progresso em forma de onda, a
 * palavra escrita no ar, a frase de onde ela veio e um botão; no verso, a tradução e as quatro notas. Mesmos dados e mesmas
 * funções de `RodadaDoQuest` (quem manda é `Study.tsx`); o resto das ações continua na folha de "Mais opções".
 */
export default function RodadaSinal({
  titulo,
  rotulo,
  indice,
  total,
  direcao,
  cartao,
  frase,
  idioma,
  onde,
  aviso,
  formato,
  lacuna = false,
  notas,
  mostrandoResposta,
  aoMostrarResposta,
  tocando,
  aoOuvirOriginal,
  aoOuvir,
  traducaoDaFrase,
  achadaEm,
  aoJuntarCena,
  aoAbrirSessao,
  aoMinhaVoz,
  tentativa,
  aoDigitar,
  verificado,
  certo,
  aoVerificar,
  alternativas,
  aoEscolher,
  aoAvancar,
  consequencia,
  producao,
  podeDesfazer,
  aoDesfazer,
  aoMais,
  aoVoltar,
  aoAdiar,
  aoPalavras,
  atalhos = false,
  children,
}: ComponentProps<typeof RodadaDoQuest>) {
  /* A sessão está na tela: nenhum anúncio até o fim dela (política de anúncios, `revisao_em_andamento`). */
  useRevisaoEmCurso();
  const lembrar = formato === 'cloze';
  const verso = mostrandoResposta || verificado;
  const escondida = lacuna || formato === 'mc';
  const noPalco = cabeNoPalco(verso && !escondida ? cartao.translation : cartao.word) || (escondida && !verso);
  const ouvir = aoOuvirOriginal ?? aoOuvir;

  /* O MOVIMENTO DA RODADA (`lib/polimento/rodadaSinal.ts`). As duas metades da carta são sempre os mesmos elementos: o React
     troca o que está escrito, e aqui se diz de onde o novo chega. */
  const toque = useRef<HTMLDivElement>(null);
  const pe = useRef<HTMLDivElement>(null);
  const naTela = () => (toque.current && pe.current ? { toque: toque.current, pe: pe.current } : null);
  const voltar = useRef(0);
  const chave = `${indice}:${cartao.id}`;
  const antes = useRef({ chave, verso });
  useLayoutEffect(() => {
    const era = antes.current;
    antes.current = { chave, verso };
    const c = naTela();
    if (!c || (era.chave === chave && era.verso === verso)) return;
    window.clearTimeout(voltar.current);
    if (era.chave !== chave) chegarCarta(c, direcao === -1);
    else if (verso) {
      revelarResposta(c);
      /* escrever ou escolher tem certo e errado, e o veredito responde no jeito do tema (em "lembrar", quem julga é a pessoa) */
      if (verificado) responderNaPeca(c.pe.querySelector('.st-veredito b'), certo, jeitoAgora().resposta);
    }
  }, [chave, verso, direcao, verificado, certo]);
  useEffect(() => () => window.clearTimeout(voltar.current), []);

  const darNota = (n: NotaDoQuest, origem: Element | null, jaSaiu = false) => {
    const c = naTela();
    if (c && !jaSaiu) sairComNota(c, n.classe === 'e' ? -1 : 1, origem);
    /* A nota não gravou e a carta é a mesma: ela volta ao lugar, sem ficar meio apagada na tela. */
    window.clearTimeout(voltar.current);
    voltar.current = window.setTimeout(() => {
      const mesma = naTela();
      if (mesma) assentarCarta(mesma);
    }, VOLTA_SE_NAO_TROCAR_MS);
    reagirNoPalco(n.classe === 'e' ? 'errou' : 'lembrou');
    sentir(n.classe === 'e' ? 'desliga' : n.classe === 'd' ? 'aba' : 'liga');
    n.aoDar(origem);
  };

  /* No toque: na frente, tocar mostra; no verso, a carta segue o dedo, e para a direita é "lembrei", para a esquerda, "errei". */
  const gesto = useRef({ lembrar, verso, notas, aoMostrarResposta, darNota });
  gesto.current = { lembrar, verso, notas, aoMostrarResposta, darNota };
  const comExercicio = formato === 'active-production';
  useEffect(() => {
    const c = naTela();
    if (!c) return;
    return armarDeslize(c, {
      pode: () => gesto.current.lembrar,
      verso: () => gesto.current.verso,
      aoMostrar: () => gesto.current.aoMostrarResposta(),
      aoDarNota: (classe) => {
        const n = gesto.current.notas.find((x) => x.classe === classe);
        if (n) gesto.current.darNota(n, null, true);
        else assentarCarta(c);
      },
    });
  }, [comExercicio]);

  const linhaDaFrase = !frase ? null : formato === 'mc' ? (
    <p className="st-frase" lang={idioma}>
      <FraseComLacuna sentence={frase || cartao.sentence} word={cartao.word} />
    </p>
  ) : (
    <p className="st-frase" lang={idioma} data-testid={lacuna && !verso ? 'frase-com-lacuna' : undefined}>
      <FraseMarcada frase={frase} palavra={cartao.word} modo={lacuna && !verso ? 'vao' : undefined} />
    </p>
  );
  const pista = formato === 'mc' || (lacuna && !verso) ? cartao.translation : verso ? traducaoDaFrase : '';

  return (
    <TelaSinal
      nome="rodada"
      data-testid="revisao-no-quest"
      data-estado="rodada"
      data-formato={formato}
      data-cx-lado={verso ? 'verso' : 'frente'}
      barra={
        <>
          <Seg
            rotulo={t('Cartões')}
            valor="hoje"
            opcoes={[
              { id: 'hoje', rotulo: t('Hoje') },
              { id: 'palavras', rotulo: t('Palavras') },
            ]}
            aoTrocar={(id) => (id === 'hoje' ? aoVoltar() : (aoPalavras ?? aoVoltar)())}
          />
          <span className="st-conta">{t('{n} de {total}', { n: Math.min(indice + 1, total), total })}</span>
          <OndaDoProgresso
            classe="st-progresso"
            feito={indice}
            total={total}
            rotulo={t('Progresso da sessão: {rotulo}', { rotulo })}
          />
          <button type="button" className="st-lk" disabled={!podeDesfazer} onClick={aoDesfazer}>
            {t('Desfazer')}
          </button>
        </>
      }
    >
      {aviso && (
        <p className="st-aviso" role="status">
          {aviso.tipo === 'dificil' ? (
            <>
              <span>
                <b lang={aviso.idioma}>{aviso.palavra}</b> {t('não está entrando.')}
              </span>
              <button type="button" className="st-lk st-my" onClick={aviso.aoVerSaidas}>
                {t('Tentar de outro jeito')}
              </button>
              <button type="button" className="st-lk" onClick={aviso.aoDispensar}>
                {t('Agora não')}
              </button>
            </>
          ) : (
            <>
              <span>
                <b>{t('Sem rede.')}</b>{' '}
                {tp(aviso.pendentes, '{n} nota não foi gravada', '{n} notas não foram gravadas')}.
              </span>
              <button type="button" className="st-lk st-my" onClick={aviso.aoTentar}>
                {t('Tentar de novo')}
              </button>
            </>
          )}
        </p>
      )}
      <h1 className="sr">{titulo}</h1>
      {formato === 'active-production' ? (
        <div className="st-exercicio">{producao}</div>
      ) : (
        <>
          <div ref={toque} className="st-toque">
            <CenaDaRodada className="st-cena-cheia" cartao={cartao} verso={verso} escondida={escondida} />
            {/* o que as partículas escrevem fica em letra só para o leitor de tela, e à vista quando não cabe no palco */}
            {!(escondida && !verso) && (
              <h2 className={noPalco ? 'st-escrita' : 'st-escrita a-vista'} lang={verso ? undefined : idioma}>
                {verso && !escondida ? cartao.translation : cartao.word}
              </h2>
            )}
          </div>
          <div ref={pe} className="st-pe-centro" data-ct-carta={cartao.id}>
            {verso && !escondida && (
              <p className="st-da-frente" lang={idioma}>
                {cartao.word}
                {cartao.phonetics && <small>{cartao.phonetics}</small>}
              </p>
            )}
            {linhaDaFrase}
            <p className="st-trad">{pista}</p>
            {verso && cartao.explanation && <p className="st-explica">{cartao.explanation}</p>}
            {formato === 'typing' && !verificado ? (
              <form
                className="st-escrever"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (tentativa.trim()) aoVerificar();
                }}
              >
                <input
                  id="rev-digitar"
                  type="text"
                  autoComplete="off"
                  autoCapitalize="off"
                  aria-label={t('Digite a tradução')}
                  placeholder={t('Escreva a tradução')}
                  value={tentativa}
                  autoFocus={atalhos}
                  onChange={(e) => aoDigitar(e.target.value)}
                />
                <button type="submit" className="st-b" disabled={!tentativa.trim()}>
                  {t('Conferir')}
                </button>
              </form>
            ) : formato === 'mc' && !verificado ? (
              <div className="st-notas" role="group" aria-label={t('Qual palavra completa a frase')}>
                {alternativas.map((o, i) => (
                  <button key={i} type="button" className="st-b o" lang={idioma} onClick={() => aoEscolher(o)}>
                    {o}
                  </button>
                ))}
              </div>
            ) : !lembrar ? (
              <div className="st-notas" data-certo={certo}>
                <p className={certo ? 'st-veredito' : 'st-veredito nao'} role="status">
                  <b>{certo ? t('Isso mesmo.') : t('Não foi dessa vez.')}</b>
                  {!certo && tentativa && <span>{t('Você respondeu “{resposta}”.', { resposta: tentativa })}</span>}
                  {consequencia && <span>{consequencia}</span>}
                </p>
                <button
                  type="button"
                  className="st-b g"
                  autoFocus={atalhos}
                  onClick={(e) => aoAvancar(e.currentTarget)}
                >
                  {t('Avançar')}
                </button>
              </div>
            ) : !mostrandoResposta ? (
              <div className="st-notas">
                <button
                  type="button"
                  className="st-b g st-mostrar"
                  onClick={aoMostrarResposta}
                  {...guia('cartoes-mostrar', t('Tente lembrar e toque aqui'), { espera: 16 })}
                >
                  {t('Mostrar')}
                </button>
              </div>
            ) : (
              <div className="st-notas" role="group" aria-label={t('Quão fácil foi lembrar')}>
                {notas.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    className={n.classe === 'b' ? 'st-b' : 'st-b o'}
                    data-nota={n.classe}
                    title={n.tecla ? t('Tecla {tecla}', { tecla: n.tecla }) : undefined}
                    onClick={(e) => darNota(n, e.currentTarget)}
                  >
                    {n.rotulo}
                    <small>{n.detalhe}</small>
                  </button>
                ))}
              </div>
            )}
            <div className="st-mi">
              {ouvir && (
                <button type="button" className="st-lk" aria-pressed={!!tocando} onClick={ouvir}>
                  {aoOuvirOriginal ? t('Ouvir a fala original') : t('Ouvir')}
                </button>
              )}
              {verso && aoMinhaVoz && (
                <button type="button" className="st-lk" onClick={aoMinhaVoz}>
                  {t('Gravar a minha voz')}
                </button>
              )}
              {verso && aoAbrirSessao && onde?.tipo === 'sessao' && (
                <button type="button" className="st-lk" title={onde.texto} onClick={aoAbrirSessao}>
                  {t('Abrir a gravação')}
                </button>
              )}
              {verso && achadaEm && aoJuntarCena && (
                <button type="button" className="st-lk" title={achadaEm} onClick={aoJuntarCena}>
                  {t('Usar a frase da sua gravação')}
                </button>
              )}
              {aoAdiar && (
                <button type="button" className="st-lk" onClick={aoAdiar}>
                  {t('Deixar para amanhã')}
                </button>
              )}
              <button type="button" className="st-lk" onClick={aoMais}>
                {t('Mais opções')}
              </button>
            </div>
          </div>
        </>
      )}
      {children}
    </TelaSinal>
  );
}

/** As partículas levam 1,3 s para formar o troféu (`palcoDoApp.ts`): o pulo vem com ele de pé. */
const TROFEU_PRONTO_MS = 1350;

/** O FIM DA RODADA no desenho do Sinal: o troféu, três números, o que escapou e o próximo passo. */
export function FimSinal({
  titulo,
  feitoEm,
  proximo,
  cartoes,
  lembradas,
  tempo,
  grupos,
  missao,
  sequencia,
  escaparam,
  podeDesfazer,
  aoDesfazer,
  aoPraticar,
  aoAbrirPalavra,
  aoVoltar,
  semRede,
  children,
}: ComponentProps<typeof FimDaRodadaNoQuest>) {
  /* Os números sobem um depois do outro, e o troféu dá um pulo quando a rodada foi boa. Os botões já estão prontos desde o
     primeiro quadro: comemorar não segura ninguém. */
  const pe = useRef<HTMLDivElement>(null);
  const boa = !escaparam;
  useLayoutEffect(
    () => (pe.current ? subirNumeros(pe.current.querySelectorAll<HTMLElement>('.st-nm dd')) : undefined),
    [],
  );
  useEffect(() => {
    if (!boa) return;
    const pulo = window.setTimeout(() => reagirNoPalco('lembrou'), TROFEU_PRONTO_MS);
    return () => window.clearTimeout(pulo);
  }, [boa]);
  return (
    <TelaSinal
      nome="fim-da-rodada"
      data-testid="revisao-no-quest"
      data-estado="fim"
      barra={
        <>
          <Seg rotulo={t('Cartões')} valor="hoje" opcoes={[{ id: 'hoje', rotulo: t('Hoje') }]} aoTrocar={aoVoltar} />
          <button type="button" className="st-lk e" disabled={!podeDesfazer} onClick={aoDesfazer}>
            {t('Desfazer')}
          </button>
        </>
      }
    >
      {semRede && (
        <p className="st-aviso" role="alert" data-testid="nota-nao-gravada">
          <span>
            <b>{t('Nota não gravada.')}</b>{' '}
            {tp(
              semRede.pendentes,
              '{n} nota não chegou ao servidor. Se você sair agora, ela se perde.',
              '{n} notas não chegaram ao servidor. Se você sair agora, elas se perdem.',
            )}
          </span>
          <button type="button" className="st-lk st-my" onClick={semRede.aoTentar}>
            {t('Tentar de novo')}
          </button>
        </p>
      )}
      <CenaSinal className="st-cena-cheia" cena={{ tipo: 'objeto', nome: 'trofeu' }} />
      <div ref={pe} className="st-pe-centro">
        <h1>{titulo}</h1>
        <p>
          {feitoEm} {proximo}
        </p>
        <Numeros
          itens={[
            [cartoes, tp(cartoes, 'cartão', 'cartões')],
            [lembradas, t('lembradas')],
            [tempo, t('de estudo')],
            !!sequencia && [sequencia, t('de sequência')],
          ]}
        />
        {missao && <p className="st-sm">{missao}</p>}
        {grupos.map((g) => (
          <div key={g.classe} className="st-mudou">
            <span>{g.titulo}</span>
            {g.palavras.map((p) => (
              <button
                key={p.id}
                type="button"
                className="st-lk"
                lang={p.idioma}
                disabled={!aoAbrirPalavra}
                onClick={() => aoAbrirPalavra?.(p.id)}
              >
                {p.palavra}
              </button>
            ))}
          </div>
        ))}
        <div className="st-notas">
          {aoPraticar && (
            <button type="button" className="st-b" onClick={aoPraticar}>
              {escaparam
                ? tp(escaparam, 'Praticar a que escapou', 'Praticar as {n} que escaparam')
                : t('Praticar de outro jeito')}
            </button>
          )}
          <button type="button" className={aoPraticar ? 'st-b o' : 'st-b'} onClick={aoVoltar}>
            {t('Voltar aos Cartões')}
          </button>
        </div>
      </div>
      {children}
    </TelaSinal>
  );
}
