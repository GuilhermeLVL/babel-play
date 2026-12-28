import { BookA, Highlighter, Languages, Lightbulb, MessageCircleQuestion, StickyNote, X, Zap } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

import { type CorDeAnotacao, CORES_DE_ANOTACAO } from '../../../core/leitura/anotacao';
import { type Area, type Caixa, posicionarPopup } from '../../../core/leitura/balaoDaTraducao';
import type { EstadoDaFerramenta } from '../../../core/leitura/ferramentasDeIa';
import { t } from '../../../lib/i18n';
import { sairDeCena } from '../../../lib/leitor/movimentoDoLeitor';
import ExplicacaoDaFrase from '../captura/estudo/ExplicacaoDaFrase';
import { fraseDoMotivo } from './ferramentasDeIaTextos';

const NOME_DA_COR: Record<CorDeAnotacao, string> = {
  amarelo: 'amarelo',
  verde: 'verde',
  azul: 'azul',
  rosa: 'rosa',
  laranja: 'laranja',
};

export interface TrechoSelecionado {
  texto: string;
  /** A frase do trecho (o contexto da explicação). */
  frase: string;
  idioma: string;
}

/**
 * O POP-UP DO TRECHO SELECIONADO: grifar (com a cor), anotar, traduzir e — atrás da flag `ia_de_estudo` e do
 * plano, decididos pelo servidor — explicar (IA01). Flutua SOBREPOSTO junto da seleção (acima, abaixo ou ao lado, sem
 * cobrir o trecho: `posicionarPopup`) e não ocupa espaço do livro: aparecer ou sumir não repagina o texto. Esc e clique
 * fora fecham.
 */
export default function BarraDaSelecao({
  trecho,
  destino,
  traduzir,
  aoGrifar,
  aoAnotar,
  aoFechar,
  aoConhecerPlanos,
  aoVerPalavra,
  explicar,
  parceiro,
  aoPerguntar,
  modoTraducao,
  rect = null,
  area: areaDada,
  celular = false,
}: {
  trecho: TrechoSelecionado;
  /** O trecho na janela do app (fora do iframe); sem ele, o pop-up fica no pé da área do livro. */
  rect?: Caixa | null;
  /** O miolo visível do leitor, onde o pop-up pode ficar. */
  area?: Area;
  /** Toque: deixa um vão extra para as alças nativas da seleção. */
  celular?: boolean;
  /** O idioma da tradução (o da pessoa). */
  destino: string;
  traduzir: (texto: string) => Promise<string | null>;
  aoGrifar: (cor: CorDeAnotacao) => void;
  aoAnotar: (nota: string) => void;
  aoFechar: () => void;
  aoConhecerPlanos?: () => void;
  /** O trecho é UMA palavra (o toque duplo, a seleção pelo teclado): abre a folha da palavra. */
  aoVerPalavra?: () => void;
  /** O estado de "Explicar" e de "Perguntar" (`estadoDaFerramenta`): indisponível, o botão FICA e diz o porquê. */
  explicar: EstadoDaFerramenta;
  parceiro: EstadoDaFerramenta;
  /** Abre o parceiro de leitura já com este trecho. */
  aoPerguntar: () => void;
  /**
   * Só com a flag `leitor_modo_traducao` (fatia B): a tradução sai no balão junto do trecho, e o interruptor "Modo tradução"
   * faz soltar a seleção traduzir sozinho. Sem isto, "Traduzir" abre a tradução aqui na barra, como sempre foi.
   */
  modoTraducao?: { ligado: boolean; aoAlternar: () => void; aoTraduzir: () => void };
}) {
  const [modo, setModo] = useState<'acoes' | 'nota' | 'traducao' | 'explicar'>('acoes');
  /* Quem pode explicar (plano ou amostra) é o servidor; aqui só o que já se sabe. O botão indisponível não some:
     fica com `aria-disabled` (continua focável) e a razão aparece embaixo, lida pelo leitor de tela. */
  const [motivoAberto, setMotivoAberto] = useState<'explicar' | 'parceiro' | null>(null);
  const idDoMotivo = useId();
  const [nota, setNota] = useState('');
  const [traducao, setTraducao] = useState<string | null | undefined>(undefined);

  /* Sempre dentro da janela (o host do motor pode ser mais largo que ela, com as colunas); trecho fora da página: no pé. */
  const base: Area = areaDada ?? { x0: 0, y0: 0, x1: window.innerWidth, y1: window.innerHeight };
  const area: Area = {
    x0: Math.max(base.x0, 0),
    y0: Math.max(base.y0, 0),
    x1: Math.min(base.x1, window.innerWidth),
    y1: Math.min(base.y1, window.innerHeight),
  };
  const rectVisivel =
    rect && rect.x < area.x1 && rect.x + rect.w > area.x0 && rect.y < area.y1 && rect.y + rect.h > area.y0;
  const ref = useRef<HTMLElement>(null);
  const [tamanho, setTamanho] = useState({ w: 420, h: 96 });
  /* Mede o pop-up para escolher o lado; reposiciona quando o conteúdo muda de tamanho (nota, tradução, explicação). */
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => {
      const h = el.scrollHeight;
      const w = el.offsetWidth;
      setTamanho((a) => (Math.abs(a.h - h) > 1 || Math.abs(a.w - w) > 1 ? { w, h } : a));
    };
    medir();
    if (typeof ResizeObserver === 'undefined') return;
    let quadro = 0;
    const o = new ResizeObserver(() => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(medir);
    });
    o.observe(el);
    return () => {
      cancelAnimationFrame(quadro);
      o.disconnect();
    };
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    return () => sairDeCena(el, 'balao');
  }, []);
  /* Esc e clique fora fecham (o clique dentro do livro chega pelo motor: soltar a seleção já a limpa). */
  const fecharRef = useRef(aoFechar);
  fecharRef.current = aoFechar;
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fecharRef.current();
    };
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Element | null;
      /* As alças (`CamadaDeSelecao`) ajustam ESTE trecho: tocar nelas não é clicar fora. Sem elas na lista, descer o dedo
         na alça fechava a barra e limpava a seleção, e a alça sumia antes do primeiro movimento (só o arrasto rápido a
         recuperava, ao republicar o trecho). */
      if (alvo?.closest?.('.leitor-selecao, .leitor-balao, .leitor-painel, .leitor-topo, .leitor-base, .leitor-alcas'))
        return;
      fecharRef.current();
    };
    document.addEventListener('keydown', tecla);
    document.addEventListener('pointerdown', fora);
    return () => {
      document.removeEventListener('keydown', tecla);
      document.removeEventListener('pointerdown', fora);
    };
  }, []);
  const larguraSemRect = Math.round(Math.min(tamanho.w, area.x1 - area.x0 - 16));
  const pos =
    rect && rectVisivel
      ? posicionarPopup(rect, tamanho, area, { alcas: celular ? 28 : 0 })
      : {
          x: Math.round(Math.max(area.x0 + 8, (area.x0 + area.x1 - larguraSemRect) / 2)),
          y: Math.round(Math.max(area.y0 + 8, area.y1 - 8 - tamanho.h)),
          largura: larguraSemRect,
          alturaMax: Math.max(96, Math.round(area.y1 - area.y0 - 16)),
          lado: 'abaixo' as const,
        };

  const pedirTraducao = async () => {
    setModo('traducao');
    setTraducao(undefined);
    setTraducao(await traduzir(trecho.texto));
  };

  return (
    <section
      ref={ref}
      className="leitor-selecao"
      aria-label={t('Trecho selecionado')}
      data-testid="barra-da-selecao"
      data-lado={pos.lado}
      style={{
        left: pos.x,
        top: pos.y,
        width: pos.largura,
        maxHeight: pos.alturaMax,
        transformOrigin: `${rect && rectVisivel ? `${Math.round(rect.x + rect.w / 2 - pos.x)}px` : '50%'} ${pos.lado === 'acima' ? '100%' : '0'}`,
      }}
    >
      <p className="leitor-selecao-trecho" lang={trecho.idioma || undefined}>
        “{trecho.texto.length > 160 ? `${trecho.texto.slice(0, 160)}…` : trecho.texto}”
      </p>
      {modo === 'acoes' && (
        <div className="leitor-acoes">
          <div className="leitor-cores" role="group" aria-label={t('Grifar com a cor')}>
            <Highlighter aria-hidden className="leitor-cores-icone" />
            {CORES_DE_ANOTACAO.map((cor) => (
              <button
                key={cor}
                type="button"
                className="leitor-cor leitor-alvo"
                data-cor={cor}
                aria-label={t('Grifar em {cor}', { cor: t(NOME_DA_COR[cor]) })}
                onClick={() => aoGrifar(cor)}
              />
            ))}
          </div>
          {aoVerPalavra && (
            <button
              type="button"
              className="btn btn-outline leitor-alvo"
              title={t('Ver a palavra')}
              onClick={aoVerPalavra}
            >
              <BookA aria-hidden /> <span className="leitor-rotulo">{t('Ver a palavra')}</span>
            </button>
          )}
          <button
            type="button"
            className="btn btn-outline leitor-alvo"
            title={t('Nota')}
            onClick={() => setModo('nota')}
          >
            <StickyNote aria-hidden /> <span className="leitor-rotulo">{t('Nota')}</span>
          </button>
          <button
            type="button"
            className="btn btn-outline leitor-alvo"
            title={t('Traduzir')}
            onClick={() => (modoTraducao ? modoTraducao.aoTraduzir() : void pedirTraducao())}
          >
            <Languages aria-hidden /> <span className="leitor-rotulo">{t('Traduzir')}</span>
          </button>
          {modoTraducao && (
            <button
              type="button"
              className="btn btn-outline leitor-alvo"
              title={t('Modo tradução')}
              role="switch"
              aria-checked={modoTraducao.ligado}
              data-testid="selecao-modo-traducao"
              onClick={modoTraducao.aoAlternar}
            >
              <Zap aria-hidden /> <span className="leitor-rotulo">{t('Modo tradução')}</span>
            </button>
          )}
          {(
            [
              ['explicar', explicar, Lightbulb, t('Explicar'), () => setModo('explicar')],
              ['parceiro', parceiro, MessageCircleQuestion, t('Perguntar'), aoPerguntar],
            ] as const
          ).map(([chave, estado, Icone, rotulo, abrir]) => (
            <button
              key={chave}
              type="button"
              className={`btn btn-outline leitor-alvo${estado.disponivel ? '' : ' leitor-indisponivel'}`}
              aria-disabled={estado.disponivel ? undefined : true}
              aria-describedby={!estado.disponivel && motivoAberto === chave ? idDoMotivo : undefined}
              title={estado.disponivel ? rotulo : fraseDoMotivo(estado)}
              data-testid={`selecao-${chave}`}
              onClick={() => (estado.disponivel ? abrir() : setMotivoAberto((m) => (m === chave ? null : chave)))}
            >
              <Icone aria-hidden /> <span className="leitor-rotulo">{rotulo}</span>
            </button>
          ))}
          <button type="button" className="btn btn-outline leitor-alvo" aria-label={t('Fechar')} onClick={aoFechar}>
            <X aria-hidden />
          </button>
        </div>
      )}
      {modo === 'acoes' && (
        <p id={idDoMotivo} className="leitor-apoio" role="status" data-testid="selecao-motivo">
          {motivoAberto === 'explicar'
            ? fraseDoMotivo(explicar)
            : motivoAberto === 'parceiro'
              ? fraseDoMotivo(parceiro)
              : ''}
        </p>
      )}
      {modo === 'nota' && (
        <form
          className="leitor-nota-form"
          onSubmit={(e) => {
            e.preventDefault();
            aoAnotar(nota.trim());
          }}
        >
          <label htmlFor="leitor-nota-nova" className="leitor-legenda">
            {t('Sua nota sobre o trecho')}
          </label>
          <textarea
            id="leitor-nota-nova"
            className="campo"
            rows={3}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            autoFocus
          />
          <div className="leitor-acoes">
            <button type="submit" className="btn btn-solid leitor-alvo">
              {t('Salvar nota')}
            </button>
            <button type="button" className="btn btn-outline leitor-alvo" onClick={() => setModo('acoes')}>
              {t('Voltar')}
            </button>
          </div>
        </form>
      )}
      {modo === 'traducao' && (
        <div className="leitor-traducao">
          <p role="status" lang={destino || undefined}>
            {traducao === undefined ? t('Traduzindo…') : traducao || t('Não deu para traduzir agora.')}
          </p>
          <div className="leitor-acoes">
            <button type="button" className="btn btn-outline leitor-alvo" onClick={() => setModo('acoes')}>
              {t('Voltar')}
            </button>
          </div>
        </div>
      )}
      {modo === 'explicar' && (
        <div className="leitor-explicar">
          <ExplicacaoDaFrase
            fala={{ texto: trecho.frase || trecho.texto, traducao: traducao || '', lang: trecho.idioma }}
            destino={destino}
            aoConhecer={aoConhecerPlanos}
          />
          <p className="leitor-apoio">
            {t('A explicação usa a IA de estudo do seu plano. Sem ela, grifar, anotar e traduzir seguem grátis.')}
          </p>
          <div className="leitor-acoes">
            <button type="button" className="btn btn-outline leitor-alvo" onClick={() => setModo('acoes')}>
              {t('Voltar')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
