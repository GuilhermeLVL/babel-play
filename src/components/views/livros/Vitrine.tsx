import { Search, SlidersHorizontal, Upload, X } from 'lucide-react';
import React, { useId, useMemo, useState } from 'react';

import {
  comecePorAqui,
  contarPor,
  filtrarLivros,
  type FiltrosDoCatalogo,
  ordenarLivros,
  paraOSeuNivel,
  prateleiras,
  type Tamanho,
  tamanhoDe,
} from '../../../core/livros/catalogo';
import { agruparPorObra, chaveDaObra, idiomasDasEdicoes } from '../../../core/livros/obras';
import {
  type CategoriaDoLivro,
  CATEGORIAS_DO_LIVRO,
  type FonteDoLivro,
  FONTES_DO_LIVRO,
  type LivroDoCatalogo,
  type LivroExcluido,
  NIVEIS_DO_LIVRO,
  type NivelDoLivro,
} from '../../../core/livros/tipos';
import { FLAG_VISUAL_SINAL } from '../../../core/planos';
import { noCelular } from '../../../lib/dispositivo/telaNovaDoQuest';
import { useFlag } from '../../../lib/flags';
import { t, tp } from '../../../lib/i18n';
import LivroNaVitrine from '../sinal/LivroNaVitrine';
import CartaoDoLivro from './CartaoDoLivro';
import PorQueNaoEsta from './PorQueNaoEsta';
import { rotuloDaCategoria, rotuloDaFonte, rotuloDoIdioma, rotuloDoTamanho } from './rotulos';

const TAMANHOS: Tamanho[] = ['curto', 'medio', 'longo'];
/** As prateleiras da vitrine, na ordem. `simples` já é o "Comece por aqui"; `classicos` abre a lista. */
const ORDEM_DAS_PRATELEIRAS = CATEGORIAS_DO_LIVRO.filter((c) => c !== 'simples');

function Prateleira({
  titulo,
  descricao,
  livros,
  aoAbrir,
  controle,
  id,
  tambemEm,
  emVista,
}: {
  titulo: string;
  descricao?: string;
  livros: LivroDoCatalogo[];
  aoAbrir: (l: LivroDoCatalogo) => void;
  controle?: React.ReactNode;
  id: string;
  tambemEm: (l: LivroDoCatalogo) => string[];
  /** O livro da vitrine ao lado (Sinal). `undefined` = não há vitrine. */
  emVista?: string;
}) {
  return (
    <section className="q-secao lv-prateleira" aria-labelledby={id} data-prateleira={id}>
      <header>
        <div>
          <h2 id={id}>{titulo}</h2>
          {descricao && <p>{descricao}</p>}
        </div>
        {controle}
      </header>
      {livros.length > 0 ? (
        <ul className="lv-fileira">
          {livros.map((l) => (
            <CartaoDoLivro
              key={l.id}
              livro={l}
              aoAbrir={() => aoAbrir(l)}
              tambemEm={tambemEm(l)}
              emVista={emVista === undefined ? undefined : emVista === l.id}
            />
          ))}
        </ul>
      ) : (
        <p className="lv-nota">{t('Ainda não há livro deste jeito neste idioma.')}</p>
      )}
    </section>
  );
}

export default function Vitrine({
  livros,
  exclusoes,
  ano,
  anoLimite,
  idioma,
  aoTrocarIdioma,
  nivel,
  aoTrocarNivel,
  menor,
  aoAbrir,
  aoLer,
  aoTrazer,
}: {
  /** Só o que este leitor pode ver (`livrosVisiveis`). */
  livros: readonly LivroDoCatalogo[];
  exclusoes: readonly LivroExcluido[];
  ano: number;
  anoLimite: number;
  idioma: string;
  aoTrocarIdioma: (idioma: string) => void;
  nivel: NivelDoLivro;
  aoTrocarNivel: (n: NivelDoLivro) => void;
  menor: boolean;
  aoAbrir: (l: LivroDoCatalogo) => void;
  /** Ler direto da vitrine (Sinal). */
  aoLer?: (l: LivroDoCatalogo) => void;
  aoTrazer: () => void;
}) {
  const sinal = useFlag(FLAG_VISUAL_SINAL);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const [niveis, setNiveis] = useState<NivelDoLivro[]>([]);
  const [categoria, setCategoria] = useState<CategoriaDoLivro | ''>('');
  const [tamanho, setTamanho] = useState<Tamanho | ''>('');
  const [fonte, setFonte] = useState<FonteDoLivro | ''>('');
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const idDosFiltros = useId();

  const porIdioma = useMemo(() => contarPor(livros, (l) => l.idioma), [livros]);
  const idiomas = useMemo(
    () => [...porIdioma.keys()].sort((a, b) => rotuloDoIdioma(a).localeCompare(rotuloDoIdioma(b), 'pt-BR')),
    [porIdioma],
  );
  const doIdioma = useMemo(() => livros.filter((l) => l.idioma === idioma), [livros, idioma]);
  /* A mesma obra em outros idiomas: só edições que ESTE leitor pode ver (`livros` já passou por `livrosVisiveis`). */
  const porObra = useMemo(() => agruparPorObra(livros), [livros]);
  const tambemEm = (l: LivroDoCatalogo) =>
    idiomasDasEdicoes(porObra.get(chaveDaObra(l)) ?? []).filter((i) => i !== l.idioma);

  const filtros: FiltrosDoCatalogo = {
    texto,
    idioma,
    niveis,
    categoria: categoria || null,
    tamanho: tamanho || null,
    fonte: fonte || null,
  };
  const ativos = niveis.length + (categoria ? 1 : 0) + (tamanho ? 1 : 0) + (fonte ? 1 : 0);
  const filtrando = !!texto.trim() || ativos > 0;
  const resultados = filtrando ? ordenarLivros(filtrarLivros(livros, filtros), texto, idioma) : [];
  /* A mesma busca nos outros idiomas: "nada em inglês" não é "nada". Conta OBRAS (não edições) que ainda não
     aparecem nos resultados, e leva à edição certa quando só há uma. */
  const obrasNosResultados = new Set(resultados.map(chaveDaObra));
  const obrasEmOutros =
    filtrando && texto.trim()
      ? [
          ...agruparPorObra(
            ordenarLivros(
              filtrarLivros(livros, { ...filtros, idioma: null }).filter((l) => l.idioma !== idioma),
              texto,
            ),
          ),
        ].filter(([k]) => !obrasNosResultados.has(k))
      : [];
  const obrasPorIdioma = new Map<string, LivroDoCatalogo[]>();
  for (const [, edicoes] of obrasEmOutros)
    for (const i of new Set(edicoes.map((l) => l.idioma)))
      obrasPorIdioma.set(i, [...(obrasPorIdioma.get(i) ?? []), edicoes.find((l) => l.idioma === i)!]);
  const outroIdioma = [...obrasPorIdioma].sort((a, b) => b[1].length - a[1].length)[0] ?? null;
  const edicaoDireta = outroIdioma && outroIdioma[1].length === 1 ? outroIdioma[1][0] : null;

  const comece = comecePorAqui(doIdioma, idioma);
  const idsDoComece = new Set(comece.map((l) => l.id));
  const contagemCategorias = contarPor(doIdioma, (l) => l.categorias);
  const contagemFontes = contarPor(doIdioma, (l) => l.fonte);
  const contagemTamanhos = contarPor(doIdioma, (l) => tamanhoDe(l.palavras));
  const contagemNiveis = contarPor(doIdioma, (l) => l.nivel);

  /* No Sinal o livro escolhido aparece em partículas ao lado: o primeiro toque mostra, o segundo abre. No celular a vitrine
     fica longe do dedo, então o toque abre direto. */
  const naVitrine =
    sinal && aoLer
      ? (escolhido && doIdioma.find((l) => l.id === escolhido)) ||
        (filtrando ? resultados[0] : null) ||
        comece[0] ||
        doIdioma[0]
      : null;
  const tocar = (l: LivroDoCatalogo) => {
    if (!naVitrine || noCelular() || naVitrine.id === l.id) aoAbrir(l);
    else setEscolhido(l.id);
  };

  const limpar = () => {
    setTexto('');
    setNiveis([]);
    setCategoria('');
    setTamanho('');
    setFonte('');
  };

  const conteudo = (
    <>
      <section className="lv-busca" role="search" aria-label={t('Buscar livros')}>
        <div className="lv-busca-linha">
          <label className="q-campo lv-campo-busca">
            <span className="sr-only">{t('Buscar por título ou autor')}</span>
            <Search aria-hidden className="lv-lupa" />
            <input
              type="search"
              autoComplete="off"
              placeholder={t('Buscar por título ou autor')}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              data-testid="busca-de-livros"
            />
          </label>
          <label className="q-campo lv-idioma">
            <span className="sr-only">{t('Idioma dos livros')}</span>
            <select value={idioma} onChange={(e) => aoTrocarIdioma(e.target.value)} data-testid="idioma-dos-livros">
              {idiomas.map((i) => (
                <option key={i} value={i}>
                  {rotuloDoIdioma(i)} ({porIdioma.get(i)})
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="q-chip"
            aria-expanded={filtrosAbertos}
            aria-controls={idDosFiltros}
            onClick={() => setFiltrosAbertos((a) => !a)}
          >
            <SlidersHorizontal aria-hidden /> {t('Filtros')}
            {ativos > 0 && <span className="lv-contagem">{ativos}</span>}
          </button>
        </div>

        <div id={idDosFiltros} className="lv-filtros" hidden={!filtrosAbertos} data-testid="filtros-de-livros">
          <fieldset className="lv-grupo">
            <legend>{t('Nível')}</legend>
            <div className="lv-opcoes">
              {NIVEIS_DO_LIVRO.map((n) => (
                <button
                  key={n}
                  type="button"
                  className="q-chip"
                  aria-pressed={niveis.includes(n)}
                  disabled={!contagemNiveis.get(n) && !niveis.includes(n)}
                  onClick={() => setNiveis((ns) => (ns.includes(n) ? ns.filter((x) => x !== n) : [...ns, n]))}
                >
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="lv-grupo">
            <legend>{t('Tamanho')}</legend>
            <div className="lv-opcoes">
              {TAMANHOS.map((tm) => (
                <button
                  key={tm}
                  type="button"
                  className="q-chip"
                  aria-pressed={tamanho === tm}
                  disabled={!contagemTamanhos.get(tm) && tamanho !== tm}
                  onClick={() => setTamanho((x) => (x === tm ? '' : tm))}
                >
                  {rotuloDoTamanho(tm)}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="q-campo">
            <span>{t('Categoria')}</span>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value as CategoriaDoLivro | '')}
              data-testid="categoria-dos-livros"
            >
              <option value="">{t('Todas')}</option>
              {CATEGORIAS_DO_LIVRO.filter((c) => contagemCategorias.get(c)).map((c) => (
                <option key={c} value={c}>
                  {rotuloDaCategoria(c)} ({contagemCategorias.get(c)})
                </option>
              ))}
            </select>
          </label>
          <label className="q-campo">
            <span>{t('Fonte')}</span>
            <select value={fonte} onChange={(e) => setFonte(e.target.value as FonteDoLivro | '')}>
              <option value="">{t('Todas')}</option>
              {FONTES_DO_LIVRO.filter((f) => contagemFontes.get(f)).map((f) => (
                <option key={f} value={f}>
                  {rotuloDaFonte(f)} ({contagemFontes.get(f)})
                </option>
              ))}
            </select>
          </label>
          {ativos > 0 && (
            <button type="button" className="q-ctl" onClick={limpar}>
              <X aria-hidden /> {t('Limpar filtros')}
            </button>
          )}
        </div>
      </section>

      {filtrando ? (
        <section className="q-secao" aria-labelledby="lv-resultados" data-testid="resultados-de-livros">
          <header>
            <div>
              <h2 id="lv-resultados" aria-live="polite">
                {resultados.length === 0
                  ? t('Nenhum livro encontrado')
                  : tp(resultados.length, '{n} livro encontrado', '{n} livros encontrados')}
              </h2>
              {outroIdioma && (
                <p>
                  {tp(outroIdioma[1].length, 'Há {n} resultado em {idioma}.', 'Há {n} resultados em {idioma}.', {
                    idioma: rotuloDoIdioma(outroIdioma[0]).toLowerCase(),
                  })}{' '}
                  {edicaoDireta ? (
                    <button
                      type="button"
                      className="lv-link"
                      data-testid="abrir-em-outro-idioma"
                      onClick={() => aoAbrir(edicaoDireta)}
                    >
                      {t('Abrir em {idioma}', { idioma: rotuloDoIdioma(outroIdioma[0]).toLowerCase() })}
                    </button>
                  ) : (
                    <button type="button" className="lv-link" onClick={() => aoTrocarIdioma(outroIdioma[0])}>
                      {t('Ver em {idioma}', { idioma: rotuloDoIdioma(outroIdioma[0]).toLowerCase() })}
                    </button>
                  )}
                </p>
              )}
            </div>
            <button type="button" className="q-ctl" onClick={limpar}>
              <X aria-hidden /> {t('Limpar busca')}
            </button>
          </header>
          {resultados.length > 0 && (
            <ul className="lv-grade">
              {resultados.map((l) => (
                <CartaoDoLivro
                  key={l.id}
                  livro={l}
                  aoAbrir={() => tocar(l)}
                  tambemEm={tambemEm(l)}
                  emVista={naVitrine ? naVitrine.id === l.id : undefined}
                />
              ))}
            </ul>
          )}
          {resultados.length === 0 && (
            <div className="q-acoes" data-testid="busca-sem-resultado-trazer">
              <button type="button" className="q-ctl pri lv-chamada-trazer" onClick={aoTrazer}>
                <Upload aria-hidden /> {t('Não achou? Traga o seu')}
              </button>
            </div>
          )}
          {resultados.length === 0 && (
            <PorQueNaoEsta
              busca={texto}
              exclusoes={exclusoes}
              ano={ano}
              anoLimite={anoLimite}
              menor={menor}
              aoTrazer={aoTrazer}
            />
          )}
        </section>
      ) : (
        <>
          <Prateleira
            id="lv-comece"
            titulo={t('Comece por aqui')}
            descricao={t('Os mais lidos entre os mais fáceis deste idioma.')}
            livros={comece}
            aoAbrir={tocar}
            emVista={naVitrine?.id}
            tambemEm={tambemEm}
          />
          <Prateleira
            id="lv-seu-nivel"
            titulo={t('Para o seu nível')}
            descricao={t('O seu nível e o de baixo: ler um pouco abaixo do limite dá fluência.')}
            livros={paraOSeuNivel(
              /* Sem repetir a prateleira de cima: quem está em "Comece por aqui" não volta aqui. */
              doIdioma.filter((l) => !idsDoComece.has(l.id)),
              idioma,
              nivel,
            )}
            aoAbrir={tocar}
            emVista={naVitrine?.id}
            tambemEm={tambemEm}
            controle={
              <label className="q-campo lv-nivel">
                <span>{t('Seu nível')}</span>
                <select
                  value={nivel}
                  onChange={(e) => aoTrocarNivel(e.target.value as NivelDoLivro)}
                  data-testid="seu-nivel"
                >
                  {NIVEIS_DO_LIVRO.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            }
          />
          {prateleiras(doIdioma, idioma, ORDEM_DAS_PRATELEIRAS).map((p) => (
            <Prateleira
              key={p.categoria}
              id={`lv-cat-${p.categoria}`}
              titulo={rotuloDaCategoria(p.categoria)}
              livros={p.livros}
              aoAbrir={tocar}
              emVista={naVitrine?.id}
              tambemEm={tambemEm}
            />
          ))}
          <details className="lv-porque-dobra">
            <summary>{t('Não achou um livro? Por que alguns livros não estão aqui')}</summary>
            <PorQueNaoEsta
              busca=""
              exclusoes={exclusoes}
              ano={ano}
              anoLimite={anoLimite}
              menor={menor}
              aoTrazer={aoTrazer}
            />
          </details>
        </>
      )}
    </>
  );
  if (!naVitrine || !aoLer) return conteudo;
  return (
    <div className="s-livros">
      <LivroNaVitrine livro={naVitrine} aoLer={() => aoLer(naVitrine)} aoVerMais={() => aoAbrir(naVitrine)} />
      <div>{conteudo}</div>
    </div>
  );
}
