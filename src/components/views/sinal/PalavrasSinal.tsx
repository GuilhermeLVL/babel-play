import { Check } from 'lucide-react';
import React, { type ReactNode, useEffect, useState } from 'react';

import { chanceDeLembrar } from '../../../core/learning/estadoDoCartao';
import { idiomaDoCartao } from '../../../core/texto/idioma';
import { numero, t, tp } from '../../../lib/i18n';
import { useEntradaDaPagina } from '../../../lib/movimento/useEntradaDaPagina';
import { cabeNoPalco } from '../../../lib/sinal/cenas';
import { useDesenhoDaPalavra } from '../../../lib/sinal/palavras';
import { falar } from '../../../lib/tts';
import { haVozPara } from '../../../lib/voz/haVoz';
import type { VocabCard } from '../../../types';
import DesenhoSinal from '../../sinal/DesenhoSinal';
import { FraseMarcada } from '../revisao/enxuta/pecas';
import { borraoDoCartao } from './CenaDaRodada';
import { Filtros, Item, type Opcao, Paginas, Painel, Seg, TelaSinal, useQuantasCabem, VitrineSinal } from './pecas';

/** Quantos filtros ficam à vista; os outros moram em "Mais opções". */
const A_VISTA = ['todos', 'hoje', 'dificeis', 'nova', 'revisao'];
const nomeDoFiltro = (o: Opcao<string>): Opcao<string> =>
  o.id === 'hoje' ? { ...o, rotulo: t('Para hoje') } : o.id === 'revisao' ? { ...o, rotulo: t('Firmando') } : o;

/** O que a chance de lembrar quer dizer, em palavras de gente. */
export const firmeza = (chance: number | null): string =>
  chance === null
    ? t('Ainda sem revisão')
    : chance < 0.3
      ? t('Quase sumindo')
      : chance < 0.55
        ? t('Fraca')
        : chance < 0.8
          ? t('Ficando firme')
          : t('Firme');

/** A altura das barras de uma palavra sem desenho: sempre as mesmas para a mesma palavra. */
const barras = (palavra: string): number[] =>
  Array.from(
    { length: 15 },
    (_, i) =>
      22 +
      78 * Math.abs(Math.sin(palavra.length * 1.7 + (palavra.charCodeAt(i % palavra.length) || 7) * 0.61 + i * 0.9)),
  );

export function RostoDaPalavra({ palavra, idioma }: { palavra: string; idioma: string }) {
  const desenho = useDesenhoDaPalavra(palavra, idioma);
  if (desenho) return <DesenhoSinal nome={desenho} />;
  return (
    <em aria-hidden="true">
      {desenho === null &&
        barras(palavra).map((h, i) => <u key={i} style={{ '--h': `${h}%` } as React.CSSProperties} />)}
    </em>
  );
}

interface Campo {
  valor: string;
  mudar: (v: string) => void;
  aplicar: () => void;
}

/**
 * CARTÕES, PALAVRAS (flag `visual_sinal`; protótipo "Frasy Sinal"): a palavra escolhida em partículas, com a frase, a firmeza
 * e o que fazer com ela; ao lado, a busca, os filtros e as palavras em páginas. A lista, os filtros e as ações em massa são os
 * de `cartoes/Palavras.tsx`; aqui é só o desenho.
 */
export default function PalavrasSinal({
  carregando,
  cartoes,
  total,
  estado,
  estados,
  aoEstado,
  ordem,
  ordens,
  aoOrdem,
  etiqueta,
  etiquetas,
  aoEtiqueta,
  busca,
  aoBuscar,
  aoLimpar,
  rotuloDoConteudo,
  volta,
  origem,
  selecao,
  desfazer,
  aoSaber,
  aoAbrir,
  aoRevisar,
  aoMais,
  aoHoje,
  rodape,
}: {
  carregando: boolean;
  /** Já filtrados e ordenados. */
  cartoes: VocabCard[];
  total: number;
  estado: string;
  estados: Opcao<string>[];
  aoEstado: (e: string) => void;
  ordem: string;
  ordens: Opcao<string>[];
  aoOrdem: (o: string) => void;
  etiqueta: string | null;
  etiquetas: Opcao<string>[];
  aoEtiqueta: (e: string) => void;
  busca: string;
  aoBuscar: (q: string) => void;
  aoLimpar: () => void;
  rotuloDoConteudo: string;
  volta: (c: VocabCard) => string;
  origem: (c: VocabCard) => string;
  selecao: {
    ligada: boolean;
    ids: ReadonlySet<string>;
    ocupado: boolean;
    ligar: () => void;
    sair: () => void;
    marcar: (id: string) => void;
    marcarTodas: () => void;
    suspender: () => void;
    praticar: () => void;
    exportar: () => void;
    etiquetar?: Campo;
    mover?: Campo & { tirar: () => void; nomes: string[] };
  };
  desfazer: { texto: string; acao: () => void } | null;
  aoSaber: (c: VocabCard) => void;
  aoAbrir: (id: string) => void;
  aoRevisar?: (c: VocabCard) => void;
  aoMais?: () => void;
  aoHoje?: () => void;
  rodape?: ReactNode;
}) {
  const [vista, setVista] = useState<string | null>(null);
  const [pagina, setPagina] = useState(0);
  const { setLugar, colunas, linhas, porPagina } = useQuantasCabem(
    (w) => (w > 820 ? 4 : 3),
    () => 150,
    10,
    [2, 5],
    24,
  );
  const paginas = Math.max(1, Math.ceil(cartoes.length / porPagina));
  const p = Math.min(pagina, paginas - 1);
  const chave = `${estado}|${ordem}|${etiqueta}|${busca}`;
  useEffect(() => setPagina(0), [chave]);
  const daPagina = cartoes.slice(p * porPagina, (p + 1) * porPagina);
  const grade = useEntradaDaPagina(setLugar, `${estado}|${ordem}|${etiqueta}`, p, colunas);
  const c = cartoes.find((x) => x.id === vista) ?? daPagina[0];
  const chance = c ? chanceDeLembrar(c) : null;
  const idioma = c ? idiomaDoCartao(c) : '';
  const n = selecao.ids.size;

  const sobre = c ? (
    <>
      <h2 lang={c.srcLang || undefined}>{c.word}</h2>
      <p className="st-mt">{c.translation || t('sem tradução')}</p>
      {c.sentence && (
        <blockquote className="st-hj" lang={c.srcLang || undefined}>
          <FraseMarcada frase={c.sentence} palavra={c.word} />
        </blockquote>
      )}
      <div className="st-pgv">
        <i style={{ '--f': `${Math.round((chance ?? 0) * 100)}%` } as React.CSSProperties} aria-hidden />
        <span title={origem(c)}>
          {firmeza(chance)}
          {c.inDeck && chance !== null && `, ${t('volta {quando}', { quando: volta(c) })}`}
          {!c.inDeck && `, ${t('fora da revisão')}`}
        </span>
      </div>
      <div className="st-ac">
        {c.inDeck && aoRevisar ? (
          <button type="button" className="st-b" onClick={() => aoRevisar(c)}>
            {t('Revisar agora')}
          </button>
        ) : (
          <button type="button" className="st-b" onClick={() => aoSaber(c)}>
            {t('Voltar a revisar')}
          </button>
        )}
        {haVozPara(idioma) && (
          <button type="button" className="st-b o" onClick={() => falar(c.word, idioma, { rate: 0.9 })}>
            {t('Ouvir')}
          </button>
        )}
        {c.inDeck && (
          <button type="button" className="st-lk" onClick={() => aoSaber(c)}>
            {t('Marcar como sabida')}
          </button>
        )}
        <button type="button" className="st-lk" onClick={() => aoAbrir(c.id)}>
          {t('Editar')}
        </button>
      </div>
    </>
  ) : carregando ? (
    <h2>{t('Carregando as palavras…')}</h2>
  ) : total && (busca || estado !== 'todos' || etiqueta) ? (
    <>
      <h2>{t('Nada com esses filtros')}</h2>
      <p className="st-hj">{t('Tire um filtro ou apague a busca.')}</p>
      <div className="st-ac">
        <button type="button" className="st-b" onClick={aoLimpar}>
          {t('Limpar filtros')}
        </button>
      </div>
    </>
  ) : (
    <>
      <h2>{t('Suas palavras ficam aqui')}</h2>
      <p className="st-hj">{t('Toque numa palavra no Ao vivo, numa gravação ou num livro e escolha Guardar.')}</p>
    </>
  );

  return (
    <TelaSinal
      nome="palavras"
      data-testid="palavras-dos-cartoes"
      barra={
        <>
          <Seg
            rotulo={t('Cartões')}
            valor="palavras"
            opcoes={[
              { id: 'hoje', rotulo: t('Hoje') },
              { id: 'palavras', rotulo: t('Palavras') },
            ]}
            aoTrocar={(id) => id === 'hoje' && aoHoje?.()}
          />
          <span className="st-sm e">
            {[tp(cartoes.length, '{n} palavra', '{n} palavras', { n: numero(cartoes.length) }), rotuloDoConteudo]
              .filter(Boolean)
              .join(', ')}
          </span>
        </>
      }
    >
      <VitrineSinal
        rotulo={t('Palavra em vista')}
        quem={c?.id}
        cena={
          c && cabeNoPalco(c.word)
            ? { tipo: 'texto', texto: c.word, borrao: borraoDoCartao(c) }
            : c
              ? { tipo: 'onda' }
              : { tipo: 'objeto', nome: 'fone' }
        }
        sobre={sobre}
      >
        <div className="st-vh">
          <input
            type="search"
            autoComplete="off"
            aria-label={t('Buscar palavra')}
            placeholder={t('Buscar palavra ou tradução')}
            value={busca}
            onChange={(e) => aoBuscar(e.target.value)}
          />
          <Painel rotulo={t('Mais opções')} classe="st-b o" nome="mais-de-palavras">
            <h3>{t('Ordenar')}</h3>
            <Filtros rotulo={t('Ordenar')} opcoes={ordens} valor={ordem} aoTrocar={aoOrdem} />
            <h3>{t('Mostrar')}</h3>
            <Filtros
              rotulo={t('Mostrar')}
              opcoes={estados.filter((e) => !A_VISTA.includes(e.id))}
              valor={estado}
              aoTrocar={(e) => aoEstado(e === estado ? 'todos' : e)}
            />
            {etiquetas.length > 0 && (
              <>
                <h3>{t('Etiquetas')}</h3>
                <Filtros rotulo={t('Etiquetas')} opcoes={etiquetas} valor={etiqueta} aoTrocar={aoEtiqueta} />
              </>
            )}
            <h3>{t('Fazer')}</h3>
            <Item aoClicar={selecao.ligar} nome="selecionar-palavras">
              {t('Selecionar várias')}
            </Item>
            {aoMais && <Item aoClicar={aoMais}>{t('Palavra nova, Anki e exportar')}</Item>}
          </Painel>
        </div>
        {selecao.ligada ? (
          <div className="st-massa" role="toolbar" aria-label={t('Ações para as selecionadas')}>
            <b>{tp(n, '{n} selecionada', '{n} selecionadas', { n: numero(n) })}</b>
            <button type="button" className="st-lk" onClick={selecao.marcarTodas}>
              {t('Todas')}
            </button>
            <button type="button" className="st-lk" disabled={!n} onClick={selecao.praticar}>
              {t('Praticar')}
            </button>
            <button type="button" className="st-lk" disabled={!n || selecao.ocupado} onClick={selecao.suspender}>
              {t('Suspender')}
            </button>
            {(selecao.etiquetar || selecao.mover) && (
              <Painel rotulo={t('Organizar')}>
                {selecao.etiquetar && (
                  <CampoDeLote
                    rotulo={t('Etiquetar')}
                    exemplo={t('ex.: filme')}
                    c={selecao.etiquetar}
                    travado={!n || selecao.ocupado}
                  />
                )}
                {selecao.mover && (
                  <>
                    <CampoDeLote
                      rotulo={t('Mover')}
                      exemplo={t('ex.: viagem')}
                      c={selecao.mover}
                      nomes={selecao.mover.nomes}
                      travado={!n || selecao.ocupado}
                    />
                    <Item desligado={!n || selecao.ocupado} aoClicar={selecao.mover.tirar}>
                      {t('Tirar do baralho')}
                    </Item>
                  </>
                )}
              </Painel>
            )}
            <button type="button" className="st-lk" disabled={!n} onClick={selecao.exportar}>
              {t('Exportar')}
            </button>
            <button type="button" className="st-lk st-my" onClick={selecao.sair}>
              {t('Cancelar')}
            </button>
          </div>
        ) : desfazer ? (
          <div className="st-massa" role="status">
            <b>{desfazer.texto}</b>
            <button type="button" className="st-lk st-my" onClick={desfazer.acao}>
              {t('Desfazer')}
            </button>
          </div>
        ) : (
          <Filtros
            rotulo={t('Estado do cartão')}
            opcoes={A_VISTA.flatMap((id) => estados.filter((e) => e.id === id).map(nomeDoFiltro))}
            valor={estado}
            aoTrocar={aoEstado}
          />
        )}
        <ul
          ref={grade}
          className="st-pl st-grade"
          style={{ '--k': colunas, '--l': linhas } as React.CSSProperties}
          aria-label={t('Todas as palavras')}
          aria-busy={carregando}
        >
          {daPagina.map((x) => {
            const marcada = selecao.ids.has(x.id);
            const f = chanceDeLembrar(x);
            return (
              <li key={x.id}>
                <button
                  type="button"
                  data-palavra={x.word}
                  aria-pressed={selecao.ligada ? marcada : c?.id === x.id}
                  onClick={() => (selecao.ligada ? selecao.marcar(x.id) : setVista(x.id))}
                  onDoubleClick={selecao.ligada ? undefined : () => aoAbrir(x.id)}
                >
                  <RostoDaPalavra palavra={x.word} idioma={idiomaDoCartao(x)} />
                  <b lang={x.srcLang || undefined}>{x.word}</b>
                  <span>{x.translation || t('sem tradução')}</span>
                  <i
                    style={{ '--f': `${Math.round((f ?? 0) * 100)}%` } as React.CSSProperties}
                    role="img"
                    aria-label={firmeza(f)}
                  />
                  {selecao.ligada && (
                    <span className={marcada ? 'marca on' : 'marca'}>{marcada && <Check aria-hidden size={16} />}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        <Paginas pagina={p} total={paginas} aoIr={setPagina} />
        {rodape}
      </VitrineSinal>
    </TelaSinal>
  );
}

function CampoDeLote({
  rotulo,
  exemplo,
  c,
  nomes,
  travado,
}: {
  rotulo: string;
  exemplo: string;
  c: Campo;
  nomes?: string[];
  travado: boolean;
}) {
  return (
    <form
      className="st-lote"
      onSubmit={(e) => {
        e.preventDefault();
        c.aplicar();
      }}
    >
      <input
        type="text"
        maxLength={40}
        autoComplete="off"
        aria-label={rotulo}
        placeholder={exemplo}
        list={nomes ? 'st-nomes-de-baralho' : undefined}
        value={c.valor}
        onChange={(e) => c.mudar(e.target.value)}
      />
      {nomes && (
        <datalist id="st-nomes-de-baralho">
          {nomes.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
      )}
      <button type="submit" className="st-b p" disabled={travado || !c.valor.trim()}>
        {rotulo}
      </button>
    </form>
  );
}
