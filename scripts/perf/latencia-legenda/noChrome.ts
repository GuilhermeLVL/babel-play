/**
 * A LEGENDA MEDIDA NO CHROME DE VERDADE, com o app local aberto e sem gravar nada: toca a narração da história (voz de `public/historias`) como
 * se fosse o som do computador e anota, por fala, quando o texto e a tradução DEFINITIVOS aparecem na tela.
 *
 *   const m = await import('/scripts/perf/latencia-legenda/noChrome.ts'); m.preparar();   // antes de tocar em "Começar"
 *   // toque em Começar (o gesto libera o áudio), e então:
 *   await m.tocar({ capitulo: 1, voz: 'emma', falas: 12 }); m.resumo();
 *
 * Tudo conta do último quadro de voz (`frasy:fala:fim`), a mesma âncora da bancada.
 */
interface Fala {
  id: string;
  fimVoz: number;
  /** Cada texto que a tela mostrou, com a hora. */
  original: [number, string][];
  traducao: [number, string][];
}
const falas = new Map<string, Fala>();
let ctx: AudioContext | null = null;
let saida: MediaStreamAudioDestinationNode | null = null;
let longos: number[] = [];

const doId = (id: string): Fala => {
  let f = falas.get(id);
  if (!f) falas.set(id, (f = { id, fimVoz: 0, original: [], traducao: [] }));
  return f;
};

/** Troca o compartilhamento de tela pela nossa trilha. Vale até recarregar a página. */
export function preparar(): void {
  ctx = new AudioContext({ sampleRate: 48000 });
  saida = ctx.createMediaStreamDestination();
  navigator.mediaDevices.getDisplayMedia = async () => {
    await ctx!.resume();
    const tela = document.createElement('canvas');
    tela.width = tela.height = 2;
    tela.getContext('2d')!.fillRect(0, 0, 2, 2);
    return new MediaStream([...tela.captureStream(1).getVideoTracks(), ...saida!.stream.clone().getAudioTracks()]);
  };
  new PerformanceObserver((l) => {
    for (const m of l.getEntries() as PerformanceMark[])
      if (m.name === 'frasy:fala:fim') doId((m.detail as { id: string }).id).fimVoz = m.startTime;
  }).observe({ type: 'mark' });
  new PerformanceObserver((l) => longos.push(...l.getEntries().map((e) => e.duration))).observe({ type: 'longtask' });
  /* O que a tela tem agora, por fala: lido do estado que o app expõe para a bancada (`__falasDaTela`). */
  const olhar = () => {
    const t = performance.now();
    const w = window as unknown as { __falasDaTela?: () => { id: string; original: string; traducao: string }[] };
    for (const s of w.__falasDaTela?.() ?? []) {
      const f = doId(s.id);
      if (s.original && f.original.at(-1)?.[1] !== s.original) f.original.push([t, s.original]);
      if (s.traducao && s.traducao !== '…' && f.traducao.at(-1)?.[1] !== s.traducao) f.traducao.push([t, s.traducao]);
    }
  };
  /* Relógio num worker: com a aba escondida (a janela flutuante por cima de outro site) o da página para. */
  const relogio = new Worker(
    URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),16)'], { type: 'text/javascript' })),
  );
  relogio.onmessage = olhar;
}

export async function tocar(o: { capitulo: number; voz: string; falas: number; pausaMs?: number }): Promise<void> {
  const pasta = `/historias/alice-${o.capitulo}/${o.voz}`;
  let n = 0;
  for (let ep = 1; ep < 8 && n < o.falas; ep++)
    for (let i = 0; i < 20 && n < o.falas; i++) {
      const r = await fetch(`${pasta}/${ep}-${String(i).padStart(2, '0')}.mp3`);
      if (!r.ok || !/audio|octet/.test(r.headers.get('content-type') ?? '')) break;
      const som = await ctx!.decodeAudioData(await r.arrayBuffer());
      const fonte = ctx!.createBufferSource();
      fonte.buffer = som;
      fonte.connect(saida!);
      await new Promise<void>((ok) => {
        fonte.onended = () => ok();
        fonte.start();
      });
      await new Promise((ok) => setTimeout(ok, o.pausaMs ?? 1600));
      n++;
    }
}

/** Quantas vezes o texto da tela ENCOLHEU (o que se vê como tremida). */
const encolheu = (l: [number, string][]) => l.filter(([, s], i) => i > 0 && s.length < l[i - 1][1].length * 0.7).length;
const quantil = (v: number[], q: number) =>
  v.length ? Math.round([...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(v.length * q))]) : null;

/** ms do fim da voz até o texto (e a tradução) que FICOU aparecer pela primeira vez, sem mudar depois. */
export function resumo() {
  const chegou = (l: [number, string][], fim: number) => (l.length && fim ? l.at(-1)![0] - fim : null);
  const prontas = [...falas.values()].filter((f) => f.fimVoz);
  const o = prontas.map((f) => chegou(f.original, f.fimVoz)).filter((x) => x !== null);
  const t = prontas.map((f) => chegou(f.traducao, f.fimVoz)).filter((x) => x !== null);
  const trocas = prontas.map((f) => f.original.length);
  return {
    falas: prontas.length,
    originalMs: { p50: quantil(o, 0.5), p75: quantil(o, 0.75), p95: quantil(o, 0.95) },
    traducaoMs: { p50: quantil(t, 0.5), p75: quantil(t, 0.75), p95: quantil(t, 0.95) },
    textosPorFala: quantil(trocas, 0.5),
    encolheuPorFala:
      Math.round((prontas.reduce((s, f) => s + encolheu(f.original), 0) / (prontas.length || 1)) * 100) / 100,
    tarefasLongas: { n: longos.length, maiorMs: Math.round(Math.max(0, ...longos)) },
  };
}
export const bruto = () => [...falas.values()];
export const zerar = () => {
  falas.clear();
  longos = [];
};
