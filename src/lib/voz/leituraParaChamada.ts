/**
 * A LEITURA DE "VOCÊ" PARA A CHAMADA (`interprete-conversa-virtual`, tarefas 3.3 e 3.4; chave `babel.interprete.virtualSaida`,
 * desligada). A tradução da fala da pessoa (já no idioma da outra) é sintetizada pela voz natural do app e tocada na SAÍDA que
 * ela confirmou na folha (o microfone virtual: VB-Cable, BlackHole), em vez de nos alto-falantes. "Ouvir também aqui" fica
 * DESLIGADO por padrão.
 *
 * MÓDULO DE CHUNK SOB DEMANDA: quem o usa o importa (`import()`) só com a chave ligada e uma saída confirmada. Desligada, este
 * arquivo (e a voz da nuvem que ele puxa) nem é baixado.
 *
 * A REGRA DE OURO (3.4): qualquer falha volta a leitura ao APARELHO e a conversa não trava. Três lugares de falha, um só
 * destino: a saída não existe ou o `setSinkId` recusa (`aoCair`), o áudio não toca (o motor da voz recua para a voz do
 * aparelho, a reserva dele), ou o dispositivo some no meio (`sumiu`). Depois da primeira queda, as leituras seguintes vão
 * direto ao aparelho, sem tentar a saída de novo; quem chama diz isso na tela (`aoCair`).
 *
 * SÓ A VOZ DO APP VAI À CHAMADA: a voz nativa do navegador (`speechSynthesis`) não escolhe a saída. Sem voz natural, `ler`
 * devolve `sem-voz` e a conversa segue só com legenda (quem chama avisa).
 */
import { criarFilaDeFala, type FilaDeFala, type ItemDeFala } from './filaDeFala';
import { criarSaidaParaChamada, type MotivoDaQueda, type SaidaParaChamada } from './saidaParaChamada';
import { criarVozDaNuvem, type ReprodutorDaVoz, type VozDaNuvem } from './vozDaNuvem';

/** Para onde a leitura foi: a saída da chamada, o aparelho (queda) ou lugar nenhum (sem voz roteável). */
export type DestinoDaLeitura = 'chamada' | 'aparelho' | 'sem-voz';

export interface LeituraParaChamada {
  /** Lê a tradução de "Você". Nunca lança. */
  ler(item: Pick<ItemDeFala, 'id' | 'texto' | 'lang'>): DestinoDaLeitura;
  /** Corta o que está tocando na chamada e esvazia a espera. */
  parar(): void;
  /** A saída ainda é a da chamada? (`false` depois de uma queda) */
  naChamada(): boolean;
  encerrar(): Promise<void>;
}

export interface OpcoesDaLeitura {
  /** O dispositivo que a pessoa confirmou na folha. */
  deviceId: string;
  /** Há voz natural do app? Sem ela não há o que rotear. */
  vozNaturalDisponivel: boolean;
  /** Lê no aparelho (a fila local da conversa). Chamada na queda e quando "ouvir também aqui" está ligado. */
  lerNoAparelho: (item: Pick<ItemDeFala, 'id' | 'texto' | 'lang'>) => void;
  /** "Ouvir também aqui": lido a cada fala. Padrão: desligado. */
  ouvirAqui?: () => boolean;
  /** A saída caiu: a tela diz por quê e a leitura segue no aparelho. */
  aoCair?: (motivo: MotivoDaQueda) => void;
  /** Troca nos testes: o `AudioContext` de verdade não existe fora do navegador. */
  criarSaida?: (deps: { aoCair: (m: MotivoDaQueda) => void }) => SaidaParaChamada;
  /** Troca nos testes: a voz da nuvem de verdade fala com o servidor. */
  criarVoz?: (tocador: (audio: Blob) => ReprodutorDaVoz) => VozDaNuvem;
}

export function criarLeituraParaChamada(o: OpcoesDaLeitura): LeituraParaChamada {
  let caiu = false;
  const aoCair = (motivo: MotivoDaQueda) => {
    caiu = true;
    o.aoCair?.(motivo);
  };
  const saida = (o.criarSaida ?? criarSaidaParaChamada)({ aoCair });
  let escolhida: Promise<boolean> | null = null;
  const garantirSaida = (): Promise<boolean> => (escolhida ??= saida.escolher(o.deviceId));

  /** O reprodutor que a voz da nuvem usa no lugar do `HTMLAudioElement`: toca os bytes na saída da chamada. */
  const tocador = (audio: Blob): ReprodutorDaVoz => {
    let aoFim: () => void = () => undefined;
    let aoErro: () => void = () => undefined;
    let parado = false;
    return {
      async tocar() {
        // Rejeitar faz a voz da nuvem recuar para a do aparelho: é a queda "volta ao aparelho" do 3.4.
        if (caiu || !(await garantirSaida())) throw new Error('saida-da-chamada-indisponivel');
        const bytes = await audio.arrayBuffer();
        if (parado) return;
        void saida.tocarBytes(bytes).then((ok) => {
          if (!parado) (ok ? aoFim : aoErro)();
        });
      },
      parar() {
        parado = true;
        saida.parar();
      },
      aoTerminar: (cb) => {
        aoFim = cb;
      },
      aoFalhar: (cb) => {
        aoErro = cb;
      },
    };
  };

  let voz: VozDaNuvem | null = null;
  let fila: FilaDeFala | null = null;
  const filaDaChamada = (): FilaDeFala => {
    voz ??= (o.criarVoz ?? ((t) => criarVozDaNuvem({ tocador: t })))(tocador);
    return (fila ??= criarFilaDeFala({ motor: () => voz! }));
  };

  return {
    ler(item) {
      try {
        if (!o.vozNaturalDisponivel) return 'sem-voz';
        if (caiu) {
          o.lerNoAparelho(item);
          return 'aparelho';
        }
        filaDaChamada().enfileirar({ ...item, lado: 'meu' });
        if (o.ouvirAqui?.()) o.lerNoAparelho(item);
        return 'chamada';
      } catch {
        // Qualquer erro aqui é uma queda: a conversa não trava e a leitura vai ao aparelho.
        aoCair('falhou');
        try {
          o.lerNoAparelho(item);
        } catch {
          /* sem leitura no aparelho também: a legenda segue */
        }
        return 'aparelho';
      }
    },
    parar() {
      fila?.parar();
      saida.parar();
    },
    naChamada: () => !caiu,
    async encerrar() {
      fila?.destruir();
      fila = null;
      voz = null;
      await saida.encerrar();
    },
  };
}
