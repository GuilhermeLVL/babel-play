import '../../../styles/movimentoJogos.css';

import React, { lazy, type ReactNode, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { MinigameId } from '../../../core/minigames/types';
import { FLAG_CENA_VIVA } from '../../../core/planos';
import { useFlag } from '../../../lib/flags';
import { t } from '../../../lib/i18n';
import { receberNome } from '../../../lib/polimento/continuidade';
import type { AgeProfileType } from '../../../lib/profile';
import { guia } from '../../../lib/sinal/guia';
import DesenhoSinal from '../../sinal/DesenhoSinal';
import { toast } from '../../Toast';
import { descricaoDoJogo, type JogoUI, tituloDoJogo } from '../play/jogos';
import type { JogoParaOQuest, TileDoQuest } from '../play/quest/jogosNoQuest';
import type { AvisoDoEstado, AvisoDoLobby } from '../play/quest/LobbyDoQuest';
import { Filtros, Item, Paginas, Painel, TelaSinal, useQuantasCabem, VitrineSinal } from './pecas';

type Jeito = 'comecar' | 'ouvir' | 'escrever' | 'montar' | 'achar' | 'rapidos';
/** O nome curto: "Memória: palavra e tradução" vira "Memória". */
const curto = (j: JogoUI, perfil: AgeProfileType): string => tituloDoJogo(j, perfil).replace(/\s*[:(].*$/, '');
/** O que a pessoa faz em cada jogo: os filtros do protótipo. */
const JEITOS: Record<Jeito, readonly MinigameId[]> = {
  comecar: ['memory', 'corredor', 'blitz', 'escuta', 'scramble', 'wordsearch', 'termo'],
  ouvir: ['escuta', 'karaoke', 'ditado', 'ditadoDeFrase', 'paresMinimos', 'karuta'],
  escrever: ['termo', 'ditado', 'ditadoDeFrase', 'retraducao', 'tenis', 'cadavre'],
  montar: ['scramble', 'conectores', 'koffer', 'choseong', 'bao'],
  achar: ['memory', 'wordsearch', 'taboo', 'vitendawili', 'shiritori'],
  rapidos: ['corredor', 'blitz', 'karuta', 'tenis', 'paresMinimos'],
};
const nomeDoJeito = (j: Jeito): string =>
  ({
    comecar: t('Para começar'),
    ouvir: t('Ouvir'),
    escrever: t('Escrever'),
    montar: t('Montar'),
    achar: t('Achar'),
    rapidos: t('Rápidos'),
  })[j];
const jeitoDoJogo = (id: MinigameId): Jeito =>
  (['ouvir', 'escrever', 'montar', 'achar', 'rapidos'] as const).find((j) => JEITOS[j].includes(id)) ?? 'achar';

const JogosNovos = lazy(() => import('./JogosNovos'));
type JogoDoLobby = JogoUI & JogoParaOQuest;

/**
 * JOGAR NO DESENHO DO SINAL (flag `visual_sinal`; protótipo "Frasy Sinal"): o jogo escolhido em partículas, com o que se faz
 * nele e o botão; ao lado, os filtros pelo jeito de jogar e os jogos em páginas. Quem abre, o que falta e a rodada continuam
 * com `Play.tsx`; busca, favoritos, ordem, recordes e opções moram em "Mais opções", no painel de sempre.
 */
export default function JogarSinal<J extends JogoDoLobby>({
  tiles,
  ageProfile,
  naTrilha,
  ficha,
  favoritos,
  avisos,
  aviso,
  anuncio,
  trilha,
  conta,
  filtrado,
  aoLimpar,
  aoJogar,
  aoComoSeJoga,
  aoFavoritar,
  aoVerOQueServe,
  aoSortear,
  secoes,
  children,
}: {
  tiles: TileDoQuest<J>[];
  ageProfile: AgeProfileType;
  naTrilha: boolean;
  /** De onde vêm as palavras (o seletor de conteúdo do app). */
  ficha?: ReactNode;
  favoritos: readonly string[];
  avisos: readonly AvisoDoEstado[];
  aviso?: AvisoDoLobby;
  anuncio?: ReactNode;
  trilha?: ReactNode;
  /** "8 palavras", o recorde: o pé da carta de sempre. */
  conta: (jogo: J) => string;
  /** Há busca ou filtro do painel ligados: a grade mostra só o que casou. */
  filtrado: boolean;
  aoLimpar?: () => void;
  aoJogar: (jogo: J) => void;
  aoComoSeJoga?: (jogo: J) => void;
  aoFavoritar?: (jogo: J) => void;
  aoVerOQueServe?: (jogo: J, falta: string) => void;
  aoSortear?: () => void;
  /** Os painéis de sempre (buscar, favoritos e ordem, opções): cada um abre por aqui. */
  secoes: ReadonlyArray<{ nome: string; abrir: () => void }>;
  children?: ReactNode;
}) {
  const [jeito, setJeito] = useState<Jeito | 'favoritos' | 'todos' | 'novos'>('comecar');
  /* os jogos em bolinhas vieram junto com os temas em forma, e saem com eles */
  const comNovos = useFlag(FLAG_CENA_VIVA);
  const [vista, setVista] = useState<string | null>(null);
  const [pagina, setPagina] = useState(0);
  const { setLugar, colunas, linhas, porPagina } = useQuantasCabem(
    (w) => (w < 560 ? 2 : 3),
    () => 200,
    12,
    [2, 3],
    30,
  );

  /* O catálogo inteiro vazio só existe enquanto as palavras chegam: a tela diz isso, e não "nenhum jogo". */
  const chegando = tiles.length === 0 && !filtrado;

  const daVez = filtrado
    ? tiles
    : jeito === 'todos'
      ? tiles
      : jeito === 'favoritos'
        ? tiles.filter((x) => favoritos.includes(x.jogo.id))
        : (jeito === 'novos' ? [] : [...JEITOS[jeito]]).flatMap((id) => tiles.filter((x) => x.jogo.id === id));
  /* o que abre vem antes do que pede outro material */
  const lista = [...daVez.filter((x) => !presa(x)), ...daVez.filter(presa)];
  const paginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const p = Math.min(pagina, paginas - 1);
  useEffect(() => setPagina(0), [jeito, filtrado]);
  const daPagina = lista.slice(p * porPagina, (p + 1) * porPagina);
  const x = lista.find((y) => y.jogo.chave === vista) ?? daPagina[0];

  /* De volta da rodada, o nome do jogo volta da barra da mesa para o palco, se é ele que está em vista. */
  const refNome = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => void receberNome(refNome.current), []);
  /* Depois da primeira pintura, os jogos que chegam com um filtro ou uma página entram em cascata; na abertura quem entra é
     a tela inteira, e as duas coisas juntas brigariam. */
  const [trocou, setTrocou] = useState(false);

  const abrir = (y: TileDoQuest<J>) => {
    if (!presa(y)) return y.apagado ? undefined : aoJogar(y.jogo);
    const motivo = y.nota ?? '';
    if (y.jogo.estado.motivo === 'sem-rede')
      return void toast.warn(
        t('{jogo}: {motivo} Os outros jogos continuam.', { jogo: tituloDoJogo(y.jogo, ageProfile), motivo }),
      );
    aoVerOQueServe?.(y.jogo, motivo);
  };

  const filtros = (
    <Filtros<Jeito | 'favoritos' | 'todos' | 'novos'>
      rotulo={t('Tipo de jogo')}
      valor={jeito}
      aoTrocar={(j) => {
        setTrocou(true);
        setJeito(j);
      }}
      opcoes={[
        ...(comNovos ? [{ id: 'novos' as const, rotulo: t('Novos') }] : []),
        ...(Object.keys(JEITOS) as Jeito[]).map((id) => ({ id, rotulo: nomeDoJeito(id) })),
        ...(favoritos.length ? [{ id: 'favoritos' as const, rotulo: t('Favoritos') }] : []),
        { id: 'todos' as const, rotulo: t('Todos') },
      ]}
    />
  );

  return (
    <TelaSinal nome="jogar" data-testid="lobby-do-quest">
      {(avisos.length > 0 || aviso) && (
        <div className="st-avisos" role="status">
          {avisos.map((a) => (
            <p key={a.tom} className="st-aviso">
              <span>
                <b>{a.forte}</b> {a.texto}
              </span>
              {a.acoes?.map((s) => (
                <button key={s.rotulo} type="button" className="st-lk st-my" data-fx={s.marca} onClick={s.aoAgir}>
                  {s.rotulo}
                </button>
              ))}
            </p>
          ))}
          {aviso && (
            <p className="st-aviso">
              <span>
                <b>{aviso.texto}</b> {aviso.detalhe}
              </span>
              {(aviso.acoes ?? (aviso.acao && aviso.aoAgir ? [{ rotulo: aviso.acao, aoAgir: aviso.aoAgir }] : [])).map(
                (s) => (
                  <button key={s.rotulo} type="button" className="st-lk st-my" onClick={s.aoAgir}>
                    {s.rotulo}
                  </button>
                ),
              )}
            </p>
          )}
        </div>
      )}
      {anuncio}
      {comNovos && jeito === 'novos' && !filtrado ? (
        <Suspense fallback={null}>
          <JogosNovos>{filtros}</JogosNovos>
        </Suspense>
      ) : (
        <VitrineSinal
          rotulo={t('Jogo em vista')}
          cena={x ? { tipo: 'desenho', nome: x.jogo.id } : { tipo: 'objeto', nome: 'controle' }}
          sobre={
            x ? (
              <>
                <h2 ref={refNome} key={x.jogo.chave} className={vista ? 'mj-troca' : undefined}>
                  {curto(x.jogo, ageProfile)}
                </h2>
                <p className="st-mt">
                  {[nomeDoJeito(jeitoDoJogo(x.jogo.id)), presa(x) ? x.tag : conta(x.jogo)]
                    .filter(Boolean)
                    .join('\u00a0 · \u00a0')}
                </p>
                <p className="st-hj">{x.nota ?? descricaoDoJogo(x.jogo, ageProfile, naTrilha)}</p>
                <div className="st-ac">
                  <button
                    type="button"
                    className="st-b"
                    data-testid="jogar-este"
                    disabled={x.apagado && !presa(x)}
                    onClick={() => abrir(x)}
                    {...guia('jogar-este', t('Este já está pronto para jogar'), { espera: 12 })}
                  >
                    {presa(x) ? t('Ver o que serve') : t('Jogar')}
                  </button>
                  {ficha && (
                    <div className="st-com">
                      {t('com')}
                      {ficha}
                    </div>
                  )}
                  {aoComoSeJoga && (
                    <button type="button" className="st-lk" onClick={() => aoComoSeJoga(x.jogo)}>
                      {t('Como se joga')}
                    </button>
                  )}
                  <Painel rotulo={t('Mais opções')} nome="mais-de-jogar">
                    {(fechar) => (
                      <>
                        {aoFavoritar && (
                          <Item aoClicar={() => aoFavoritar(x.jogo)}>
                            {favoritos.includes(x.jogo.id) ? t('Tirar dos favoritos') : t('Pôr nos favoritos')}
                          </Item>
                        )}
                        {aoSortear && <Item aoClicar={aoSortear}>{t('Sortear um jogo')}</Item>}
                        {secoes.map((s) => (
                          <Item key={s.nome} aoClicar={() => (fechar(), s.abrir())}>
                            {s.nome}
                          </Item>
                        ))}
                      </>
                    )}
                  </Painel>
                </div>
              </>
            ) : (
              <>
                <h2>{chegando ? t('Carregando as palavras…') : t('Nenhum jogo aqui')}</h2>
                {!chegando && <p className="st-hj">{t('Troque o filtro ou busque por outra mecânica.')}</p>}
              </>
            )
          }
        >
          {filtrado ? (
            <div className="st-massa">
              <b>{t('Só os jogos que casam com a busca')}</b>
              {aoLimpar && (
                <button type="button" className="st-lk st-my" onClick={aoLimpar}>
                  {t('Limpar filtros e busca')}
                </button>
              )}
            </div>
          ) : (
            filtros
          )}
          {trilha && <Painel rotulo={t('Escolher o ponto da Trilha')}>{trilha}</Painel>}
          <ul
            ref={setLugar}
            id="grade-de-jogos"
            data-trocou={trocou ? '' : undefined}
            className="st-hl st-grade"
            style={{ '--k': colunas, '--l': linhas } as React.CSSProperties}
          >
            {daPagina.map((y, i) => (
              <li key={y.jogo.chave} style={{ '--i': i } as React.CSSProperties}>
                <button
                  type="button"
                  data-jogo={y.jogo.id}
                  data-grupo={y.grupo}
                  data-preso={presa(y) || y.apagado ? '' : undefined}
                  aria-pressed={x?.jogo.chave === y.jogo.chave}
                  onClick={() => (x?.jogo.chave === y.jogo.chave && vista ? abrir(y) : setVista(y.jogo.chave))}
                  onDoubleClick={() => abrir(y)}
                >
                  <DesenhoSinal nome={y.jogo.id} />
                  <b title={tituloDoJogo(y.jogo, ageProfile)}>{curto(y.jogo, ageProfile)}</b>
                  <small>{y.nota ?? descricaoDoJogo(y.jogo, ageProfile, naTrilha)}</small>
                </button>
              </li>
            ))}
            {!daPagina.length && !chegando && <li className="st-vz">{t('Nenhum jogo com esse filtro.')}</li>}
          </ul>
          <Paginas
            pagina={p}
            total={paginas}
            aoIr={(q) => {
              setTrocou(true);
              setPagina(q);
            }}
          />
        </VitrineSinal>
      )}
      {children}
    </TelaSinal>
  );
}

const presa = (y: Pick<TileDoQuest<JogoDoLobby>, 'grupo'>): boolean => y.grupo === 'material';
