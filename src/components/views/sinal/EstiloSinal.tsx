import React, { useEffect, useState } from 'react';

import { FONTE_OPTIONS, type FonteType, type ThemeType } from '../../../lib/appearance';
import { carregarFontesDoTema } from '../../../lib/fontesDosTemas';
import { lerPaletaAtiva, paletaPorId } from '../../../lib/galeria/paletas';
import { t } from '../../../lib/i18n';
import { CATALOGO_DA_LOJA } from '../../../lib/loja';
import type { CenaDoSinal, FormaDoSinal, ObjetoDoSinal } from '../../../lib/sinal/cenas';
import { cabeNoPalco } from '../../../lib/sinal/cenas';
import { MATERIAS, mudarGosto, useGosto } from '../../../lib/sinal/gosto';
import { desenhoDaPalavra } from '../../../lib/sinal/palavras';
import type { AgeProfileType } from '../../shell/navItems';
import { CenarioEmMiniatura } from '../../sinal/CenarioDoTema';
import CenaSinal from '../../sinal/CenaSinal';
import { CoresProprias, MaisDoVisual } from './MaisDoVisual';
import { Filtros, Seg, TelaSinal } from './pecas';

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

/** Todos de graça (26/12/2026). O Sinal vem primeiro: é o da casa. */
const TEMAS = CATALOGO_DA_LOJA.filter((i) => i.tipo === 'tema').sort(
  (a, b) => Number(b.alvo === 'sinal') - Number(a.alvo === 'sinal'),
);

/**
 * ESTILO (protótipo "Frasy Sinal"): à esquerda, as letras em partículas no seu tema; à direita, o tema, a letra e a matéria do som,
 * ou o laboratório das partículas. É a única tela do visual (27/12/2026: saíram a Loja, a Maestria, a Temporada e as Conquistas):
 * tudo é de todo mundo, tocar já veste, e o resto do visual abre na própria lista do fim.
 */
export default function EstiloSinal({
  theme,
  setTheme,
  fonte,
  setFonte,
  escuro,
  aoTrocarModo,
  ageProfile,
  setAgeProfile,
}: {
  theme: ThemeType;
  setTheme: (t: ThemeType) => void;
  fonte: FonteType;
  setFonte: (f: FonteType) => void;
  escuro: boolean;
  aoTrocarModo: () => void;
  ageProfile: AgeProfileType;
  setAgeProfile: (p: AgeProfileType) => void;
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

  /* Cada cartão usa a letra do tema dele. São arquivos pequenos, e só esta tela os pede. */
  useEffect(() => TEMAS.forEach((i) => carregarFontesDoTema(i.alvo)), []);
  const doTema = TEMAS.find((i) => i.alvo === theme);
  const paleta = theme === 'custom' ? lerPaletaAtiva() : null;

  return (
    <TelaSinal nome="estilo" data-testid="estilo">
      <div className="st-gosto">
        <div className="st-gosto-palco">
          <CenaSinal
            className="st-cena-cheia"
            cena={aba === 'tema' ? { tipo: 'texto', texto: cenaDoTexto, duasCores: true } : lab}
          />
          <h1>{t('O som com a sua cara.')}</h1>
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
              <h2>{t('Tema')}</h2>
              {doTema && (
                <p className="st-sm st-tema-desc" role="status">
                  {(paleta && paletaPorId(paleta)?.nome) || t(doTema.desc)}
                </p>
              )}
              <div className="st-temas">
                {TEMAS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-px-tema={item.alvo}
                    aria-pressed={theme === item.alvo}
                    onClick={() => item.alvo !== theme && setTheme(item.alvo as ThemeType)}
                  >
                    <span className="st-tema" data-theme={item.alvo} aria-hidden>
                      <CenarioEmMiniatura tema={item.alvo} escuro={escuro} />
                      <b>Aa</b>
                      <u />
                    </span>
                    <span>{t(item.nome)}</span>
                  </button>
                ))}
              </div>
              {theme === 'custom' && <CoresProprias setTheme={setTheme} />}
              <h2>{t('Letra')}</h2>
              <Filtros<FonteType>
                classe="livre"
                rotulo={t('Letra')}
                valor={fonte}
                opcoes={FONTE_OPTIONS.map((f) => ({ id: f.id, rotulo: t(f.name.replace(/ \(.*/, '')) }))}
                aoTrocar={setFonte}
              />
              <Materia />
              <h2>{t('Mais do seu visual')}</h2>
              <MaisDoVisual
                theme={theme}
                setTheme={setTheme}
                fonte={fonte}
                setFonte={setFonte}
                ageProfile={ageProfile}
                setAgeProfile={setAgeProfile}
              />
            </>
          ) : (
            <Laboratorio cena={lab} aoMudar={setLab} />
          )}
        </div>
      </div>
    </TelaSinal>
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
