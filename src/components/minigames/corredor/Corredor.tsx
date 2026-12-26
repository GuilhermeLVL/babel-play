import '../../../styles/corredor.css';

import type { ItemOutcome, MinigameItem, RoundReport } from '@core';
import { distractorsFor, scoreRound } from '@core';
import { ChevronsUp, Scissors } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { andar, faixaAberta, faixaAoLado, passoDaPista, PORTAS } from '../../../core/minigames/corredor';
import { regrasDoJogo, vezesDaAjuda } from '../../../core/minigames/regras';
import { celebrar } from '../../../lib/comemoracao';
import { t } from '../../../lib/i18n';
import { useNivelDoJogo } from '../../../lib/jogos/nivelDoJogo';
import { movimentoReduzido } from '../../../lib/movimento/reduzido';
import { flutuar } from '../../../lib/polimento/jogos';
import { sentir } from '../../../lib/polimento/sentidos';
import { aoMudarOTema, coresDoTema } from '../../../lib/sinal/coresDoTema';
import AjudasGerais from '../casca/AjudasGerais';
import { useAtalhosDasAlternativas } from '../casca/atalhos';
import { useRodada } from '../casca/CascaDaRodada';
import HudDaRodada, { BotaoDeAjuda, usePlacarDaRodada } from '../casca/HudDaRodada';
import { falarNoJogo as falar } from '../noQuest';
import { contagemDoPlacar, textosDoJogo } from '../polimento/textos';
import { desenharPista } from './pista';

interface Props {
  items: MinigameItem[];
  onFinish: (report: RoundReport) => void;
  onExit: () => void;
}

function emb<T>(a: readonly T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** Quanto a resposta fica à vista, em segundos: o erro pede mais tempo para ler a certa. */
const VENDO_O_ACERTO = 0.75;
const VENDO_O_ERRO = 1.7;

/**
 * CORREDOR — a tradução vai no alto e três portas chegam pela pista, cada uma com uma palavra. A pessoa muda de faixa e passa
 * pela certa. Jogo do Frasy, no traço de pontos do Sinal (openspec `jogo-corredor`).
 *
 * As palavras também são botões embaixo da pista: é por eles que se joga com teclado, leitor de tela ou dedo, e a pista é só
 * o desenho. Quem pediu menos movimento não tem pista correndo nem relógio: escolhe a porta, e ela responde.
 */
export default function Corredor({ items, onFinish }: Props) {
  const { ativo } = useRodada();
  const [placar, recontar] = usePlacarDaRodada('corredor');
  const nivel = useNivelDoJogo('corredor');
  const { segundos } = regrasDoJogo('corredor', nivel);
  const textos = textosDoJogo('corredor');
  const parado = useRef(movimentoReduzido()).current;

  const [i, setI] = useState(0);
  const [comecou, setComecou] = useState(false);
  const [faixa, setFaixa] = useState(1);
  const [fechadas, setFechadas] = useState<number[]>([]);
  const [resposta, setResposta] = useState<number | null>(null);
  const [sequencia, setSequencia] = useState(0);
  const [restam, setRestam] = useState(segundos);
  const [acabou, setAcabou] = useState(false);
  const [fechar, setFechar] = useState(() => vezesDaAjuda('corredor', 'fechar', nivel));

  const item = items[i] as MinigameItem | undefined;
  const portas = useMemo(
    () => (item ? emb([item.answer, ...distractorsFor(item, items, PORTAS - 1)]) : []),

    [item, items],
  );
  const certa = item ? portas.indexOf(item.answer) : -1;

  const tela = useRef<HTMLCanvasElement>(null);
  const botoes = useRef<HTMLDivElement>(null);
  /** O que anda a cada quadro mora aqui: passar pelo React sessenta vezes por segundo travaria a pista. */
  const pista = useRef({ distancia: 1, andado: 0, x: 1, correndo: false, respondida: false, ha: 0, passou: 0 });
  const vivo = useRef({ faixa, fechadas, portas, certa, segundos });
  vivo.current = { faixa, fechadas, portas, certa, segundos };
  const seq = useRef(0);
  const comDica = useRef(false);
  const comecouEm = useRef(Date.now());
  const outcomes = useRef<ItemOutcome[]>([]);
  const finalizou = useRef(false);
  const espera = useRef(0);
  useEffect(() => () => window.clearTimeout(espera.current), []);

  const terminar = useCallback(() => {
    if (finalizou.current) return;
    finalizou.current = true;
    setAcabou(true);
    const todos = outcomes.current;
    espera.current = window.setTimeout(
      () =>
        onFinish({
          gameId: 'corredor',
          items: todos,
          score: scoreRound('corredor', todos),
          durationMs: Date.now() - comecouEm.current,
        }),
      500,
    );
  }, [onFinish]);

  const seguinte = () => {
    if (i + 1 >= items.length) return terminar();
    Object.assign(pista.current, { distancia: 1, correndo: false, respondida: false, ha: 0, passou: 0 });
    comDica.current = false;
    setResposta(null);
    setFechadas([]);
    setRestam(segundos);
    setI((n) => n + 1);
  };

  /** Chegou à porta: vale a faixa em que a pessoa está. */
  const passar = (porta: number) => {
    const p = pista.current;
    if (p.respondida || !item) return;
    p.respondida = true;
    const ok = porta === certa;
    const el = botoes.current?.children[porta] as HTMLElement | undefined;
    setResposta(porta);
    outcomes.current.push({
      cardId: item.cardId,
      itemRef: item.answer,
      correct: ok,
      attempts: 1,
      ms: Math.round(p.passou * 1000),
      hinted: comDica.current,
    });
    const pontos = recontar(outcomes.current);
    if (ok) {
      const antes = passoDaPista(seq.current);
      seq.current = comDica.current ? 0 : seq.current + 1;
      celebrar({ tipo: 'acerto', combo: seq.current, el: el ?? null, pontos: pontos.ganho });
      falar(item.answer, item.lang);
      if (passoDaPista(seq.current) > antes) flutuar(tela.current, t('Mais rápido!'), 'good');
    } else {
      seq.current = 0;
      celebrar({ tipo: 'erro', el: el ?? null });
      falar(item.answer, item.lang);
    }
    setSequencia(seq.current);
  };
  const acoes = useRef({ passar, seguinte });
  acoes.current = { passar, seguinte };

  /* ── o quadro ── */
  useEffect(() => {
    const cv = tela.current;
    if (!cv) return;
    let cores = coresDoTema(cv);
    const largar = aoMudarOTema(() => (cores = coresDoTema(cv)));
    const fonte = getComputedStyle(cv).fontFamily || 'sans-serif';
    const andando = ativo && !acabou;
    if (andando && !comecou) {
      comecouEm.current = Date.now();
      setComecou(true);
    }
    let antes = performance.now();
    let pedido = 0;
    let segundo = -1;
    const quadro = (agora: number) => {
      const dt = Math.min(0.05, (agora - antes) / 1000);
      antes = agora;
      const p = pista.current;
      const v = vivo.current;
      const passo = passoDaPista(seq.current);
      if (andando && !document.hidden) {
        if (!p.respondida) {
          p.passou += dt;
          if (!parado) {
            p.distancia = andar(p.distancia, dt, v.segundos, passo, p.correndo);
            const falta = Math.ceil((p.distancia * v.segundos) / passo);
            if (falta !== segundo) {
              segundo = falta;
              setRestam(falta);
              if (falta <= 2 && falta > 0 && !p.correndo) sentir('tique', 'tick');
            }
            if (p.distancia <= 0) acoes.current.passar(v.faixa);
          }
        } else {
          const acertou = outcomes.current.at(-1)?.correct;
          p.ha += dt;
          if (!parado) p.distancia -= dt * (acertou ? 0.32 : 0.05);
          if (p.ha > (acertou ? VENDO_O_ACERTO : VENDO_O_ERRO)) acoes.current.seguinte();
        }
        const errando = p.respondida && !outcomes.current.at(-1)?.correct;
        if (!parado) p.andado += dt * (errando ? 0.12 : p.correndo ? 2.4 : 0.75 * passo);
        p.x += (v.faixa - p.x) * (1 - Math.exp(-13 * dt));
      }
      desenharPista(
        cv,
        {
          andado: p.andado,
          /* com mais tempo no relógio, a porta espera no fundo */
          distancia: Math.min(parado ? 0.12 : 1, p.distancia),
          faixa: p.x,
          escolhida: v.faixa,
          palavras: v.portas,
          fechadas: v.fechadas,
          resposta: p.respondida ? { certa: v.certa, acertou: !!outcomes.current.at(-1)?.correct, ha: p.ha } : null,
        },
        cores,
        fonte,
      );
      pedido = requestAnimationFrame(quadro);
    };
    pedido = requestAnimationFrame(quadro);
    return () => {
      cancelAnimationFrame(pedido);
      largar();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `comecou` só marca o começo
  }, [ativo, acabou, parado]);

  const livre = ativo && comecou && !acabou && resposta === null;

  /** Tocar na palavra leva à faixa dela; tocar de novo (ou Enter) corre até a porta. */
  const escolher = (f: number) => {
    if (!livre || f < 0 || f >= portas.length || fechadas.includes(f) || pista.current.respondida) return;
    if (parado) {
      setFaixa(f);
      passar(f);
    } else if (f === faixa) pista.current.correndo = true;
    else {
      pista.current.correndo = false;
      setFaixa(f);
      sentir('toque', 'tick');
    }
  };
  useAtalhosDasAlternativas(portas.length, escolher, livre);
  useEffect(() => {
    if (!livre) return;
    const tecla = (e: KeyboardEvent) => {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        (e.target as HTMLElement | null)?.closest?.('input, textarea, [role=dialog]')
      )
        return;
      const lado = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      if (lado) {
        e.preventDefault();
        pista.current.correndo = false;
        setFaixa((f) => faixaAoLado(f, lado, fechadas, portas.length));
      } else if (e.key === 'ArrowUp' && !e.repeat) {
        e.preventDefault();
        escolher(faixa);
      }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  const fecharUma = () => {
    if (!livre || !item || fechar <= 0) return;
    const erradas = portas.map((_, k) => k).filter((k) => k !== certa && !fechadas.includes(k));
    if (erradas.length < 2 && portas.length > 2) return;
    const nova = [...fechadas, erradas[Math.floor(Math.random() * erradas.length)]];
    comDica.current = true;
    seq.current = 0;
    setSequencia(0);
    setFechadas(nova);
    setFaixa((f) => faixaAberta(f, nova, portas.length));
    setFechar((n) => n - 1);
  };

  const toque = useRef<number | null>(null);
  const feitos = outcomes.current.length;
  return (
    <>
      <HudDaRodada
        pontos={placar.pontos}
        sequencia={sequencia}
        acertos={placar.acertos}
        rotulo={contagemDoPlacar(Math.min(feitos, items.length), items.length, 'portas')}
        tempo={comecou && !acabou && !parado ? Math.max(0, restam) : undefined}
        progresso={feitos / Math.max(1, items.length)}
        feito={feitos / Math.max(1, items.length)}
        pouco={!parado && restam <= 2 && resposta === null}
        ajudas={
          <>
            <BotaoDeAjuda
              icone={Scissors}
              rotulo="Fechar 1 porta"
              resta={fechar}
              title="Conta como dica: zera o combo"
              data-ajuda="fechar"
              onClick={fecharUma}
            />
            <AjudasGerais
              jogo="corredor"
              parado={!ativo || acabou}
              aoGanharTempo={(s) => {
                if (!livre || parado) return false;
                pista.current.correndo = false;
                pista.current.distancia += (s * passoDaPista(seq.current)) / segundos;
              }}
              resposta={() => (livre ? (item?.answer ?? null) : null)}
              aoVerResposta={() => {
                comDica.current = true;
                seq.current = 0;
                setSequencia(0);
              }}
            />
          </>
        }
      />
      {textos && <p className="pj-instr">{textos.instr}</p>}
      <div className="pj-miolo corredor" data-testid="corredor">
        <p className="corredor-pergunta" aria-live="polite">
          {comecou && item ? item.prompt : t('Prepare-se')}
        </p>
        <div className="corredor-pista" key="pista">
          <canvas
            ref={tela}
            aria-hidden
            onPointerDown={(e) => {
              toque.current = e.clientX;
            }}
            onPointerUp={(e) => {
              if (toque.current === null || !livre) return;
              const d = e.clientX - toque.current;
              toque.current = null;
              if (parado || Math.abs(d) < 24) {
                const r = e.currentTarget.getBoundingClientRect();
                escolher(Math.min(portas.length - 1, Math.floor(((e.clientX - r.left) / r.width) * portas.length)));
              } else setFaixa((f) => faixaAoLado(f, d < 0 ? -1 : 1, fechadas, portas.length));
            }}
          />
        </div>
        <div ref={botoes} className="corredor-portas" role="group" aria-label={t('Portas')} lang={item?.lang}>
          {portas.map((palavra, k) => (
            <button
              key={`${i}-${palavra}`}
              type="button"
              aria-pressed={k === faixa}
              disabled={!livre || fechadas.includes(k)}
              className={
                [
                  resposta !== null && k === certa && 'certa',
                  resposta === k && k !== certa && 'errada',
                  fechadas.includes(k) && 'fechada',
                ]
                  .filter(Boolean)
                  .join(' ') || undefined
              }
              onClick={() => escolher(k)}
            >
              <kbd aria-hidden>{k + 1}</kbd>
              <span>{comecou ? palavra : '···'}</span>
              {k === faixa && livre && !parado && <ChevronsUp aria-hidden />}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
