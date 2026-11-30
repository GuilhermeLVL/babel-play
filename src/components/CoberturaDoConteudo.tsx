import '../styles/cobertura.css';

import type React from 'react';
import { useEffect } from 'react';

import { FLAG_ESTUDO_PALAVRAS_V2 } from '../core/planos';
import { useCoberturaDoConteudo } from '../hooks/useCoberturaDoConteudo';
import { useFlag } from '../lib/flags';
import { t, tp } from '../lib/i18n';
import { nomeDoRotulo } from './views/leituraAtiva/rotulos';

/**
 * QUANTO DESTE CONTEÚDO VOCÊ JÁ SABE (spec `cobertura-em-sessoes-e-livros`): a linha da cobertura da Leitura ativa
 * ("Você já sabe 96% deste texto · cerca de 12 palavras novas") para a sessão e o capítulo do livro.
 *
 * O nível vem POR EXTENSO ("Bom desafio"), nunca só pela cor. Sem número honesto (sem conta, poucas sessões, idioma
 * sem espaço entre palavras, pouco texto) não renderiza nada. Mostra o que há; não cobra tempo nem pede meta.
 */
/** Esc fecha o chip aberto e devolve o foco a ele. */
function fecharComEsc(e: React.KeyboardEvent<HTMLDetailsElement>) {
  if (e.key !== 'Escape' || !e.currentTarget.open) return;
  e.preventDefault();
  e.stopPropagation();
  e.currentTarget.open = false;
  e.currentTarget.querySelector('summary')?.focus();
}

export default function CoberturaDoConteudo({
  trechos,
  idioma,
  tipo,
  compacta = false,
}: {
  /** O texto no idioma do conteúdo, em trechos (falas, parágrafos). `null` enquanto não carregou. */
  trechos: readonly string[] | null;
  idioma: string | null | undefined;
  tipo: 'sessao' | 'capitulo';
  /**
   * NA BARRA (o leitor): um chip com a porcentagem e o rótulo, que abre a frase inteira num balão. A faixa de 40 px que
   * ela ocupava entre a barra e a página volta para o texto.
   */
  compacta?: boolean;
}) {
  const c = useCoberturaDoConteudo(trechos, idioma);
  /* Flag `estudo_palavras_v2` (modelo-do-aluno 4.2): "você conhece X% das palavras", nunca "você entende X%": a conta mede palavras
     que a pessoa já guardou, não compreensão. */
  const palavras = useFlag(FLAG_ESTUDO_PALAVRAS_V2);
  /* O chip aberto fecha com um toque fora dele, como os outros balões. */
  useEffect(() => {
    if (!compacta) return;
    const fora = (e: PointerEvent) => {
      for (const d of document.querySelectorAll<HTMLDetailsElement>('details.cobertura-chip[open]'))
        if (!d.contains(e.target as Node)) d.open = false;
    };
    document.addEventListener('pointerdown', fora, true);
    return () => document.removeEventListener('pointerdown', fora, true);
  }, [compacta]);
  if (!c) return null;
  const { cobertura, rotulo } = c;
  const novas = cobertura.amostra ? 0 : cobertura.desconhecidas.length;
  const frase = palavras
    ? tipo === 'sessao'
      ? t('Você conhece {n}% das palavras desta sessão', { n: cobertura.porcentagem })
      : t('Você conhece {n}% das palavras deste capítulo', { n: cobertura.porcentagem })
    : tipo === 'sessao'
      ? t('Você já sabe {n}% desta sessão', { n: cobertura.porcentagem })
      : t('Você já sabe {n}% deste capítulo', { n: cobertura.porcentagem });
  const quantasNovas = novas > 0 ? tp(novas, 'cerca de {n} palavra nova', 'cerca de {n} palavras novas') : null;
  if (compacta) {
    return (
      <details
        className="cobertura cobertura-chip"
        data-testid="cobertura-do-conteudo"
        data-rotulo={rotulo}
        data-tipo={tipo}
        onKeyDown={fecharComEsc}
      >
        <summary>
          <span aria-hidden="true">{cobertura.porcentagem}%</span>
          <span className="cobertura-rotulo">{nomeDoRotulo(rotulo)}</span>
          <span className="sr">{frase}</span>
        </summary>
        <p className="cobertura-balao" role="note">
          <span>{frase}</span>
          <span className="cobertura-rotulo">{nomeDoRotulo(rotulo)}</span>
          {quantasNovas && <span>{quantasNovas}</span>}
        </p>
      </details>
    );
  }
  return (
    <p className="cobertura" data-testid="cobertura-do-conteudo" data-rotulo={rotulo} data-tipo={tipo}>
      <span>{frase}</span>
      <span className="cobertura-rotulo">{nomeDoRotulo(rotulo)}</span>
      {quantasNovas && <span>{quantasNovas}</span>}
    </p>
  );
}
