import {
  ArrowLeft,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  Clapperboard,
  ExternalLink,
  Headphones,
  ImagePlus,
  ShieldCheck,
} from 'lucide-react';
import React, { lazy, Suspense, useState } from 'react';

import { assuntoDoLivro } from '../../../core/livros/assuntoDoLivro';
import { capaDoLivro } from '../../../core/livros/capas';
import { tamanhoDe } from '../../../core/livros/catalogo';
import type { StatusDeLeitura } from '../../../core/livros/meusLivros';
import type { LivroDoCatalogo, Pessoa } from '../../../core/livros/tipos';
import { FLAG_LEITOR_DESTAQUE_VOCAB, FLAG_LIVRO_EM_HISTORIA, FLAG_VISUAL_SINAL } from '../../../core/planos';
import { useFlag } from '../../../lib/flags';
import { capitulosDaHistoria } from '../../../lib/historia/pacotes';
import { t } from '../../../lib/i18n';
import { useLangConfig } from '../../../lib/langConfig';
import { direcaoDoTexto } from '../../../lib/languages';
import { lazyComRecarga } from '../../../lib/lazyComRecarga';
import { idDoCatalogo } from '../../../lib/livros/abrir';
import { useCapaLocal } from '../../../lib/livros/capasLocais';
import { guardarMeuLivro, mudarStatus, removerMeuLivro, useMeusLivros } from '../../../lib/livros/meusLivros';
import { desenhoDoAssunto } from '../../../lib/sinal/desenhos';
import { guia } from '../../../lib/sinal/guia';
import CenaSinal from '../../sinal/CenaSinal';
import { Filtros } from '../sinal/pecas';
import BaixarEpubDaFonte from './BaixarEpubDaFonte';
import { autoresDe, CapaDoLivro, rotuloDoTempo } from './CartaoDoLivro';
import OutrosIdiomasDaObra from './OutrosIdiomasDaObra';
import OuvirResumo from './OuvirResumo';
import { rotuloDaCategoria, rotuloDaClassificacao, rotuloDaFonte, rotuloDoIdioma, rotuloDoTamanho } from './rotulos';
import TrocarCapa from './TrocarCapa';

/* A % de palavras conhecidas antes de abrir (flag `leitor_destaque_vocab`): só carrega com a flag ligada. */
const ConhecidasDoLivro = lazy(() => import('./ConhecidasDoLivro'));
/* A história animada (flag `livro_em_historia`): o motor de partículas e a tela só descem quando a pessoa pede. */
const HistoriaDoLivro = lazyComRecarga(() => import('./historia/HistoriaDoLivro'));

const comAno = (p: Pessoa) => (p.anoMorte != null ? `${p.nome} (†${p.anoMorte})` : p.nome);
const numero = (n: number) => n.toLocaleString('pt-BR');

/**
 * O DETALHE DE UM LIVRO: o que ele é, de onde vem, por que é legal tê-lo aqui, o nível estimado e o "Ler".
 * O selo (CAT02) diz em uma linha a razão de o livro estar no catálogo: domínio público no Brasil, o ano de
 * morte de quem escreveu (e de quem traduziu) e a fonte.
 */
export default function DetalheDoLivro({
  livro,
  aoVoltar,
  aoLer,
  aoOuvir = aoLer,
  outrasEdicoes = [],
  aoAbrirEdicao = () => {},
  aoLerEdicao = () => {},
  naEstante = false,
  aoOrganizar,
}: {
  livro: LivroDoCatalogo;
  aoVoltar: () => void;
  aoLer: () => void;
  /** Abre o livro já narrando. */
  aoOuvir?: () => void;
  /** As edições da mesma obra em OUTROS idiomas que este leitor pode ver (filtro legal e etário já aplicados). */
  outrasEdicoes?: readonly LivroDoCatalogo[];
  aoAbrirEdicao?: (l: LivroDoCatalogo) => void;
  aoLerEdicao?: (l: LivroDoCatalogo) => void;
  /** Aberto por cima da estante do Sinal (`FichaNaEstante`): o desenho do livro já está nela. */
  naEstante?: boolean;
  /** "Organizar seus livros": só para o livro guardado. */
  aoOrganizar?: () => void;
}) {
  const meus = useMeusLivros();
  const contarConhecidas = useFlag(FLAG_LEITOR_DESTAQUE_VOCAB);
  const { mine } = useLangConfig();
  const historiaLigada = useFlag(FLAG_LIVRO_EM_HISTORIA);
  const historia = historiaLigada ? capitulosDaHistoria(livro.id, mine) : null;
  const [vendoHistoria, setVendoHistoria] = useState(false);
  const [trocando, setTrocando] = useState(false);
  const capaLocal = useCapaLocal(idDoCatalogo(livro.id));
  const capaDoCatalogo = capaDoLivro(livro);
  const sinal = useFlag(FLAG_VISUAL_SINAL);
  const meu = meus.find((m) => m.id === livro.id);
  const guardado = !!meu;
  const anoDoSelo = Math.max(...livro.autores.map((a) => a.anoMorte ?? 0));
  const selo = [
    t('Domínio público no Brasil'),
    livro.tradutores.length
      ? t('autor †{ano}, tradutor †{ano2}', {
          ano: anoDoSelo,
          ano2: Math.max(...livro.tradutores.map((p) => p.anoMorte ?? 0)),
        })
      : t('autor †{ano}', { ano: anoDoSelo }),
    t('fonte {fonte}', { fonte: rotuloDaFonte(livro.fonte) }),
  ].join(' · ');

  const alternarGuardado = () => {
    if (guardado) void removerMeuLivro(livro.id);
    else
      guardarMeuLivro({
        id: livro.id,
        titulo: livro.titulo,
        autor: autoresDe(livro),
        origem: 'catalogo',
        formato: livro.fonte === 'wikisource' ? 'web' : 'epub',
        idioma: livro.idioma,
      });
  };

  return (
    <div className={naEstante ? 'lv lv-detalhe na-estante' : 'q-palco lv lv-detalhe'} data-testid="livro-detalhe">
      <header className="q-cab">
        <button type="button" className="q-ctl q-voltar" onClick={aoVoltar} aria-label={t('Voltar ao catálogo')}>
          <ArrowLeft aria-hidden />
        </button>
        <div>
          <p className="q-sobre">
            {rotuloDoIdioma(livro.idioma)} · {rotuloDaFonte(livro.fonte)}
          </p>
          <h1 lang={livro.idioma} dir={direcaoDoTexto(livro.idioma)}>
            {livro.titulo}
          </h1>
        </div>
      </header>

      <div className="lv-detalhe-corpo">
        <div className="lv-detalhe-capa">
          {/* No desenho do Sinal (flag `visual_sinal`) o livro aberto é o desenho dele em partículas; a capa da pessoa vence. */}
          {naEstante && !capaLocal ? null : sinal && !capaLocal ? (
            <CenaSinal
              className="s-cena-do-livro"
              cena={{ tipo: 'desenho', nome: desenhoDoAssunto(assuntoDoLivro(livro)) }}
            />
          ) : (
            <CapaDoLivro livro={livro} grande decorativa={false} />
          )}
          {capaDoCatalogo && !capaLocal && !sinal && (
            <small className="lv-capa-credito">{capaDoCatalogo.credito}</small>
          )}
          <button type="button" className="q-chip" onClick={() => setTrocando(true)} data-testid="trocar-capa-abrir">
            <ImagePlus aria-hidden /> {t('Trocar capa')}
          </button>
        </div>
        <div className="lv-detalhe-info">
          <p className="lv-autores">
            {t('de {autores}', { autores: livro.autores.map(comAno).join(', ') })}
            {livro.tradutores.length > 0 && (
              <>
                <br />
                {t('tradução de {nomes}', { nomes: livro.tradutores.map(comAno).join(', ') })}
              </>
            )}
          </p>
          <p className="lv-selo-legal" data-testid="selo-legal">
            <ShieldCheck aria-hidden /> {selo}
          </p>
          <div className="q-acoes">
            <button type="button" className="q-ctl pri" onClick={aoLer} data-testid="ler-livro">
              <BookOpen aria-hidden /> {t('Ler')}
            </button>
            <button type="button" className="q-ctl" onClick={aoOuvir} data-testid="ouvir-livro">
              <Headphones aria-hidden /> {t('Ouvir')}
            </button>
            {historia && !naEstante && (
              <button
                type="button"
                className="q-ctl"
                onClick={() => setVendoHistoria(true)}
                data-testid="ver-historia"
                {...guia('livro-historia', t('Assista à história narrada, em partículas'), { passo: 1 })}
              >
                <Clapperboard aria-hidden /> {t('Ver a história')}
              </button>
            )}
            <button type="button" className="q-ctl" onClick={alternarGuardado} aria-pressed={guardado}>
              {guardado ? <BookmarkCheck aria-hidden /> : <BookmarkPlus aria-hidden />}
              {guardado ? t('Em Meus livros') : t('Guardar em Meus livros')}
            </button>
            {livro.formatos.pagina && (
              <a className="q-chip" href={livro.formatos.pagina} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden /> {t('Ver na fonte')}
              </a>
            )}
            <BaixarEpubDaFonte livro={livro} />
          </div>

          {naEstante && meu && (
            <div className="lv-situacao">
              <Filtros<StatusDeLeitura>
                rotulo={t('Situação')}
                valor={meu.status}
                aoTrocar={(s) => mudarStatus(meu.id, s)}
                opcoes={[
                  { id: 'quero-ler', rotulo: t('Quero ler') },
                  { id: 'lendo', rotulo: t('Lendo') },
                  { id: 'lido', rotulo: t('Lido') },
                ]}
              />
              {aoOrganizar && (
                <button type="button" className="st-lk" onClick={aoOrganizar}>
                  {t('Organizar seus livros')}
                </button>
              )}
            </div>
          )}

          <OutrosIdiomasDaObra edicoes={outrasEdicoes} aoAbrir={aoAbrirEdicao} aoLer={aoLerEdicao} />

          <dl className="lv-ficha">
            <div>
              <dt>{t('Nível estimado')}</dt>
              <dd>
                {livro.nivel ?? t('Sem estimativa')}
                {livro.nivelDetalhe && (
                  <small>
                    {[
                      livro.nivelDetalhe.cobertura && t('vocabulário {n}', { n: livro.nivelDetalhe.cobertura }),
                      livro.nivelDetalhe.legibilidade && t('frases {n}', { n: livro.nivelDetalhe.legibilidade }),
                      t('{n} amostras de 1000 palavras', { n: livro.nivelDetalhe.amostras }),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                )}
              </dd>
            </div>
            <div>
              <dt>{t('Tamanho')}</dt>
              <dd>
                {rotuloDoTamanho(tamanhoDe(livro.palavras))}
                <small>
                  {t('{n} palavras · cerca de {tempo} de leitura', {
                    n: numero(livro.palavras),
                    tempo: rotuloDoTempo(livro.minutosEstimados),
                  })}
                </small>
              </dd>
            </div>
            {contarConhecidas && (
              <Suspense fallback={null}>
                <ConhecidasDoLivro livroId={livro.id} idioma={livro.idioma} />
              </Suspense>
            )}
            {livro.categorias.length > 0 && (
              <div>
                <dt>{t('Categorias')}</dt>
                <dd>{livro.categorias.map(rotuloDaCategoria).join(', ')}</dd>
              </div>
            )}
            <div>
              <dt>{t('Faixa etária')}</dt>
              <dd>{rotuloDaClassificacao(livro.classificacao)}</dd>
            </div>
            <div>
              <dt>{t('Licença')}</dt>
              <dd>{livro.licenca}</dd>
            </div>
            <div>
              <dt>{t('Crédito')}</dt>
              <dd>{livro.credito}</dd>
            </div>
          </dl>

          {livro.resumo && (
            <p className="lv-resumo" lang={livro.idioma} dir={direcaoDoTexto(livro.idioma)}>
              {livro.resumo}
            </p>
          )}
          {livro.resumo && <OuvirResumo key={livro.id} texto={livro.resumo} idioma={livro.idioma} />}
          <p className="lv-nota">
            {t(
              'O nível é uma estimativa feita a partir do texto: o vocabulário comparado com as listas de cada nível e o tamanho das frases. Folhear as primeiras páginas ainda é o melhor teste.',
            )}
          </p>
        </div>
      </div>
      {historia && vendoHistoria && (
        <Suspense fallback={null}>
          <HistoriaDoLivro
            livroId={livro.id}
            capitulos={historia}
            aoFechar={() => setVendoHistoria(false)}
            aoLer={() => {
              setVendoHistoria(false);
              aoLer();
            }}
          />
        </Suspense>
      )}
      {trocando && (
        <TrocarCapa livroId={idDoCatalogo(livro.id)} titulo={livro.titulo} aoFechar={() => setTrocando(false)} />
      )}
    </div>
  );
}
