/**
 * O FÔLEGO DO APARELHO: quantos grãos ele aguenta sem engasgar. Olha o tempo entre quadros em janelas curtas, pela MEDIANA (um engasgo solto é da
 * página, não da cena), e desce quando a maioria dos quadros atrasa: um degrau se falta pouco, mais se falta muito.
 *
 * O enfeite nunca pode custar a legenda. Se nem o menor degrau anda, a cena PARA: fica o desenho pronto, e o processador livre para ouvir e traduzir.
 * Se descer não melhora nada e o atraso é de tela de 30 Hz ou de economia de bateria, ele não era dos grãos: devolve tudo e não mexe mais.
 */
export const DEGRAUS = [
  { graos: 1, dpr: 2, parada: false },
  { graos: 0.62, dpr: 1.5, parada: false },
  { graos: 0.38, dpr: 1.25, parada: false },
  { graos: 0.22, dpr: 1, parada: false },
  { graos: 0.3, dpr: 1, parada: true },
] as const;
export const PARADA = DEGRAUS.length - 1;
const JANELA = 48;
/** No aparelho muito lento 48 quadros levam dez segundos: a janela também fecha pelo tempo. */
const JANELA_MS = 1100;
const MINIMO = 5;
/** Acima disto (perto de 45 quadros por segundo) o movimento já não parece contínuo. */
const LENTO_MS = 22;
/** Uma tela de 30 Hz dá 33 ms. Acima disto quem atrasa é o desenho. */
const TELA_LENTA_MS = 38;
/** Abaixo de uns 12 quadros por segundo não há movimento a salvar: vai direto ao fim. */
const TRAVADO_MS = 80;
/** Intervalo maior que isto é pausa (aba escondida, descanso), não lentidão. */
const PAUSA_MS = 1500;

export function criarFolego(inicio = 0, aoMudar?: (degrau: number) => void) {
  let degrau = Math.max(0, Math.min(PARADA, Math.floor(inicio) || 0));
  let quadros: number[] = [];
  let soma = 0;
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
    /** `ms` desde o quadro anterior. */
    contar(ms: number) {
      if (desistiu || degrau === PARADA || ms <= 0) return;
      if (ms > PAUSA_MS) {
        quadros = [];
        soma = 0;
        return;
      }
      quadros.push(ms);
      soma += ms;
      if (quadros.length < JANELA && (soma < JANELA_MS || quadros.length < MINIMO)) return;
      const meio = quadros.sort((a, b) => a - b)[quadros.length >> 1];
      quadros = [];
      soma = 0;
      if (meio <= LENTO_MS) return void (antesDeDescer = lentas = 0);
      if (++lentas < 2) return;
      lentas = 0;
      if (meio > TRAVADO_MS) return ir(PARADA);
      if (antesDeDescer && degrau >= 2 && meio > antesDeDescer * 0.92 && meio < TELA_LENTA_MS) {
        desistiu = true;
        return ir(0);
      }
      antesDeDescer ||= meio;
      const proximo = degrau + (meio > TELA_LENTA_MS ? 2 : 1);
      if (proximo < PARADA || meio > TELA_LENTA_MS) return ir(Math.min(PARADA, proximo));
      if (degrau < PARADA - 1) ir(PARADA - 1);
    },
  };
}
