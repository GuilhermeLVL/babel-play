/**
 * O FÔLEGO DO APARELHO: quantos grãos ele aguenta sem engasgar. Olha o tempo entre quadros em janelas de um segundo, pela MEDIANA (um
 * engasgo solto é da página, não da cena), e desce um degrau quando a maioria dos quadros atrasa. Se descer não melhora nada, o atraso
 * não era dos grãos (tela de 30 Hz, economia de bateria): devolve tudo e não mexe mais.
 */
export const DEGRAUS = [
  { graos: 1, dpr: 2 },
  { graos: 0.62, dpr: 1.5 },
  { graos: 0.38, dpr: 1.25 },
  { graos: 0.22, dpr: 1 },
] as const;
const JANELA = 48;
/** Acima disto (perto de 45 quadros por segundo) o movimento já não parece contínuo. */
const LENTO_MS = 22;

export function criarFolego(inicio = 0, aoMudar?: (degrau: number) => void) {
  let degrau = Math.max(0, Math.min(DEGRAUS.length - 1, Math.floor(inicio) || 0));
  let quadros: number[] = [];
  let antesDeDescer = 0;
  /** Janelas lentas seguidas: uma só pode ser o computador ocupado com outra coisa. */
  let lentas = 0;
  let desistiu = false;
  const ir = (d: number) => {
    degrau = d;
    aoMudar?.(d);
  };
  return {
    get agora() {
      return DEGRAUS[degrau];
    },
    /** `ms` desde o quadro anterior. Intervalo grande é pausa (aba escondida, descanso), não lentidão. */
    contar(ms: number) {
      if (desistiu || ms <= 0 || ms > 250) return;
      quadros.push(ms);
      if (quadros.length < JANELA) return;
      const meio = quadros.sort((a, b) => a - b)[JANELA >> 1];
      quadros = [];
      if (meio <= LENTO_MS) return void (antesDeDescer = lentas = 0);
      if (++lentas < 2) return;
      lentas = 0;
      if (antesDeDescer && degrau >= 2 && meio > antesDeDescer * 0.92) {
        desistiu = true;
        return ir(0);
      }
      if (degrau === DEGRAUS.length - 1) return;
      antesDeDescer ||= meio;
      ir(degrau + 1);
    },
  };
}
