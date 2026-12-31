import React, { type ComponentProps, type ReactNode, useEffect, useId, useRef, useState } from 'react';

import type { MarcaNaLinha } from '../../../core/assistente/telaDoAssistente';
import { noComputador } from '../../../lib/dispositivo/telaNovaDoQuest';
import { t } from '../../../lib/i18n';
import { direcaoDoTexto } from '../../../lib/languages';
import { comNomeDoPlano, planoDoInterprete } from '../../../lib/planoDeEntrada';
import { sentir } from '../../../lib/polimento/sentidos';
import { nivelDoSom } from '../../../lib/sinal/cenas';
import { FORMA_MS, useObjetoDaFala } from '../../../lib/sinal/useObjetoDaFala';
import CenaSinal from '../../sinal/CenaSinal';
import FolhaDasVozes from '../../voz/FolhaDasVozes';
import {
  CartaoDaMarca,
  ComparacaoNaPagina,
  CorrecaoNaPagina,
  SugestaoParaLer,
} from '../captura/assistente/AssistenteNaPagina';
import { TextoComMarcas } from '../captura/assistente/TextoComMarcas';
import type ConversaDoPrototipo from '../captura/interprete/ConversaDoPrototipo';
import type { MetadeDaConversa } from '../captura/interprete/ConversaDoPrototipo';
import { SeletorDoAoVivo } from './AoVivoSinal';
import { Item, Painel, TelaSinal } from './pecas';

type Props = ComponentProps<typeof ConversaDoPrototipo>;

/** Quantas falas cada coluna guarda à vista; as de antes ficam em "Ver a conversa toda". */
const A_VISTA = 4;

const quem = (dono: MetadeDaConversa['dono']) => (dono === 'meu' ? t('Você') : t('A outra pessoa'));

/** O relógio da conversa: conta enquanto ela está em curso. */
function Relogio() {
  const [s, setS] = useState(0);
  useEffect(() => {
    const r = window.setInterval(() => setS((v) => v + 1), 1000);
    return () => window.clearInterval(r);
  }, []);
  return (
    <time className="st-sm">
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}
    </time>
  );
}

/**
 * A CONVERSA NO DESENHO DO SINAL (flag `visual_sinal`; protótipo "Frasy Sinal", modo Conversar): as duas vozes numa onda de duas
 * cores, no alto, e embaixo uma coluna para cada pessoa, no idioma dela. O que é dela fica claro; o que veio da outra, traduzido,
 * na cor da casa. As propriedades são as de `ConversaDoPrototipo` (quem conversa é o motor de sempre: a tela pronta, a conversa
 * em curso e a virtual); o que era botão na faixa do meio mora em "Ajustes".
 *
 * No celular deitado entre duas pessoas, a coluna da outra continua virada para ela.
 */
export default function ConversaSinal({
  cima,
  baixo,
  escuta,
  automatico,
  modos,
  lista,
  voz,
  vozes,
  aviso,
  aoConhecerOPremium,
  acaoDoAviso,
  aoTrocarLados,
  aoVirtual,
  aoEscolherIdioma,
  aoRepetir,
  aoPararVoz,
  aoSair,
  emDialogo = false,
  comTrilho = !emDialogo,
  fase,
  testid = 'modo-interprete',
  rotulo,
  rotuloDeSair,
  assistente,
  avatares,
  janelaFlutuante,
  aoLegendar,
  children,
}: Props) {
  const idDaLista = useId();
  const [marcaAberta, setMarcaAberta] = useState<{ marca: MarcaNaLinha; lang?: string } | null>(null);
  const [escolhendoVoz, setEscolhendoVoz] = useState(false);
  const emColunas = noComputador();
  const lados = emColunas ? [baixo, cima] : [cima, baixo];
  /** Ninguém falou ainda: a tela é o convite. */
  const pronta = !lista.bolhas.length && lados.every((m) => m.frase.tipo === 'dica');
  const falando = baixo.ouvindo && !escuta ? baixo : cima.ouvindo && !escuta ? cima : null;
  const ouvindo = !!escuta?.ouvindo || !!falando;
  const estado = lados.map((m) => m.status).find(Boolean);
  /* O que está sendo dito agora (ou acabou de ser): o lado de quem disse vira cada objeto da fala. */
  const viva = lados.find((m) => m.frase.tipo === 'fala' && m.frase.aoVivo);
  const ultima = lista.bolhas.at(-1);
  const dita =
    viva && viva.frase.tipo === 'fala'
      ? {
          id: `viva-${viva.dono}-${lista.bolhas.length}`,
          texto: viva.frase.texto,
          lang: viva.frase.lang ?? viva.lang,
          dono: viva.dono,
        }
      : ultima
        ? {
            id: ultima.id,
            texto: ultima.fala,
            lang: ultima.lang ?? lados.find((m) => m.dono === ultima.dono)?.lang ?? '',
            dono: ultima.dono,
          }
        : null;
  const objeto = useObjetoDaFala(dita);

  const marcado = (texto: string, lang: string | undefined, id: string | undefined): ReactNode =>
    assistente ? (
      <TextoComMarcas
        texto={texto}
        lang={lang}
        marcas={id ? assistente.marcas.get(id) : undefined}
        interativa
        aoAbrir={(marca) => setMarcaAberta({ marca, lang })}
      />
    ) : (
      texto
    );
  const responder = (id: string | undefined) =>
    assistente?.aoComoRespondo && id && assistente.responderA === id ? (
      <button
        type="button"
        className="st-b o p"
        data-para={id}
        aria-keyshortcuts="Alt+R"
        title={`${t('Sugestões para você responder com as suas palavras')} (Alt+R)`}
        onClick={() => assistente.aoComoRespondo?.(id)}
        data-testid="como-respondo-interprete"
      >
        {t('Como respondo?')}
      </button>
    ) : null;
  const daMinhaFala = (id: string, fala: string, lang: string | undefined) =>
    assistente && (
      <>
        <CorrecaoNaPagina correcao={assistente.correcoes.get(id)} lang={lang} />
        {assistente.ensaios?.get(id) && (
          <ComparacaoNaPagina falado={fala} sugestao={assistente.ensaios.get(id) as string} lang={lang} />
        )}
      </>
    );

  /** O que a coluna diz agora além das falas prontas: a que está sendo dita, a que espera conferência, a dica. */
  const agora = (m: MetadeDaConversa) => {
    const f = m.frase;
    if (f.tipo === 'fala')
      return f.aoVivo || !lista.bolhas.some((b) => b.id === f.id) ? (
        <li lang={f.lang} dir={direcaoDoTexto(f.lang)} data-ao-vivo={f.aoVivo ? '' : undefined}>
          {f.texto}
        </li>
      ) : null;
    if (f.tipo === 'traducao')
      return lista.bolhas.some((b) => b.id === f.id) ? null : (
        <>
          <li className="t" lang={f.lang} dir={direcaoDoTexto(f.lang)}>
            {f.traducao}
          </li>
          {f.original && (
            <li className="q" lang={f.langDoOriginal} dir={direcaoDoTexto(f.langDoOriginal)}>
              {marcado(f.original, f.langDoOriginal, f.id)}
            </li>
          )}
        </>
      );
    if (f.tipo === 'foraDoPar')
      return (
        <li data-testid={`fora-do-par-${m.lado}`}>
          <em>{f.texto}</em>
        </li>
      );
    if (f.tipo === 'conferir')
      return (
        <li data-testid={`conferir-${m.lado}`}>
          <small>{t('O app entendeu:')}</small>
          <span lang={f.lang} dir={direcaoDoTexto(f.lang)}>
            {f.texto}
          </span>
          <span className="st-acoes">
            <button type="button" className="st-b p" onClick={f.aoLer}>
              {t('Ler a tradução')}
            </button>
            <button type="button" className="st-b o p" onClick={f.aoCorrigir}>
              {t('Corrigir')}
            </button>
            <button type="button" className="st-lk" onClick={f.aoDescartar}>
              {t('Descartar')}
            </button>
          </span>
        </li>
      );
    return null;
  };

  const quemComeca = (m: MetadeDaConversa) =>
    pronta && emColunas && !m.ouvindo && !m.travado
      ? m.dono === 'meu'
        ? t('Eu começo')
        : t('A outra pessoa começa')
      : null;
  const falar = (m: MetadeDaConversa, classe = 'st-b') => (
    <button
      type="button"
      className={classe}
      data-ouvindo={m.ouvindo ? '' : undefined}
      aria-pressed={m.ouvindo}
      aria-label={quemComeca(m) ? `${quemComeca(m)}. ${m.rotuloParaLeitor}` : m.rotuloParaLeitor}
      disabled={m.travado}
      onClick={() => {
        if (!m.ouvindo) sentir('grava');
        m.aoFalar();
      }}
      data-sfx="none"
      data-testid={`falar-${m.lado}`}
    >
      {/* antes da primeira fala os dois botões ficam lado a lado: cada um diz quem começa */}
      {quemComeca(m) ?? m.rotulo}
      {emColunas && m.atalho && <kbd aria-hidden>{m.atalho}</kbd>}
    </button>
  );
  const ouvir = (classe: string, texto = escuta?.rotulo) =>
    escuta && (
      <button
        type="button"
        className={classe}
        data-ouvindo={escuta.ouvindo ? '' : undefined}
        aria-pressed={escuta.ouvindo}
        aria-label={`${texto}. ${escuta.rotuloParaLeitor}`}
        onClick={() => {
          if (!escuta.ouvindo) sentir('grava');
          escuta.aoTocar();
        }}
        data-sfx="none"
        data-testid="escuta-automatica"
      >
        {texto}
      </button>
    );

  const coluna = (m: MetadeDaConversa) => (
    <section
      key={m.dono}
      className="st-voz"
      data-lado={m.dono}
      data-virada={!emColunas && m === cima ? '' : undefined}
      aria-label={t('Lado de quem fala {idioma}', { idioma: m.nome })}
      data-testid={`interprete-${m.lado}`}
    >
      <h2>
        {quem(m.dono)}
        {!emColunas && <span>{m.nome}</span>}
      </h2>
      {m.estadoNoTopo}
      {m.avatar && (
        <div className="st-avatar" data-testid={`avatar-${m.lado}`}>
          {m.avatar}
        </div>
      )}
      {m.soletracao}
      <ol aria-live="polite">
        {lista.bolhas.slice(-A_VISTA).map((b) => {
          const dela = b.dono === m.dono;
          return (
            <li key={b.id} className={dela ? undefined : 't'} dir="auto" lang={dela ? b.lang : m.lang} data-fala={b.id}>
              {dela ? (b.dono === 'outro' ? marcado(b.fala, b.lang, b.id) : b.fala) : b.traducao || b.fala}
            </li>
          );
        })}
        {agora(m)}
        {pronta && !emColunas && <li className="q">{m.frase.tipo === 'dica' && m.frase.texto}</li>}
      </ol>
      {assistente && m.dono === 'meu' && (
        <>
          {m.frase.tipo === 'traducao' && responder(m.frase.id)}
          {m.frase.tipo === 'fala' &&
            !m.frase.aoVivo &&
            m.frase.id &&
            daMinhaFala(m.frase.id, m.frase.texto, m.frase.lang)}
          {assistente.ensaiando && (
            <SugestaoParaLer {...assistente.ensaiando} aoCancelar={assistente.aoCancelarEnsaio} />
          )}
        </>
      )}
      {!pronta && (
        <div className="st-voz-pe">
          {!escuta && falar(m, m.ouvindo ? 'st-b' : 'st-b o')}
          {!m.semVoz && m.lendo && aoPararVoz && (
            <button type="button" className="st-lk" onClick={aoPararVoz}>
              {t('Parar a voz')}
            </button>
          )}
          {!m.semVoz && !m.lendo && m.podeRepetir && aoRepetir && (
            <button type="button" className="st-lk" aria-label={t('Repetir a tradução')} onClick={aoRepetir}>
              {t('Ouvir de novo')}
            </button>
          )}
        </div>
      )}
      {!emColunas && pronta && !escuta && falar(m, 'st-b')}
    </section>
  );

  const ligado = (v: boolean) => (v ? t('Ligado') : t('Desligado'));
  const gatilhoDoAutomatico = useRef<HTMLSpanElement>(null);
  const ajustes = (
    <Painel rotulo={t('Ajustes')} classe="st-lk e" nome="ajustes-da-conversa">
      {automatico && (
        <Item
          nome="modo-automatico"
          detalhe={automatico.comCadeado ? t('Em outro plano') : ligado(automatico.ligado)}
          aoClicar={() => automatico.aoTocar(gatilhoDoAutomatico.current ?? document.body)}
        >
          {t('Reconhecer quem fala')}
        </Item>
      )}
      {modos?.map((m) => (
        <Item key={m.id} nome={m.id} detalhe={ligado(m.ligado)} aoClicar={m.aoTocar}>
          {m.rotulo}
        </Item>
      ))}
      {aoEscolherIdioma && <Item aoClicar={aoEscolherIdioma}>{t('Idiomas')}</Item>}
      <Item aoClicar={aoTrocarLados}>{t('Trocar os lados')}</Item>
      {vozes ? (
        <Item nome="voz-em-uso" detalhe={voz.rotulo} aoClicar={() => setEscolhendoVoz(true)}>
          {t('Voz que lê')}
        </Item>
      ) : (
        <p className="st-sm">{voz.rotulo}</p>
      )}
      {janelaFlutuante && (
        <Item nome="janela-flutuante" detalhe="Alt+L" aoClicar={janelaFlutuante.aoAlternar}>
          {janelaFlutuante.aberta ? t('Fechar a janela flutuante') : t('Janela flutuante')}
        </Item>
      )}
      {aoVirtual && (
        <Item nome="abrir-conversa-virtual" aoClicar={aoVirtual}>
          {t('Traduzir uma chamada')}
        </Item>
      )}
    </Painel>
  );

  return (
    <TelaSinal
      nome="conversa"
      aria-label={rotulo ?? t('Modo intérprete')}
      {...(emDialogo ? { role: 'dialog', ...(comTrilho ? {} : { 'aria-modal': true }) } : {})}
      data-testid={testid}
      data-fase={fase}
      data-pagina={comTrilho ? '' : undefined}
      data-em-curso={emDialogo ? '' : undefined}
      data-colunas={emColunas ? '' : undefined}
      barra={
        <>
          {aoLegendar && <SeletorDoAoVivo em="interprete" aoTrocar={aoLegendar} />}
          {aoEscolherIdioma ? (
            <button
              type="button"
              className="st-lk"
              aria-label={t('{a} e {b}. Trocar os idiomas', { a: baixo.nome, b: cima.nome })}
              onClick={aoEscolherIdioma}
            >
              {t('{a} e {b}', { a: baixo.nome, b: cima.nome })}
            </button>
          ) : (
            <span className="st-sm">{t('{a} e {b}', { a: baixo.nome, b: cima.nome })}</span>
          )}
          {emDialogo && (
            <>
              <span className="st-est" data-quieto={ouvindo ? undefined : ''} role="status">
                <i aria-hidden />
                <b>
                  {falando
                    ? falando.dono === 'meu'
                      ? t('Você fala')
                      : t('A outra pessoa fala')
                    : estado || (ouvindo ? t('Ouvindo a conversa…') : t('Parado'))}
                </b>
              </span>
              <Relogio />
            </>
          )}
          <span ref={gatilhoDoAutomatico} className="e" />
          {avatares && <span className="st-cru">{avatares.botao}</span>}
          {(lista.bolhas.length > 0 || lista.conteudo || lista.aberta) && (
            <button
              type="button"
              className="st-lk"
              aria-expanded={lista.aberta}
              aria-controls={lista.aberta ? idDaLista : undefined}
              onClick={lista.aoAlternar}
              data-testid="tela-conversa"
            >
              {lista.aberta ? t('Voltar às duas vozes') : t('Ver a conversa toda')}
            </button>
          )}
          {ajustes}
          {emDialogo && (
            <button
              type="button"
              className="st-b o p"
              aria-label={rotuloDeSair}
              onClick={aoSair}
              data-testid="sair-da-conversa"
            >
              {t('Encerrar')}
            </button>
          )}
        </>
      }
    >
      <div className="st-avisos-do-vivo">
        {(aviso || aoConhecerOPremium || acaoDoAviso) && (
          <p>
            <span role="status" data-testid="aviso-do-interprete">
              {aviso}
            </span>{' '}
            {aoConhecerOPremium && (
              <button type="button" className="st-lk" onClick={aoConhecerOPremium}>
                {comNomeDoPlano(t('Conhecer o Premium'), planoDoInterprete())}
              </button>
            )}
            {acaoDoAviso && (
              <button type="button" className="st-lk" onClick={acaoDoAviso.aoTocar} data-testid="acao-do-aviso">
                {acaoDoAviso.rotulo}
              </button>
            )}
          </p>
        )}
        {avatares?.linha}
      </div>
      {lista.aberta ? (
        <section id={idDaLista} className="st-toda" aria-label={t('Conversa')} data-testid="interprete-conversa">
          <div className="st-toda-topo">
            <h1>{t('A conversa toda')}</h1>
            {lista.topo}
            <button
              type="button"
              className="st-b o p e"
              onClick={lista.aoExportar}
              disabled={lista.podeExportar === false}
              data-testid="exportar-conversa"
            >
              {t('Exportar')}
            </button>
          </div>
          <div className="st-toda-falas">
            {lista.conteudo ||
              (lista.bolhas.length ? (
                lista.bolhas.map((b) => (
                  <article key={b.id} data-lado={b.dono} data-bolha={b.id}>
                    <h3>{quem(b.dono)}</h3>
                    <p dir="auto" lang={b.lang}>
                      {b.dono === 'outro' ? marcado(b.fala, b.lang, b.id) : b.fala}
                    </p>
                    <p className="t" dir="auto">
                      {b.traducao}
                    </p>
                    {b.dono === 'meu' ? daMinhaFala(b.id, b.fala, b.lang) : responder(b.id)}
                  </article>
                ))
              ) : (
                <p className="st-sm">{t('A conversa aparece aqui conforme vocês falam.')}</p>
              ))}
            {assistente?.ensaiando && (
              <SugestaoParaLer {...assistente.ensaiando} aoCancelar={assistente.aoCancelarEnsaio} />
            )}
          </div>
        </section>
      ) : pronta && emColunas ? (
        <>
          <CenaSinal className="st-cena-cheia" sutil nivel={nivelDoSom} cena={{ tipo: 'duo', quem: 0, meu: -1 }} />
          <div className="st-pe-centro" data-testid={`interprete-${baixo.lado}`}>
            <h1>
              {ouvindo ? (falando?.dono === 'meu' ? t('Pode falar') : t('Podem falar')) : t('Pronto para conversar')}
            </h1>
            {baixo.soletracao}
            {(baixo.avatar || cima.avatar) && (
              <div className="st-avatares">
                {baixo.avatar}
                {cima.avatar}
              </div>
            )}
            <p>{baixo.frase.tipo === 'dica' && baixo.frase.texto}</p>
            {escuta ? (
              ouvir('st-b g', emDialogo ? escuta.rotulo : t('Começar'))
            ) : (
              <div className="st-acoes">
                {falar(baixo, 'st-b')}
                {falar(cima, 'st-b o')}
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="st-duo">
          <CenaSinal
            className="st-duo-onda"
            sutil
            nivel={nivelDoSom}
            ms={FORMA_MS}
            cena={{
              tipo: 'duo',
              quem: baixo.ouvindo && !escuta ? -1 : cima.ouvindo && !escuta ? 1 : 0,
              meu: baixo.dono === 'meu' ? -1 : 1,
              ...(objeto && dita ? { objeto: { nome: objeto.nome, lado: dita.dono === baixo.dono ? -1 : 1 } } : {}),
            }}
          />
          {lados.map(coluna)}
          {escuta && <div className="st-duo-pe">{ouvir('st-b')}</div>}
        </div>
      )}
      {children}
      {marcaAberta && (
        <CartaoDaMarca marca={marcaAberta.marca} lang={marcaAberta.lang} aoFechar={() => setMarcaAberta(null)} />
      )}
      {vozes && escolhendoVoz && (
        <FolhaDasVozes
          lados={vozes.lados}
          {...(vozes.porFalante ? { porFalante: vozes.porFalante } : {})}
          aoFechar={() => setEscolhendoVoz(false)}
        />
      )}
      {avatares?.painel({ escolherVoz: vozes ? () => setEscolhendoVoz(true) : undefined })}
    </TelaSinal>
  );
}
