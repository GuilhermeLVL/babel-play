import React, { type ReactNode, useEffect, useMemo, useState } from 'react';

import { FONTE_OPTIONS, type FonteType, type ThemeType } from '../../../lib/appearance';
import { lerPaletaAtiva, paletaPorId } from '../../../lib/galeria/paletas';
import { t } from '../../../lib/i18n';
import { CATALOGO_DA_LOJA, type ItemDaLoja, itemVisivel } from '../../../lib/loja';
import { lerAmostras } from '../../../lib/polimento/personalizar';
import type { AbaDaLojaV2 } from '../../../lib/rotas';
import type { CenaDoSinal, FormaDoSinal, ObjetoDoSinal } from '../../../lib/sinal/cenas';
import { cabeNoPalco } from '../../../lib/sinal/cenas';
import { MATERIAS, mudarGosto, useGosto } from '../../../lib/sinal/gosto';
import { desenhoDaPalavra } from '../../../lib/sinal/palavras';
import CenaSinal from '../../sinal/CenaSinal';
import { ABA_DA_ORIGEM, origemDoTema, rotuloDaOrigem } from '../personalizar/polimento/ColecaoDoPrototipo';
import { Filtros, Seg } from './pecas';

const FORMAS: readonly [FormaDoSinal, string][] = [
  ['helice', 'Hélice'],
  ['esfera', 'Esfera'],
  ['galaxia', 'Galáxia'],
  ['cristal', 'Cristal'],
  ['anel', 'Anel'],
  ['nuvem', 'Nuvem'],
];
const OBJETOS: readonly [ObjetoDoSinal, string][] = [
  ['microfone', 'Microfone'],
  ['fone', 'Fone'],
  ['notebook', 'Computador'],
  ['relogio', 'Relógio'],
  ['lampada', 'Lâmpada'],
  ['mala', 'Mala'],
  ['livro', 'Livro'],
  ['foguete', 'Foguete'],
  ['casa', 'Casa'],
  ['globo', 'Globo'],
  ['trofeu', 'Troféu'],
  ['coracao', 'Coração'],
];
/** Os movimentos do motor: o nome e [qual, ritmo, força]. */
const MOVIMENTOS: readonly [string, readonly number[]][] = [
  ['Parado', [0, 0, 0]],
  ['Respirar', [1, 1.8, 0.07]],
  ['Girar', [2, 0.6, 0]],
  ['Vórtice', [3, 1.4, 0.05]],
  ['Batida', [4, 1.2, 0.09]],
  ['Chuva', [5, 1, 0]],
  ['Cardume', [6, 1, 0.32]],
  ['Bandeira', [7, 1.6, 0.5]],
  ['Elástico', [10, 1.5, 0.16]],
  ['Pêndulo', [12, 1.3, 0.75]],
];

/**
 * ESTILO (protótipo "Frasy Sinal"): à esquerda, as letras em partículas no seu tema; à direita, o tema, a letra e a matéria do som,
 * ou o laboratório das partículas. Tocar num tema seu já o veste; num que ainda não é seu, ele aparece no app inteiro para
 * experimentar, e a tela diz como se consegue. O resto do que se equipa abre pela lista do fim.
 */
export default function EstiloSinal({
  nivel,
  saldo,
  theme,
  fonte,
  setFonte,
  escuro,
  aoTrocarModo,
  emProva,
  versao,
  aoProvar,
  aoEquipar,
  aoIrPara,
  aoAbrirVisual,
  aoAbrirEstudio,
}: {
  nivel: number;
  saldo: number;
  theme: ThemeType;
  fonte: FonteType;
  setFonte: (f: FonteType) => void;
  escuro: boolean;
  aoTrocarModo?: () => void;
  /** O tema em prova (pintado, não equipado), ou `null`. */
  emProva: ThemeType | null;
  /** Muda quando a posse muda: a lista é relida. */
  versao: number;
  aoProvar: (id: ThemeType) => void;
  aoEquipar: (item: ItemDaLoja) => void;
  aoIrPara: (aba: AbaDaLojaV2) => void;
  aoAbrirVisual: (secao: string) => void;
  /** As cores do tema próprio. */
  aoAbrirEstudio: () => void;
}) {
  const [aba, setAba] = useState<'tema' | 'particulas'>('tema');
  const [frase, setFrase] = useState(() => t('Do meu jeito'));
  const [cenaDoTexto, setCenaDoTexto] = useState(frase);
  /* a frase vira partículas quando a pessoa para de escrever */
  useEffect(() => {
    const r = window.setTimeout(() => setCenaDoTexto(frase.trim() || 'Frasy'), 260);
    return () => window.clearTimeout(r);
  }, [frase]);
  const [lab, setLab] = useState<CenaDoSinal>({ tipo: 'movimento', forma: 'helice', movimento: MOVIMENTOS[2][1] });

  const temas = useMemo(
    () =>
      CATALOGO_DA_LOJA.filter((i) => i.tipo === 'tema' && itemVisivel(i)).map((item) => ({
        item,
        id: item.alvo as ThemeType,
        origem: origemDoTema(item, nivel, saldo),
      })),
    [nivel, saldo, versao], // eslint-disable-line react-hooks/exhaustive-deps -- `versao` relê a posse
  );
  const amostras = lerAmostras(temas.map((x) => x.id));
  const naTela = emProva ?? theme;
  const provado = emProva ? temas.find((x) => x.id === emProva) : undefined;
  const nomeDe = (id: ThemeType) => {
    const paleta = id === 'custom' ? lerPaletaAtiva() : null;
    return (paleta && paletaPorId(paleta)?.nome) || (temas.find((x) => x.id === id)?.item.nome ?? id);
  };

  return (
    <div className="st-gosto">
      <div className="st-gosto-palco">
        <CenaSinal
          className="st-cena-cheia"
          cena={aba === 'tema' ? { tipo: 'texto', texto: cenaDoTexto, duasCores: true } : lab}
        />
        <h1>{t('O som com a sua cara.')}</h1>
        {provado ? (
          <div className="st-prova" role="status">
            <p>
              {t('Você está experimentando {tema}. {comoSeConsegue}.', {
                tema: nomeDe(provado.id),
                comoSeConsegue: rotuloDaOrigem(provado.item, provado.origem),
              })}
            </p>
            <div className="st-acoes">
              <button type="button" className="st-b" data-px-tema={theme} onClick={() => aoProvar(theme)}>
                {t('Voltar ao {tema}', { tema: nomeDe(theme) })}
              </button>
              <button
                type="button"
                className="st-b o"
                data-px="ver-na-loja"
                onClick={() => aoIrPara(ABA_DA_ORIGEM[provado.origem])}
              >
                {t('Como conseguir')}
              </button>
            </div>
          </div>
        ) : (
          <>
            <p>{t('Mexa nas letras com o ponteiro. Segure para juntar, solte para espalhar.')}</p>
            {aba === 'tema' && (
              <input
                type="text"
                value={frase}
                maxLength={26}
                autoComplete="off"
                aria-label={t('Texto de teste')}
                onChange={(e) => setFrase(e.target.value)}
              />
            )}
          </>
        )}
      </div>
      <div className="st-gosto-painel">
        <Seg<'tema' | 'particulas'>
          classe="inteiro"
          rotulo={t('Painel')}
          valor={aba}
          opcoes={[
            { id: 'tema', rotulo: t('Tema') },
            { id: 'particulas', rotulo: t('Partículas') },
          ]}
          aoTrocar={setAba}
        />
        {aba === 'tema' ? (
          <>
            {aoTrocarModo && (
              <Seg<'claro' | 'escuro'>
                classe="inteiro"
                rotulo={t('Claro ou escuro')}
                valor={escuro ? 'escuro' : 'claro'}
                opcoes={[
                  { id: 'claro', rotulo: t('Claro') },
                  { id: 'escuro', rotulo: t('Escuro') },
                ]}
                aoTrocar={(m) => (m === 'escuro') !== escuro && aoTrocarModo()}
              />
            )}
            <h2>{t('Tema')}</h2>
            <div className="st-temas">
              {temas.map(({ item, id, origem }) => {
                const [fundo, , cor, tinta] = amostras[id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-px-tema={id}
                    aria-pressed={naTela === id}
                    onClick={() => (origem === 'seu' ? id !== theme && aoEquipar(item) : aoProvar(id))}
                  >
                    <i style={{ background: fundo, color: tinta }} aria-hidden>
                      Aa
                      <u style={{ background: cor }} />
                    </i>
                    <span>{item.nome}</span>
                    {origem !== 'seu' && <small>{rotuloDaOrigem(item, origem)}</small>}
                  </button>
                );
              })}
            </div>
            {theme === 'custom' && (
              <button type="button" className="st-b o p" onClick={aoAbrirEstudio}>
                {t('Escolher as cores')}
              </button>
            )}
            <h2>{t('Letra')}</h2>
            <Filtros<FonteType>
              classe="livre"
              rotulo={t('Letra')}
              valor={fonte}
              opcoes={FONTE_OPTIONS.map((f) => ({ id: f.id, rotulo: f.name.replace(/ \(.*/, '') }))}
              aoTrocar={setFonte}
            />
            <Materia />
            <h2>{t('Mais do seu visual')}</h2>
            <Lista
              itens={[
                [t('Efeitos ao tocar'), t('faíscas e rastro'), 'efeitos'],
                [t('Legendas'), t('o estilo da legenda flutuante'), 'legendas'],
                [t('Cartões'), t('a capa dos cartões'), 'cartoes'],
                [t('Jogos'), t('o que acontece quando você acerta'), 'jogos'],
                [t('Perfil'), t('moldura e título'), 'perfil'],
                [t('Conjuntos'), t('guardar e trocar o visual inteiro'), 'perfis'],
                [t('Acessibilidade'), t('leitura ampliada e linguagem'), 'acessibilidade'],
              ]}
              aoAbrir={aoAbrirVisual}
            />
          </>
        ) : (
          <Laboratorio cena={lab} aoMudar={setLab} />
        )}
      </div>
    </div>
  );
}

function Materia() {
  const g = useGosto();
  return (
    <>
      <h2>{t('Matéria do som')}</h2>
      <Filtros<string>
        classe="livre"
        rotulo={t('Matéria do som')}
        valor={String(g.materia)}
        opcoes={[{ id: '-1', rotulo: t('Do tema') }, ...MATERIAS.map((m, i) => ({ id: String(i), rotulo: t(m) }))]}
        aoTrocar={(m) => mudarGosto({ materia: Number(m) })}
      />
      <label className="st-regua">
        {t('Fluidez')}
        <input
          type="range"
          min="0.2"
          max="2.4"
          step="0.1"
          value={g.fluidez}
          onChange={(e) => mudarGosto({ fluidez: Number(e.target.value) })}
        />
      </label>
      <label className="st-regua">
        {t('Tamanho')}
        <input
          type="range"
          min="0.7"
          max="1.8"
          step="0.1"
          value={g.tamanho}
          onChange={(e) => mudarGosto({ tamanho: Number(e.target.value) })}
        />
      </label>
    </>
  );
}

function Lista({
  itens,
  aoAbrir,
}: {
  itens: readonly (readonly [nome: string, sobre: string, id: string])[];
  aoAbrir: (id: string) => void;
}): ReactNode {
  return (
    <ul className="st-lista">
      {itens.map(([nome, sobre, id]) => (
        <li key={id}>
          <button type="button" data-secao={id} onClick={() => aoAbrir(id)}>
            {nome}
            <span>{sobre}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** O laboratório: uma palavra, uma forma ou um objeto, e o movimento dele. */
function Laboratorio({ cena, aoMudar }: { cena: CenaDoSinal; aoMudar: (c: CenaDoSinal) => void }) {
  const [palavra, setPalavra] = useState('');
  const [recado, setRecado] = useState('');
  const movel = cena.tipo === 'movimento' ? cena : null;
  const movimento = movel?.movimento ?? MOVIMENTOS[0][1];
  const desenhar = async () => {
    const p = palavra.trim();
    if (!p) return;
    for (const idioma of ['pt', 'en', 'es', 'fr', 'it', 'de', 'ja', 'ko', 'zh', 'ru']) {
      const nome = await desenhoDaPalavra(p, idioma);
      if (!nome) continue;
      setRecado('');
      return aoMudar({ tipo: 'desenho', nome });
    }
    setRecado(t('Esta palavra ainda não tem desenho: ela aparece escrita.'));
    if (cabeNoPalco(p)) aoMudar({ tipo: 'texto', texto: p });
  };
  return (
    <>
      <h2>{t('Desenhar uma palavra')}</h2>
      <form
        className="st-desenhar"
        onSubmit={(e) => {
          e.preventDefault();
          void desenhar();
        }}
      >
        <input
          type="text"
          value={palavra}
          maxLength={40}
          placeholder={t('Escreva uma palavra')}
          aria-label={t('Palavra para desenhar')}
          autoComplete="off"
          onChange={(e) => setPalavra(e.target.value)}
        />
        <button type="submit" className="st-b">
          {t('Desenhar')}
        </button>
      </form>
      <p className="st-sm" role="status">
        {recado}
      </p>
      <h2>{t('Formas')}</h2>
      <Filtros<string>
        classe="livre"
        rotulo={t('Formas')}
        valor={movel?.forma ?? null}
        opcoes={FORMAS.map(([id, n]) => ({ id, rotulo: t(n) }))}
        aoTrocar={(f) => aoMudar({ tipo: 'movimento', forma: f as FormaDoSinal, movimento })}
      />
      <h2>{t('Objetos')}</h2>
      <Filtros<string>
        classe="livre"
        rotulo={t('Objetos')}
        valor={movel?.objeto ?? null}
        opcoes={OBJETOS.map(([id, n]) => ({ id, rotulo: t(n) }))}
        aoTrocar={(o) => aoMudar({ tipo: 'movimento', objeto: o as ObjetoDoSinal, movimento })}
      />
      <h2>{t('Movimento')}</h2>
      <Filtros<string>
        classe="livre"
        rotulo={t('Movimento')}
        valor={movel ? (MOVIMENTOS.find((m) => m[1].join() === movimento.join())?.[0] ?? null) : null}
        opcoes={MOVIMENTOS.map(([n]) => ({ id: n, rotulo: t(n) }))}
        aoTrocar={(n) =>
          aoMudar({
            ...(movel ?? { tipo: 'movimento', forma: 'helice' as const }),
            movimento: MOVIMENTOS.find((m) => m[0] === n)?.[1] ?? MOVIMENTOS[0][1],
          })
        }
      />
      <Materia />
    </>
  );
}
