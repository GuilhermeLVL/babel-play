import { type MinigameId, MINIGAMES } from '@core';

import { t, tp } from '../../../lib/i18n';
import { langLabelNaUI } from '../../../lib/languages';
import type { JogoParaOQuest } from './quest/jogosNoQuest';

/**
 * O PÉ DO CARTÃO DO JOGO: a conta da rodada quando o jogo abre, ou o que falta quando não abre. A grade,
 * a ficha de conteúdo e o lobby do Quest dizem com estas MESMAS palavras. Saiu de `Play.tsx` (arquivo-deus da
 * `estrutura-por-dominio-proposta`, 3.3) com o corpo idêntico: o recorde e o idioma da fonte, que a tela
 * lia do próprio fechamento, chegam por parâmetro.
 */
export function notaDoJogo(
  j: JogoParaOQuest,
  recordeDoJogo: (jogo: MinigameId) => number | null,
  idiomaDaFonte: string,
): string {
  const liberado = j.estado.ok;
  const unidade = (n: number) =>
    j.estado.fonte === 'falas'
      ? tp(n, 'fala', 'falas')
      : j.estado.fonte === 'idioma'
        ? tp(n, 'par', 'pares')
        : tp(n, 'palavra', 'palavras');
  return (() => {
    if (liberado) {
      const total = ('pool' in j.estado ? j.estado.pool : undefined) ?? j.estado.disponiveis;
      const naRodada = j.estado.tamanhoDaRodada;
      const conta =
        naRodada < total
          ? t('{n} nesta rodada · {total} disponíveis', { n: naRodada, total })
          : t('{n} {unidade} nesta rodada', { n: naRodada, unidade: unidade(naRodada) });
      /* `fontes.js:232`: a nota de que o jogo de ouvir vai com a palavra falada (sem frase gravada). */
      const falada =
        j.estado.fonte === 'baralho' && MINIGAMES[j.id].aceitaPalavraFalada
          ? `${conta} · ${t('com palavras faladas')}`
          : conta;
      const rec = recordeDoJogo(j.id) ?? 0;
      return rec > 0 ? `${falada} · ${t('recorde {n}', { n: rec })}` : falada;
    }
    /* O MOTIVO CURTO (`fxServe()`, `fontes.js:97-106`): "Precisa de N …; aqui há M." O número é o do gate
       de verdade (`estadoDoJogo`), que vê os cartões; quando o que falta não é quantidade (voz, escrita,
       rede), a frase diz o que é, na mesma forma. */
    const motivo = 'motivo' in j.estado ? j.estado.motivo : undefined;
    const idioma = langLabelNaUI(idiomaDaFonte);
    const min = MINIGAMES[j.id].minItems;
    const ha = j.estado.disponiveis;
    if (motivo === 'sem-rede') return t('Precisa de internet para ouvir a sua voz.');
    /* O Caça-conectores e os exercícios de frase caem aqui (a Frase embaralhada JOGA com as frases da
       trilha). Ao Caça-conectores falta conector (4,5% das frases); aos exercícios de frase (Retradução,
       Ditado de frase) falta frase de sessão ou legenda, com tradução. */
    if (motivo === 'trilha-sem-frase')
      return j.id === 'conectores'
        ? t('Precisa de {min} frases com conector; a Trilha quase não tem.', { min })
        : t('Precisa de {min} frases de uma sessão ou legenda; a Trilha não tem.', { min });
    /* OS MOTIVOS DE OUTROS IDIOMAS (mandarim, árabe, japonês…) SÃO DITOS POR EXTENSO, com as palavras de
       sempre: "Precisa de N palavras" mandaria a pessoa juntar palavras que nunca abririam o jogo. Só a
       forma muda (frase com maiúscula e ponto, como os outros motivos da seção). */
    const porExtenso = (frase: string) => `${frase.charAt(0).toLocaleUpperCase()}${frase.slice(1)}.`;
    if (motivo === 'sem-lista-do-idioma') return porExtenso(t('ainda não há pares de sons em {idioma}', { idioma }));
    if (motivo === 'sem-voz') return porExtenso(t('este navegador não tem voz em {idioma}', { idioma }));
    if (motivo === 'escrita-sem-separacao')
      return porExtenso(
        t('este jogo separa as palavras da frase, e {idioma} não marca onde cada uma começa', { idioma }),
      );
    /* Antes do "aqui há N": juntar mais palavras não abre um jogo de letras (grade, teclado) num idioma
       que não se escreve com elas. */
    if (motivo === 'alfabeto-nao-suportado')
      return porExtenso(t('este jogo usa letras do alfabeto latino, e {idioma} não é escrito com elas', { idioma }));
    if (motivo === 'audio-carregando') return t('Baixando o áudio da gravação…');
    if (motivo === 'sem-clipe-de-audio') return t('As frases do baralho não têm áudio real; o Karaokê precisa dele.');
    if (j.estado.fonte === 'falas')
      return MINIGAMES[j.id].modalidade === 'frase-audio'
        ? t('Precisa de {min} frases com áudio; aqui há {ha}.', { min, ha })
        : t('Precisa de {min} frases; aqui há {ha}.', { min, ha });
    return t('Precisa de {min} palavras; aqui há {ha}.', { min, ha });
  })();
}
