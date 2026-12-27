import React, { type ReactNode, useState } from 'react';

import {
  applyCustomColors,
  type CustomColors,
  type FonteType,
  readCustomColors,
  type ThemeType,
} from '../../../lib/appearance';
import { tocarPreviaDoEfeito } from '../../../lib/comemoracao';
import { equiparEfeito } from '../../../lib/comemoracao/efeitos';
import { burstFromElement } from '../../../lib/effects';
import { corDoMatiz, cromaEquipado, equiparCroma } from '../../../lib/galeria/cromas';
import { equiparItem, estaEquipado } from '../../../lib/galeria/equipar';
import {
  gravarPaletaAtiva,
  lerPaletaAtiva,
  MATIZES,
  type Paleta,
  paletaPorId,
  todasAsPaletas,
} from '../../../lib/galeria/paletas';
import { apagarPerfil, type Perfil, perfisSalvos, salvarPerfil } from '../../../lib/galeria/perfis';
import { restaurarVisualPadrao } from '../../../lib/galeria/restaurar';
import { t } from '../../../lib/i18n';
import { CATALOGO_DA_LOJA, type ItemDaLoja } from '../../../lib/loja';
import { readParticulas, setParticulas } from '../../../lib/particulas';
import { readRastro, setRastro } from '../../../lib/rastroDoMouse';
import { persistTheme } from '../../../lib/theme';
import MiniaturaDoItem from '../../MiniaturaDoItem';
import type { AgeProfileType } from '../../shell/navItems';
import { toast } from '../../Toast';
import { Filtros } from './pecas';

/**
 * O RESTO DO VISUAL, dentro da própria tela Estilo: cada linha abre ali mesmo, sem outra tela por cima.
 *
 * Tudo é de todo mundo (decisão do dono, 27/12/2026): a Loja, a Maestria, a Temporada e as Conquistas saíram. O que é preso a
 * UM jogo ou a um feito (os efeitos de maestria, as molduras e os títulos) saiu da escolha junto com elas.
 */
type Tipo = ItemDaLoja['tipo'];
const doTipo = (tipo: Tipo) => CATALOGO_DA_LOJA.filter((i) => i.tipo === tipo && !i.origemMaestria);

/** O nome sem a palavra que o título do grupo já diz ("Legenda Cinema" vira "Cinema"). */
const curto = (nome: string) =>
  t(nome)
    .replace(/^(Legenda|Cartão|Acerto|Combo|Partículas|Rastro) (?=\S)/, '')
    .replace(/^./, (l) => l.toUpperCase());

/** Como voltar ao da casa nos tipos em que o catálogo só tem as variações. */
const PADRAO: Partial<Record<Tipo, () => void>> = {
  particulas: () => setParticulas('tema'),
  'efeito-acerto': () => equiparEfeito('efeito-acerto', 'padrao'),
  'efeito-combo': () => equiparEfeito('efeito-combo', 'padrao'),
};

/** A cor da peça: a do tema, ou um dos matizes. */
function Cor({ item }: { item: ItemDaLoja }) {
  const [cor, setCor] = useState(() => cromaEquipado(item.id));
  const usar = (id: string | null) => {
    equiparCroma(item.id, id);
    setCor(id);
  };
  return (
    <div className="st-paletas" role="group" aria-label={t('Cor')}>
      <button type="button" className="do-tema" aria-pressed={cor === null} onClick={() => usar(null)}>
        {t('Do tema')}
      </button>
      {MATIZES.map((m) => (
        <button
          key={m.id}
          type="button"
          title={t(m.nome)}
          aria-label={t(m.nome)}
          aria-pressed={cor === m.id}
          onClick={() => usar(m.id)}
        >
          <i style={{ background: corDoMatiz(m.h) }} />
        </button>
      ))}
    </div>
  );
}

function Grupo({
  tipo,
  titulo,
  miniatura,
  comCor,
}: {
  tipo: Tipo;
  titulo: string;
  miniatura?: boolean;
  comCor?: boolean;
}) {
  const [, reler] = useState(0);
  const itens = doTipo(tipo);
  const atual = itens.find(estaEquipado);
  const padrao = PADRAO[tipo];
  const vestir = (item: ItemDaLoja | undefined) => {
    if (item) equiparItem(item);
    else padrao?.();
    reler((n) => n + 1);
    /* O que se escolhe aparece na hora, no próprio botão. */
    const botao = document.activeElement;
    if (tipo === 'particulas' && botao) burstFromElement(botao, 'xp');
    if (item && (tipo === 'efeito-acerto' || tipo === 'efeito-combo')) tocarPreviaDoEfeito(tipo, item.alvo, botao);
  };
  if (!miniatura)
    return (
      <>
        <h3>{titulo}</h3>
        <Filtros<string>
          classe="livre"
          rotulo={titulo}
          valor={atual?.id ?? (padrao ? '' : null)}
          opcoes={[
            ...(padrao ? [{ id: '', rotulo: t('Do tema') }] : []),
            ...itens.map((i) => ({ id: i.id, rotulo: curto(i.nome) })),
          ]}
          aoTrocar={(id) => vestir(itens.find((i) => i.id === id))}
        />
        {comCor && atual && <Cor key={atual.id} item={atual} />}
      </>
    );
  return (
    <div className="st-pecas" role="group" aria-label={titulo}>
      {itens.map((i) => (
        <button key={i.id} type="button" aria-pressed={i.id === atual?.id} onClick={() => vestir(i)}>
          <span className="st-peca" aria-hidden>
            <MiniaturaDoItem item={i} tam="grade" />
          </span>
          <span>{curto(i.nome)}</span>
        </button>
      ))}
    </div>
  );
}

function Linha({ id, nome, sobre, children }: { id: string; nome: string; sobre: string; children: ReactNode }) {
  const [aberta, setAberta] = useState(false);
  return (
    <li>
      <button
        type="button"
        data-secao={id}
        aria-expanded={aberta}
        aria-controls={`visual-${id}`}
        onClick={() => setAberta((a) => !a)}
      >
        {nome}
        <span>{sobre}</span>
      </button>
      {aberta && (
        <div className="st-mais" id={`visual-${id}`}>
          {children}
        </div>
      )}
    </li>
  );
}

interface Vestir {
  theme: ThemeType;
  setTheme: (t: ThemeType) => void;
  fonte: FonteType;
  setFonte: (f: FonteType) => void;
}

function Conjuntos({ theme, setTheme, fonte, setFonte }: Vestir) {
  const [meus, setMeus] = useState(perfisSalvos);
  const [nome, setNome] = useState('');
  const vestir = (p: Perfil) => {
    const paleta = p.paleta ? paletaPorId(p.paleta) : undefined;
    if (paleta) vestirPaleta(paleta, setTheme);
    else if (p.tema) setTheme(p.tema);
    setFonte(p.fonte);
    setParticulas(p.particulas);
    setRastro(p.rastro);
  };
  return (
    <>
      <form
        className="st-desenhar"
        onSubmit={(e) => {
          e.preventDefault();
          const paleta = theme === 'custom' ? lerPaletaAtiva() : null;
          salvarPerfil({
            nome: nome.trim() || t('Meu visual {n}', { n: meus.length + 1 }),
            icone: 'brilho',
            desc: '',
            ...(paleta ? { paleta } : { tema: theme }),
            fonte,
            particulas: readParticulas(),
            rastro: readRastro(),
          });
          setNome('');
          setMeus(perfisSalvos());
        }}
      >
        <input
          type="text"
          value={nome}
          maxLength={40}
          autoComplete="off"
          placeholder={t('Nome do conjunto')}
          aria-label={t('Nome do conjunto')}
          onChange={(e) => setNome(e.target.value)}
        />
        <button type="submit" className="st-b">
          {t('Guardar')}
        </button>
      </form>
      {meus.length === 0 && <p className="st-sm">{t('Guarde o visual de agora para voltar a ele com um toque.')}</p>}
      <ul className="st-conjuntos">
        {meus.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => vestir(p)}>
              {p.nome}
            </button>
            <button
              type="button"
              className="st-lk"
              aria-label={t('Apagar {nome}', { nome: p.nome })}
              onClick={() => {
                apagarPerfil(p.id);
                setMeus(perfisSalvos());
              }}
            >
              {t('Apagar')}
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="st-b o p"
        onClick={() => {
          const padrao = restaurarVisualPadrao();
          setTheme(padrao.tema);
          setFonte(padrao.fonte);
          toast.ok(t('Visual original de volta.'));
        }}
      >
        {t('Voltar ao visual original')}
      </button>
    </>
  );
}

const LEITURA: readonly [AgeProfileType, string, string][] = [
  ['kids', 'Jogo', 'Missões e linguagem de jogo.'],
  ['pro', 'Direta', 'Mais coisa na tela, menos conversa.'],
  ['senior', 'Ampliada', 'Passo a passo, botões maiores e mais respiro.'],
];

export function MaisDoVisual({
  ageProfile,
  setAgeProfile,
  ...vestir
}: Vestir & { ageProfile: AgeProfileType; setAgeProfile: (p: AgeProfileType) => void }) {
  return (
    <ul className="st-lista">
      <Linha id="efeitos" nome={t('Efeitos ao tocar')} sobre={t('faíscas e rastro')}>
        <Grupo tipo="particulas" titulo={t('Faíscas')} comCor />
        <Grupo tipo="rastro" titulo={t('Rastro do ponteiro')} />
      </Linha>
      <Linha id="legendas" nome={t('Legendas')} sobre={t('o estilo da legenda flutuante')}>
        <Grupo tipo="legenda" titulo={t('Legendas')} miniatura />
      </Linha>
      <Linha id="jogos" nome={t('Jogos')} sobre={t('o que acontece quando você acerta')}>
        <Grupo tipo="efeito-acerto" titulo={t('Ao acertar')} />
        <Grupo tipo="efeito-combo" titulo={t('Em sequência')} />
      </Linha>
      <Linha id="conjuntos" nome={t('Conjuntos')} sobre={t('guardar e trocar o visual inteiro')}>
        <Conjuntos {...vestir} />
      </Linha>
      <Linha id="acessibilidade" nome={t('Leitura')} sobre={t('tamanho e linguagem')}>
        <Filtros<AgeProfileType>
          classe="livre"
          rotulo={t('Leitura')}
          valor={ageProfile}
          opcoes={LEITURA.map(([id, nome]) => ({ id, rotulo: t(nome) }))}
          aoTrocar={setAgeProfile}
        />
        <p className="st-sm">{t(LEITURA.find(([id]) => id === ageProfile)?.[2] ?? '')}</p>
      </Linha>
    </ul>
  );
}

function vestirPaleta(p: Paleta, setTheme: (t: ThemeType) => void) {
  const cores: CustomColors = { canvas: p.canvas, surface: p.surface, ink: p.ink, accent: p.accent };
  applyCustomColors(cores);
  persistTheme({ customColors: cores });
  setTheme('custom');
  gravarPaletaAtiva(p.id);
}

const CAMPOS: readonly [keyof CustomColors, string][] = [
  ['accent', 'Destaque'],
  ['canvas', 'Fundo'],
  ['surface', 'Cartão'],
  ['ink', 'Texto'],
];
/** As paletas de autor (as geradas por matiz são centenas: a pessoa chega nelas pelas quatro cores). */
const PALETAS = todasAsPaletas().slice(0, 18);

/** As cores do tema próprio, na própria tela: quatro cores e as paletas prontas. */
export function CoresProprias({ setTheme }: { setTheme: (t: ThemeType) => void }) {
  const [cores, setCores] = useState<CustomColors>(readCustomColors);
  const [ativa, setAtiva] = useState(lerPaletaAtiva);
  const mudar = (campo: keyof CustomColors, valor: string) => {
    const nova = { ...cores, [campo]: valor };
    setCores(nova);
    applyCustomColors(nova);
    persistTheme({ customColors: nova });
    gravarPaletaAtiva(null);
    setAtiva(null);
  };
  return (
    <>
      <div className="st-cores">
        {CAMPOS.map(([campo, nome]) => (
          <label key={campo}>
            <input type="color" value={cores[campo]} onChange={(e) => mudar(campo, e.target.value)} />
            {t(nome)}
          </label>
        ))}
      </div>
      <div className="st-paletas" role="group" aria-label={t('Paletas prontas')}>
        {PALETAS.map((p) => (
          <button
            key={p.id}
            type="button"
            title={p.nome}
            aria-label={p.nome}
            aria-pressed={ativa === p.id}
            onClick={() => {
              vestirPaleta(p, setTheme);
              setCores({ canvas: p.canvas, surface: p.surface, ink: p.ink, accent: p.accent });
              setAtiva(p.id);
            }}
          >
            {[p.canvas, p.accent, p.ink].map((c) => (
              <i key={c} style={{ background: c }} />
            ))}
          </button>
        ))}
      </div>
    </>
  );
}
