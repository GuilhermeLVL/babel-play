import type { ItemOutcome, MinigameItem, RoundReport } from '@core';
import { scoreRound } from '@core';
import { Eye } from 'lucide-react';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { regrasDoJogo, vezesDaAjuda } from '../../core/minigames/regras';
import { celebrar } from '../../lib/comemoracao';
import { t } from '../../lib/i18n';
import { useNivelDoJogo } from '../../lib/jogos/nivelDoJogo';
import { polido, reduz } from '../../lib/polimento/base';
import { distribuir, juntarPar, recolher, virarCarta } from '../../lib/polimento/cartas';
import { tremer } from '../../lib/polimento/jogos';
import { sentir } from '../../lib/polimento/sentidos';
import { useNaMesa } from '../views/sinal/MesaSinal';
import { useRodada } from './casca/CascaDaRodada';
import HudDaRodada, { BotaoDeAjuda, usePlacarDaRodada } from './casca/HudDaRodada';
import { falarNoJogo as falar } from './noQuest';
import { contagemDoPlacar, textosDoJogo } from './polimento/textos';

/**
 * MEMÓRIA — o tabuleiro do protótipo (`jogos5.js:44-111`; o movimento das cartas é de `lib/polimento/cartas.ts`).
 * Dezesseis cartas (doze no Fácil) saem do baralho desenhado ao lado da mesa; duas viradas por vez; o par fica
 * aberto e o que não combina treme e fecha sozinho.
 *
 * As regras e os números são os do protótipo. O que é do app: as palavras (as suas), a nota de revisão
 * de cada par e o placar comum da rodada.
 */

interface Props {
  items: MinigameItem[];
  onFinish: (report: RoundReport) => void;
  onExit: () => void;
}

interface Carta {
  id: string;
  /** O par a que a carta pertence (`data-par`). */
  k: number;
  t: string;
  /** A palavra do par, que é a que se ouve ao fechar (`data-en`). */
  en: string;
}

/** `emb` de `jogos.js:72-79`. */
function emb<T>(a: readonly T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export default function MemoriaDoPrototipo({ items, onFinish }: Props) {
  const { ativo } = useRodada();
  const [placar, recontar] = usePlacarDaRodada('memory');
  const nivel = useNivelDoJogo('memory');
  const regras = regrasDoJogo('memory', nivel);
  const textos = textosDoJogo('memory');

  /* `jogos5.js:50-52`: os pares do nível, e as cartas embaralhadas UMA vez por rodada. */
  const pares = useMemo(() => items.slice(0, regras.pares), [items, regras.pares]);
  const cartas = useMemo<Carta[]>(
    () =>
      emb(
        pares.flatMap((it, k) => [
          { id: `p${k}`, k, t: it.answer, en: it.answer },
          { id: `t${k}`, k, t: it.prompt, en: it.answer },
        ]),
      ),
    [pares],
  );
  const total = pares.length;

  /** As cartas com a face à vista (viradas agora, espiadas ou de par fechado). */
  const [viradas, setViradas] = useState<ReadonlySet<string>>(new Set());
  const [fechados, setFechados] = useState<ReadonlySet<number>>(new Set());
  /* O par que acabou de fechar vira desenho. */
  const ultimoPar = [...fechados].at(-1);
  useNaMesa(ultimoPar === undefined ? null : { desenhar: pares[ultimoPar]?.answer, lang: pares[ultimoPar]?.lang });
  const [sequencia, setSequencia] = useState(0);
  const [espiadas, setEspiadas] = useState(() => vezesDaAjuda('memory', 'espiar', nivel));

  const mesa = useRef<HTMLDivElement>(null);
  const els = useRef(new Map<string, HTMLButtonElement>());
  const abertas = useRef<Carta[]>([]);
  const vistas = useRef(new Set<string>());
  const feitos = useRef(new Set<number>());
  const trava = useRef(false);
  const seq = useRef(0);
  const comDica = useRef(false);
  const tentativas = useRef(new Map<number, number>());
  const inicio = useRef(Date.now());
  const outcomes = useRef<ItemOutcome[]>([]);
  const esperas = useRef<number[]>([]);
  const finalizou = useRef(false);

  const depois = (ms: number, f: () => void) => {
    esperas.current.push(window.setTimeout(f, ms));
  };
  useEffect(() => () => esperas.current.forEach((t) => window.clearTimeout(t)), []);

  const face = (id: string, aberta: boolean) =>
    setViradas((v) => {
      const n = new Set(v);
      if (aberta) n.add(id);
      else n.delete(id);
      return n;
    });

  /** A carta vira, e a face troca quando ela está de perfil (`lib/polimento/cartas.ts`). */
  const girar = (c: Carta, aberta: boolean) => {
    if (polido() && !reduz()) sentir('vira', 'select');
    void virarCarta(els.current.get(c.id), () => face(c.id, aberta));
  };
  /** Os elementos na ordem da mesa. */
  const naMesa = () => cartas.map((c) => els.current.get(c.id)).filter((x): x is HTMLButtonElement => !!x);

  /* As cartas saem do baralho desenhado ao lado da mesa, uma a uma. */
  useLayoutEffect(() => {
    distribuir(mesa.current, naMesa());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uma vez, ao montar a mesa
  }, []);

  const conta = (k: number) => tentativas.current.set(k, (tentativas.current.get(k) ?? 0) + 1);

  /** O par fechou (`pjAcerto`, `jogos.js:224-239`): a nota do par, o placar e o fim da rodada. */
  const acertar = (a: Carta, b: Carta) => {
    const dica = comDica.current;
    comDica.current = false;
    seq.current = dica ? 0 : seq.current + 1;
    setSequencia(seq.current);
    conta(a.k);
    feitos.current.add(a.k);
    setFechados(new Set(feitos.current));
    const it = pares[a.k];
    outcomes.current.push({
      cardId: it.cardId,
      itemRef: it.answer,
      correct: true,
      attempts: tentativas.current.get(a.k) ?? 1,
      ms: Date.now() - inicio.current,
      hinted: dica,
    });
    const p = recontar(outcomes.current);
    celebrar({ tipo: 'acerto', combo: seq.current, el: els.current.get(b.id) ?? null, pontos: p.ganho });
    juntarPar(els.current.get(a.id), els.current.get(b.id));
    falar(a.en, it.lang);
    if (feitos.current.size < total || finalizou.current) return;
    finalizou.current = true;
    const todos = outcomes.current;
    /* O último par se junta e, na metade final da pausa de sempre, as cartas voltam ao baralho: a mesa não some num corte. */
    depois(480, () => recolher(mesa.current, naMesa(), 400));
    depois(900, () =>
      onFinish({
        gameId: 'memory',
        items: todos,
        score: scoreRound('memory', todos),
        durationMs: Date.now() - inicio.current,
      }),
    );
  };

  /* `pj.clique`, `jogos5.js:65-99`. */
  const clicar = (c: Carta) => {
    if (!ativo || trava.current || finalizou.current) return;
    if (abertas.current.includes(c) || viradas.has(c.id) || feitos.current.has(c.k)) return;
    abertas.current.push(c);
    girar(c, true);
    if (abertas.current.length < 2) return;
    trava.current = true;
    const [a, b] = abertas.current;
    abertas.current = [];
    depois(regras.compararEmMs, () => {
      if (a.k === b.k) {
        trava.current = false;
        return acertar(a, b);
      }
      /* Só conta como erro quando a pessoa já tinha visto uma das duas: virar carta nova é explorar, não errar. */
      if (vistas.current.has(a.id) || vistas.current.has(b.id)) {
        if (vistas.current.has(a.id)) conta(a.k);
        if (vistas.current.has(b.id)) conta(b.k);
        seq.current = 0;
        comDica.current = false;
        setSequencia(0);
        celebrar({ tipo: 'erro', el: null });
      } else {
        seq.current = 0;
        setSequencia(0);
        sentir('solta', 'close');
      }
      vistas.current.add(a.id).add(b.id);
      for (const x of [a, b]) tremer(els.current.get(x.id));
      /* As duas fecham sozinhas; no Fácil ficam abertas mais tempo para dar para guardar. */
      depois(regras.fecharErradoEmMs, () => {
        girar(a, false);
        girar(b, false);
        trava.current = false;
      });
    });
  };

  /* `pj.ajuda`, `jogos5.js:100-109`: Espiar abre todas as fechadas por um instante. Custa: zera o combo. */
  const espiar = () => {
    if (!ativo || trava.current || finalizou.current || espiadas <= 0) return;
    trava.current = true;
    const fechadas = cartas.filter((c) => !feitos.current.has(c.k) && !viradas.has(c.id));
    for (const c of fechadas) {
      girar(c, true);
      vistas.current.add(c.id);
    }
    depois(regras.espiarMs, () => {
      for (const c of fechadas) if (!abertas.current.includes(c)) girar(c, false);
      trava.current = false;
    });
    seq.current = 0;
    comDica.current = true;
    setSequencia(0);
    setEspiadas((n) => n - 1);
  };

  return (
    <>
      <HudDaRodada
        pontos={placar.pontos}
        sequencia={sequencia}
        acertos={fechados.size}
        rotulo={contagemDoPlacar(fechados.size, total, 'pares')}
        progresso={fechados.size / Math.max(1, total)}
        ajudas={
          <BotaoDeAjuda
            icone={Eye}
            rotulo="Espiar"
            resta={espiadas}
            title="Conta como dica: zera o combo"
            data-ajuda="espiar"
            onClick={espiar}
          />
        }
      />
      {textos && <p className="pj-instr" dangerouslySetInnerHTML={{ __html: textos.instr }} />}
      <div className="pj-miolo">
        <div
          ref={mesa}
          className="tabuleiro w-full"
          aria-label={t('Tabuleiro')}
          style={{ margin: 'auto', gridTemplateColumns: 'repeat(4,1fr)', maxWidth: 720, perspective: 'none' }}
        >
          {cartas.map((c, i) => {
            const par = fechados.has(c.k);
            const aberta = viradas.has(c.id);
            return (
              <button
                key={c.id}
                ref={(el) => {
                  if (el) els.current.set(c.id, el);
                  else els.current.delete(c.id);
                }}
                type="button"
                aria-label={aberta ? c.t : t('Carta virada')}
                className={`carta${aberta ? ' virada' : ''}${par ? ' par' : ''}`}
                data-texto={c.t}
                data-par={c.k}
                data-en={c.en}
                style={{ '--i': i } as React.CSSProperties}
                onClick={() => clicar(c)}
              >
                {aberta ? (
                  <span className="line-clamp-3 break-words" dir="ltr">
                    {c.t}
                  </span>
                ) : (
                  <span className="verso" aria-hidden="true">
                    ?
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
