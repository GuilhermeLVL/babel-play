import { type CefrLevel, type ItemDaAntessala, type MinigameId, MINIGAMES } from '@core';
import type React from 'react';

import type { FiltroDaPratica } from '../../../core/minigames/filtro';
import type { AppMetrics } from '../../../data/api';
import type { FonteDeConteudo } from '../../../lib/conteudo/estado';
import type { AgeProfileType } from '../../../lib/profile';
import type { DerivedProgress } from '../../../lib/progress';
import type { RecorteDoJogar } from '../../../lib/revisao/pratica';
import type { PracticeSeed } from '../../../lib/sentences';
import type { Recording } from '../../../types';
import { familiaDoJogo } from '../../minigames/ArteDosJogos';
import type { JogoParaOQuest, TileDoQuest } from './quest/jogosNoQuest';

/**
 * AS DEFINIÇÕES DA TELA JOGAR que não dependem do estado dela: as props, a aba "Clássicos", o ajuste
 * do filtro e o mínimo de palavras. Saíram de `Play.tsx` (arquivo-deus da `estrutura-por-dominio-proposta`,
 * fatia "dados" do `mapa.csv`) sem mudar o corpo de nenhuma.
 */

export interface PlayProps {
  onChangeView: (view: string, data?: any) => void;
  ageProfile: AgeProfileType;
  progress: DerivedProgress;
  metrics: AppMetrics | null;
  /**
   * Sessão de onde jogar, quando se chega aqui pela Análise. Opcional de propósito: "Jogar"
   * continua sendo uma tela GLOBAL — a sessão é um filtro, não a casa dela. (Ver `types.ts:80-84`:
   * morar sob a Análise faria a tela exigir uma gravação e voltar a abrir em branco sem nenhuma.)
   */
  recording?: Recording | null;
  /**
   * "Praticar ISTO agora" — o trecho ou a palavra que a pessoa escolheu em outra tela (menu de
   * contexto da transcrição, painel de vocabulário) junto com o jogo que ela pediu.
   *
   * Existe porque os exercícios legados saíram e as portas de entrada deles não podiam sumir
   * junto: "praticar shadowing neste trecho" virou "Karaokê com esta fala". Sem esta prop o
   * atalho abriria o lobby genérico, e escolher uma frase específica não teria efeito nenhum —
   * botão que parece função e não é.
   */
  seed?: PracticeSeed | null;
  /**
   * O "JOGO RÁPIDO" das práticas da revisão (`lib/revisao/pratica.ts`): uma rodada só com estas
   * palavras. Com `semAgenda`, a rodada não manda nota ao agendador: é o que o selo "não mexe na sua
   * agenda" da folha das práticas promete.
   */
  recorte?: RecorteDoJogar | null;
  /** O recorte virou rodada (ou não deu para montar): o App o esquece, para não reabrir ao voltar. */
  aoUsarRecorte?: () => void;
  /**
   * Esta tela está DENTRO de outra (a aba "Jogos" da sessão), não é a view de primeiro nível.
   *
   * Muda três coisas, todas porque o dono do layout passa a ser o container da aba: o lobby
   * abre mão do seu próprio scroller e do seu padding (senão vira rolagem dentro de rolagem e
   * padding dobrado), o `<h1>` some (a sessão já tem o dela logo acima, e duas na mesma página
   * quebram a navegação por cabeçalho do leitor de tela) e a faixa de progresso do PERFIL some
   * — ela fala de nível/streak/seeds, e a aba fala de UMA sessão.
   */
  embutido?: boolean;
  /** O som do app (App.tsx): o interruptor "Sons" da pausa liga e desliga o mesmo som. */
  soundEnabled?: boolean;
  toggleSound?: () => void;
  /**
   * Embutido: quantos jogos ficaram prontos com o material desta sessão — o número da aba "Jogos"
   * (`Abas(... n)` do protótipo). Vem DAQUI, e não de uma conta paralela na sessão, para a aba e a
   * grade nunca discordarem.
   */
  aoContarProntos?: (n: number) => void;
  /**
   * DESENHO NOVO, embutido: no lugar do lobby, a sessão desenha os ladrilhos DELA (os quatro do
   * protótipo, `telas3.js:74-82`, em `analise/quest/JogosDaSessao`). Recebe os cartões como o lobby
   * do desenho novo os classifica (`tilesDoQuest`: etiqueta, apagado, o que falta), ou `null` enquanto
   * o baralho carrega, e a função que abre a rodada pelo caminho de sempre (`pedirParaJogar`).
   */
  ladrilhos?: (
    tiles: readonly TileDoQuest<JogoParaOQuest>[] | null,
    aoJogar: (id: MinigameId) => void,
  ) => React.ReactNode;
}

/* A HABILIDADE É A FAMÍLIA DO JOGO — a mesma que pinta o ponto da carta (`tomDoJogo`). Antes os
   nove culturais caíam todos em "Sintaxe & frases", e o filtro "Vocabulário" escondia o Bao e o
   Tabu, que são de palavra. */
export const habilidadeDoJogoClassico = (id: MinigameId): 'vocab' | 'escuta_fala' | 'frase_gramatica' => {
  const f = familiaDoJogo(id);
  if (f === 'palavra') return 'vocab';
  if (f === 'frase') return 'frase_gramatica';
  return 'escuta_fala';
};

/** A aba "Clássicos" do protótipo: os nove jogos de base (os outros nove são os culturais). */
export const CLASSICOS: ReadonlySet<MinigameId> = new Set<MinigameId>([
  'memory',
  'wordsearch',
  'termo',
  'scramble',
  'ditado',
  'escuta',
  'karaoke',
  'conectores',
  'retraducao',
  'ditadoDeFrase',
  'paresMinimos',
  'blitz',
]);

/**
 * Uma rodada JÁ MONTADA, esperando a pessoa decidir. É o que a antessala mostra.
 *
 * `previa` e `aplicar` descrevem a MESMA rodada: a lista é o que vai cair, não uma amostra
 * parecida. Sortear de novo na hora de jogar tornaria a antessala uma promessa falsa.
 */
export interface RodadaPronta {
  jogo: MinigameId;
  previa: ItemDaAntessala[];
  aplicar: () => void;
}

/**
 * O QUE O SELETOR DE CONTEÚDO NÃO ESCOLHE e esta tela guarda: o nível da Trilha (o painel dela) e o
 * recorte das palavras ("Buscar e organizar"). Vale por cima do conteúdo escolhido; trocar de conteúdo
 * zera o recorte.
 */
export interface AjusteDoJogar {
  nivelTrilha?: CefrLevel;
  recorte: { nuncaVistas?: boolean; pedindoRevisao?: boolean };
  midia: { comTraducao?: boolean; comFrase?: boolean };
}
export const SEM_AJUSTE: AjusteDoJogar = { recorte: {}, midia: {} };
export const TRILHA: FonteDeConteudo = { tipo: 'trilha' };
/** Os quatro recortes das palavras, com o lugar de cada um no filtro. */
export const RECORTES_DAS_PALAVRAS = ['pedindoRevisao', 'nuncaVistas', 'comTraducao', 'comFrase'] as const;
export type RecorteDasPalavras = (typeof RECORTES_DAS_PALAVRAS)[number];
/** O ajuste que um filtro guardado ou de um link traz (o que não é a fonte). */
export const ajusteDoFiltro = (f: FiltroDaPratica): AjusteDoJogar => ({
  nivelTrilha: f.fontes.length === 1 && f.fontes[0] === 'trilha' ? f.nivelTrilha : undefined,
  recorte: {
    ...(f.recorte.nuncaVistas ? { nuncaVistas: true } : {}),
    ...(f.recorte.pedindoRevisao ? { pedindoRevisao: true } : {}),
  },
  midia: {
    ...(f.midia.comTraducao ? { comTraducao: true } : {}),
    ...(f.midia.comFrase ? { comFrase: true } : {}),
  },
});
/** O MAIOR mínimo entre os jogos de palavra: abaixo disto o conteúdo é "pequeno" (`fontes.js:174`). */
export const MINIMO_DE_PALAVRAS = Math.max(
  ...(Object.keys(MINIGAMES) as MinigameId[])
    .filter((id) => MINIGAMES[id].modalidade === 'palavra')
    .map((id) => MINIGAMES[id].minItems),
);
