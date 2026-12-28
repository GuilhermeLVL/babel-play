import '../../../styles/fontes/newsreader.css';

import React, { type ReactNode, Suspense, useEffect, useMemo, useState } from 'react';

import { assuntoDoLivro } from '../../../core/livros/assuntoDoLivro';
import {
  comecePorAqui,
  filtrarLivros,
  ordenarLivros,
  paraOSeuNivel,
  type Tamanho,
} from '../../../core/livros/catalogo';
import {
  type CategoriaDoLivro,
  CATEGORIAS_DO_LIVRO,
  type LivroDoCatalogo,
  NIVEIS_DO_LIVRO,
  type NivelDoLivro,
} from '../../../core/livros/tipos';
import { FLAG_LIVRO_EM_HISTORIA } from '../../../core/planos';
import { useFlag } from '../../../lib/flags';
import { capitulosDaHistoria } from '../../../lib/historia/pacotes';
import { t } from '../../../lib/i18n';
import { useLangConfig } from '../../../lib/langConfig';
import { direcaoDoTexto } from '../../../lib/languages';
import { lazyComRecarga } from '../../../lib/lazyComRecarga';
import { useCapaLocal } from '../../../lib/livros/capasLocais';
import {
  guardarMeuLivro,
  idNaEstante,
  type MeuLivro,
  mudarStatus,
  removerMeuLivro,
  type StatusDeLeitura,
} from '../../../lib/livros/meusLivros';
import { posicoes } from '../../../lib/livros/posicoesDoAparelho';
import { desenhoDoAssunto } from '../../../lib/sinal/desenhos';
import { guia } from '../../../lib/sinal/guia';
import { autoresDe, rotuloDoTempo } from '../livros/CartaoDoLivro';
import { rotuloDaCategoria, rotuloDaFonte, rotuloDoIdioma, rotuloDoTamanho } from '../livros/rotulos';
import { Filtros, Item, Paginas, Painel, useQuantasCabem, VitrineSinal } from './pecas';

const HistoriaDoLivro = lazyComRecarga(() => import('../livros/historia/HistoriaDoLivro'));

/** Um livro da estante: do catálogo, ou trazido pela pessoa. */
interface NaEstante {
  id: string;
  titulo: string;
  autor: string;
  idioma: string;
  livro?: LivroDoCatalogo;
  meu?: MeuLivro;
}
type Prateleira = 'sugestoes' | 'meus' | 'nivel' | CategoriaDoLivro;

const doCatalogo = (l: LivroDoCatalogo, meus: ReadonlyMap<string, MeuLivro>): NaEstante => ({
  id: l.id,
  titulo: l.titulo,
  autor: autoresDe(l),
  idioma: l.idioma,
  livro: l,
  meu: meus.get(l.id),
});
/** Quanto já foi lido, pela posição que o leitor guarda neste aparelho. */
const lido = (x: NaEstante): number =>
  x.meu || x.livro
    ? Math.round((posicoes.ler(idNaEstante(x.meu ?? { id: x.id, origem: 'catalogo' }))?.fracao ?? 0) * 100)
    : 0;
/** A cor da capa: sempre a mesma para o mesmo título. */
const matiz = (titulo: string) => ([...titulo].reduce((a, c) => a + c.charCodeAt(0), 0) * 47) % 360;

/** A CAPA do protótipo: papel de cor, o título em serifa e o desenho do livro em branco. A que a pessoa pôs vale mais. */
function Capa({ x }: { x: NaEstante }) {
  const local = useCapaLocal(idNaEstante(x.meu ?? { id: x.id, origem: 'catalogo' }));
  const p = lido(x);
  const assunto = assuntoDoLivro(x.livro ?? { id: x.id, titulo: x.titulo });
  return (
    <span className={local ? 'st-cp foto' : 'st-cp'} style={{ '--c': matiz(x.titulo) } as React.CSSProperties}>
      <img
        src={local ? local.url : `${import.meta.env.BASE_URL}sinal/assuntos/${assunto}.webp`}
        alt=""
        decoding="async"
      />
      <b lang={x.idioma || undefined}>{x.titulo}</b>
      <small>{x.autor}</small>
      {p > 0 && <i style={{ '--f': `${p}%` } as React.CSSProperties} aria-hidden />}
    </span>
  );
}

/**
 * LIVROS NO DESENHO DO SINAL (flag `visual_sinal`; protótipo "Frasy Sinal"): o livro escolhido em partículas, do que se trata e
 * o "Ler"; ao lado, a busca, as prateleiras e as capas em páginas. Só livros que ESTE leitor pode ver chegam aqui
 * (`livrosVisiveis`, em `Livros.tsx`).
 */
export default function LivrosSinal({
  livros,
  meus,
  idioma,
  aoTrocarIdioma,
  nivel,
  aoTrocarNivel,
  aoAbrir,
  aoLer,
  aoLerMeu,
  aoOuvir,
  aoOrganizar,
  aoTrazer,
}: {
  livros: readonly LivroDoCatalogo[];
  meus: readonly MeuLivro[];
  idioma: string;
  aoTrocarIdioma: (i: string) => void;
  nivel: NivelDoLivro;
  aoTrocarNivel: (n: NivelDoLivro) => void;
  /** A ficha inteira do livro. */
  aoAbrir: (l: LivroDoCatalogo) => void;
  aoLer: (l: LivroDoCatalogo) => void;
  aoLerMeu: (l: MeuLivro) => void;
  /** Abre o livro já narrando. */
  aoOuvir: (id: string) => void;
  /** "Organizar seus livros": situação, etiquetas, cópia de segurança. */
  aoOrganizar: () => void;
  aoTrazer: () => void;
}) {
  const { mine } = useLangConfig();
  const comHistoria = useFlag(FLAG_LIVRO_EM_HISTORIA);
  const [prateleira, setPrateleira] = useState<Prateleira>('sugestoes');
  const [texto, setTexto] = useState('');
  const [niveis, setNiveis] = useState<NivelDoLivro | null>(null);
  const [tamanho, setTamanho] = useState<Tamanho | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [vendo, setVendo] = useState(false);
  const [pagina, setPagina] = useState(0);
  /* Duas fileiras de capas 3:4, com quantas colunas for preciso para caberem inteiras. */
  const { setLugar, colunas, porPagina } = useCapas();

  const porId = useMemo(() => new Map(meus.map((m) => [m.id, m])), [meus]);
  const doIdioma = useMemo(() => livros.filter((l) => l.idioma === idioma), [livros, idioma]);
  const idiomas = useMemo(
    () => [...new Set(livros.map((l) => l.idioma))].sort((a, b) => rotuloDoIdioma(a).localeCompare(rotuloDoIdioma(b))),
    [livros],
  );
  const categorias = CATEGORIAS_DO_LIVRO.filter((c) => doIdioma.some((l) => l.categorias.includes(c)));

  const lista = useMemo<NaEstante[]>(() => {
    const filtros = {
      texto,
      idioma,
      niveis: niveis ? [niveis] : [],
      categoria: null,
      tamanho,
      fonte: null,
    };
    if (texto.trim()) {
      const q = texto.trim().toLocaleLowerCase();
      const meusQueCasam = meus.filter((m) => m.origem !== 'catalogo' && m.titulo.toLocaleLowerCase().includes(q));
      const achados = ordenarLivros(filtrarLivros(livros, filtros), texto, idioma);
      /* "nada em inglês" não é "nada": sem resultado aqui, a mesma busca nos outros idiomas */
      const fora = achados.length ? [] : ordenarLivros(filtrarLivros(livros, { ...filtros, idioma: null }), texto);
      return [...meusQueCasam.map((m) => trazido(m)), ...[...achados, ...fora].map((l) => doCatalogo(l, porId))];
    }
    if (prateleira === 'meus') {
      const noCatalogo = new Map(livros.map((l) => [l.id, l]));
      return [...meus]
        .sort((a, b) => (b.abertoEm ?? b.adicionadoEm) - (a.abertoEm ?? a.adicionadoEm))
        .map((m) => {
          const l = noCatalogo.get(m.id);
          return l ? doCatalogo(l, porId) : trazido(m);
        });
    }
    const base =
      prateleira === 'sugestoes'
        ? sugestoes(doIdioma, idioma, nivel)
        : prateleira === 'nivel'
          ? doIdioma.filter((l) => l.nivel === nivel)
          : ordenarLivros(
              doIdioma.filter((l) => l.categorias.includes(prateleira)),
              '',
              idioma,
            );
    const mostra = new Set(filtrarLivros(base, { ...filtros, texto: '' }).map((l) => l.id));
    return base.filter((l) => mostra.has(l.id)).map((l) => doCatalogo(l, porId));
  }, [texto, idioma, niveis, tamanho, prateleira, livros, doIdioma, meus, porId, nivel]);

  useEffect(() => setPagina(0), [texto, idioma, niveis, tamanho, prateleira]);
  const paginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const p = Math.min(pagina, paginas - 1);
  const daPagina = lista.slice(p * porPagina, (p + 1) * porPagina);
  const x = lista.find((y) => y.id === vista) ?? daPagina[0];
  const livro = x?.livro;
  const historia = livro && comHistoria ? capitulosDaHistoria(livro.id, mine) : null;
  const andou = x ? lido(x) : 0;
  const ler = (y: NaEstante) => (y.livro ? aoLer(y.livro) : y.meu && aoLerMeu(y.meu));

  const guardar = (l: LivroDoCatalogo) =>
    porId.has(l.id)
      ? void removerMeuLivro(l.id)
      : void guardarMeuLivro({
          id: l.id,
          titulo: l.titulo,
          autor: autoresDe(l),
          origem: 'catalogo',
          formato: l.fonte === 'wikisource' ? 'web' : 'epub',
          idioma: l.idioma,
        });

  const situacao = x?.meu && (
    <>
      <h3>{t('Situação')}</h3>
      <Filtros<StatusDeLeitura>
        rotulo={t('Situação')}
        valor={x.meu.status}
        aoTrocar={(s) => x.meu && mudarStatus(x.meu.id, s)}
        opcoes={[
          { id: 'quero-ler', rotulo: t('Quero ler') },
          { id: 'lendo', rotulo: t('Lendo') },
          { id: 'lido', rotulo: t('Lido') },
        ]}
      />
    </>
  );

  const sobre = x ? (
    <>
      <h2 lang={x.idioma || undefined} dir={x.idioma ? direcaoDoTexto(x.idioma) : undefined}>
        {x.titulo}
      </h2>
      <p className="st-mt">
        {[
          x.autor,
          x.idioma && rotuloDoIdioma(x.idioma),
          livro?.nivel,
          livro ? rotuloDoTempo(livro.minutosEstimados) : t('Trazido por você'),
        ]
          .filter(Boolean)
          .join('\u00a0 · \u00a0')}
      </p>
      {livro?.resumo && (
        <p className="st-hj d" lang={x.idioma} dir={direcaoDoTexto(x.idioma)}>
          {livro.resumo}
        </p>
      )}
      {andou > 0 && (
        <div className="st-pgv">
          <i style={{ '--f': `${andou}%` } as React.CSSProperties} aria-hidden />
          <span>{t('{n}% lido', { n: andou })}</span>
        </div>
      )}
      <div className="st-ac">
        <button
          type="button"
          className="st-b"
          data-testid="ler-da-vitrine"
          onClick={() => ler(x)}
          {...guia('livro-ler', t('Leia e toque em qualquer palavra para entender'), { passo: 1 })}
        >
          {andou > 0 ? t('Continuar a ler') : t('Ler')}
        </button>
        {x.meu?.formato !== 'pdf' && (
          <button
            type="button"
            className="st-b o"
            data-testid="ouvir-da-vitrine"
            onClick={() => aoOuvir(x.id)}
            {...guia('livro-ouvir', t('O Frasy lê para você, e o texto acompanha'), { passo: 2 })}
          >
            {t('Ouvir')}
          </button>
        )}
        {historia && (
          <button
            type="button"
            className="st-b o"
            onClick={() => setVendo(true)}
            {...guia('livro-historia', t('Assista à história narrada, em partículas'), { passo: 3 })}
          >
            {t('Ver a história')}
          </button>
        )}
        <Painel rotulo={t('Sobre o livro')} nome="sobre-o-livro">
          {livro && (
            <dl className="st-fic">
              <Linha nome={t('Idioma')}>{rotuloDoIdioma(livro.idioma)}</Linha>
              <Linha nome={t('Nível estimado')}>{livro.nivel ?? t('Sem estimativa')}</Linha>
              <Linha nome={t('Tamanho')}>
                {t('{n} palavras, cerca de {tempo}', {
                  n: livro.palavras.toLocaleString(),
                  tempo: rotuloDoTempo(livro.minutosEstimados),
                })}
              </Linha>
              <Linha nome={t('Categorias')}>{livro.categorias.map(rotuloDaCategoria).join(', ')}</Linha>
              <Linha nome={t('Por que é livre')}>{livro.licenca}</Linha>
              <Linha nome={t('Fonte')}>{rotuloDaFonte(livro.fonte)}</Linha>
            </dl>
          )}
          {situacao}
          {livro && (
            <Item aoClicar={() => guardar(livro)} nome="guardar-o-livro">
              {x.meu ? t('Tirar dos seus livros') : t('Guardar nos seus livros')}
            </Item>
          )}
          {livro && (
            <Item aoClicar={() => aoAbrir(livro)} nome="ficha-do-livro">
              {t('Ficha completa, capa e outras edições')}
            </Item>
          )}
          {x.meu && <Item aoClicar={aoOrganizar}>{t('Organizar seus livros')}</Item>}
        </Painel>
      </div>
    </>
  ) : (
    <>
      <h2>{prateleira === 'meus' && !texto ? t('Seus livros ficam aqui') : t('Nenhum livro com esse filtro')}</h2>
      <p className="st-hj">
        {prateleira === 'meus' && !texto
          ? t('Guarde um livro, ou traga um EPUB, PDF ou texto seu, e ele aparece aqui.')
          : t('Tente outra palavra, ou traga o livro que você já tem.')}
      </p>
      <div className="st-ac">
        <button type="button" className="st-b" onClick={aoTrazer}>
          {t('Trazer um livro seu')}
        </button>
      </div>
    </>
  );

  return (
    <VitrineSinal
      rotulo={t('Livro em vista')}
      cena={
        x
          ? { tipo: 'desenho', nome: desenhoDoAssunto(assuntoDoLivro(livro ?? { id: x.id, titulo: x.titulo })) }
          : { tipo: 'objeto', nome: 'livro' }
      }
      sobre={sobre}
    >
      <div className="st-vh">
        <input
          type="search"
          autoComplete="off"
          placeholder={t('Buscar por título ou autor')}
          aria-label={t('Buscar por título ou autor')}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          data-testid="busca-de-livros"
        />
        <select
          value={idioma}
          aria-label={t('Idioma dos livros')}
          onChange={(e) => aoTrocarIdioma(e.target.value)}
          data-testid="idioma-dos-livros"
        >
          {idiomas.map((i) => (
            <option key={i} value={i}>
              {rotuloDoIdioma(i)}
            </option>
          ))}
        </select>
        <Painel rotulo={t('Nível')} classe="st-b o" nome="filtros-de-livros">
          <h3>{t('Seu nível')}</h3>
          <Filtros<NivelDoLivro>
            rotulo={t('Seu nível')}
            valor={nivel}
            aoTrocar={aoTrocarNivel}
            opcoes={NIVEIS_DO_LIVRO.map((n) => ({ id: n, rotulo: n }))}
          />
          <h3>{t('Mostrar só o nível')}</h3>
          <Filtros<NivelDoLivro>
            rotulo={t('Mostrar só o nível')}
            valor={niveis}
            aoTrocar={(n) => setNiveis((v) => (v === n ? null : n))}
            opcoes={NIVEIS_DO_LIVRO.map((n) => ({ id: n, rotulo: n }))}
          />
          <h3>{t('Tamanho')}</h3>
          <Filtros<Tamanho>
            rotulo={t('Tamanho')}
            valor={tamanho}
            aoTrocar={(n) => setTamanho((v) => (v === n ? null : n))}
            opcoes={(['curto', 'medio', 'longo'] as const).map((n) => ({ id: n, rotulo: rotuloDoTamanho(n) }))}
          />
        </Painel>
      </div>
      <Filtros<Prateleira>
        rotulo={t('Prateleira')}
        valor={texto.trim() ? null : prateleira}
        aoTrocar={(id) => {
          setTexto('');
          setPrateleira(id);
        }}
        opcoes={[
          { id: 'sugestoes', rotulo: t('Sugestões') },
          { id: 'meus', rotulo: t('Seus livros') },
          { id: 'nivel', rotulo: t('Nível {n}', { n: nivel }) },
          ...ORDEM.filter((c) => categorias.includes(c)).map((id) => ({ id, rotulo: nomeCurto(id) })),
        ]}
      />
      <ul ref={setLugar} className="st-lvc" style={{ '--k': colunas } as React.CSSProperties} aria-label={t('Livros')}>
        {daPagina.map((y) => (
          <li key={y.id}>
            <button
              type="button"
              data-livro={y.id}
              aria-pressed={y.id === x?.id}
              onClick={() => (y.id === x?.id && vista ? ler(y) : setVista(y.id))}
              onDoubleClick={() => ler(y)}
            >
              <Capa x={y} />
            </button>
          </li>
        ))}
        {!daPagina.length && <li className="st-vz">{t('Nenhum livro com esse filtro.')}</li>}
      </ul>
      <Paginas pagina={p} total={paginas} aoIr={setPagina} />
      {historia && livro && vendo && (
        <Suspense fallback={null}>
          <HistoriaDoLivro
            livroId={livro.id}
            capitulos={historia}
            aoFechar={() => setVendo(false)}
            aoLer={() => {
              setVendo(false);
              aoLer(livro);
            }}
          />
        </Suspense>
      )}
    </VitrineSinal>
  );
}

const Linha = ({ nome, children }: { nome: string; children: ReactNode }) => (
  <div>
    <dt>{nome}</dt>
    <dd>{children}</dd>
  </div>
);

const trazido = (m: MeuLivro): NaEstante => ({
  id: m.id,
  titulo: m.titulo,
  autor: m.autor ?? '',
  idioma: m.idioma ?? '',
  meu: m,
});

/** O que abre a tela: os mais lidos entre os mais fáceis e, em seguida, os do nível da pessoa. */
function sugestoes(doIdioma: LivroDoCatalogo[], idioma: string, nivel: NivelDoLivro): LivroDoCatalogo[] {
  const primeiros = comecePorAqui(doIdioma, idioma);
  const ids = new Set(primeiros.map((l) => l.id));
  const resto = doIdioma.filter((l) => !ids.has(l.id));
  return [...primeiros, ...paraOSeuNivel(resto, idioma, nivel)];
}

const ORDEM: CategoriaDoLivro[] = [
  'aventura',
  'contos',
  'classicos',
  'misterio',
  'teatro',
  'poesia',
  'infantojuvenil',
  'enem',
  'didaticos',
];
const nomeCurto = (c: CategoriaDoLivro): string =>
  c === 'classicos'
    ? t('Clássicos')
    : c === 'misterio'
      ? t('Mistério')
      : c === 'enem'
        ? t('Vestibular')
        : c === 'infantojuvenil'
          ? t('Infantil')
          : rotuloDaCategoria(c);

/** As capas (3:4) em até duas fileiras inteiras, sem rolar. No celular, três por linha e a lista rola. */
function useCapas() {
  const [lugar, setLugar] = useState<HTMLElement | null>(null);
  const [colunas, setColunas] = useState(5);
  const cabem = useQuantasCabem(
    () => colunas,
    (coluna) => coluna * (4 / 3) + 1,
    16,
    [1, 2],
    24,
  );
  const { setLugar: medirLinhas } = cabem;
  useEffect(() => {
    medirLinhas(lugar);
    if (!lugar || typeof ResizeObserver === 'undefined') return;
    const medir = () => {
      const w = lugar.clientWidth;
      const h = lugar.clientHeight;
      if (!w || !h) return;
      if (innerWidth < 960) return setColunas(3);
      const c = [4, 5, 6, 7].find((n) => ((w - 16 * (n - 1)) / n) * (4 / 3) * 2 + 16 <= h);
      setColunas(c ?? 5);
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(lugar);
    return () => ro.disconnect();
  }, [lugar, medirLinhas]);
  return { setLugar, colunas, porPagina: cabem.porPagina };
}
