import React, { type ComponentProps, useRef } from 'react';

import { useRevisaoEmCurso } from '../../../lib/anuncios/pausas';
import { t, tp } from '../../../lib/i18n';
import { sentir } from '../../../lib/polimento/sentidos';
import { cabeNoPalco, reagirNoPalco } from '../../../lib/sinal/cenas';
import { guia } from '../../../lib/sinal/guia';
import FraseComLacuna from '../../FraseComLacuna';
import CenaSinal from '../../sinal/CenaSinal';
import OndaDoProgresso from '../../sinal/OndaDoProgresso';
import { FraseMarcada } from '../revisao/enxuta/pecas';
import type { FimDaRodadaNoQuest, NotaDoQuest, RodadaDoQuest } from '../revisao/quest/RevisaoDoQuest';
import CenaDaRodada from './CenaDaRodada';
import { Numeros, Seg, TelaSinal } from './pecas';

/** O quanto o dedo anda para o lado até valer uma nota. */
const DESLIZE = 80;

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

  const darNota = (n: NotaDoQuest, origem: Element | null) => {
    reagirNoPalco(n.classe === 'e' ? 'errou' : 'lembrou');
    sentir(n.classe === 'e' ? 'desliga' : n.classe === 'd' ? 'aba' : 'liga');
    n.aoDar(origem);
  };

  /* No toque: na frente, tocar mostra; no verso, deslizar para a direita é "lembrei" e para a esquerda, "errei". */
  const dedo = useRef<{ x: number; y: number } | null>(null);
  const soltar = (e: React.PointerEvent) => {
    const d = dedo.current;
    dedo.current = null;
    if (!d || e.pointerType !== 'touch' || !lembrar) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!verso) {
      if (Math.hypot(dx, dy) < 12) aoMostrarResposta();
      return;
    }
    if (Math.abs(dx) < DESLIZE || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const n = notas.find((x) => x.classe === (dx > 0 ? 'b' : 'e'));
    if (n) darNota(n, null);
  };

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
          <div
            className="st-toque"
            onPointerDown={(e) => (dedo.current = { x: e.clientX, y: e.clientY })}
            onPointerUp={soltar}
            onPointerCancel={() => (dedo.current = null)}
          >
            <CenaDaRodada className="st-cena-cheia" cartao={cartao} verso={verso} escondida={escondida} />
            {/* o que as partículas escrevem fica em letra só para o leitor de tela, e à vista quando não cabe no palco */}
            {!(escondida && !verso) && (
              <h2 className={noPalco ? 'st-escrita' : 'st-escrita a-vista'} lang={verso ? undefined : idioma}>
                {verso && !escondida ? cartao.translation : cartao.word}
              </h2>
            )}
          </div>
          <div className="st-pe-centro" data-ct-carta={cartao.id}>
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
      <div className="st-pe-centro">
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
