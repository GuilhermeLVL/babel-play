/**
 * DETECÇÃO DO MICROFONE VIRTUAL por nome (`interprete-conversa-virtual`, tarefa 3.2). Puro: recebe a lista de saídas
 * que o navegador enumerou e diz quais parecem cabos virtuais (VB-Cable, VoiceMeeter, BlackHole). O navegador não dá
 * o tipo do dispositivo, só o rótulo; sem permissão de microfone os rótulos vêm vazios e nada é detectado.
 */
export interface SaidaDeAudio {
  deviceId: string;
  label: string;
}

/** "CABLE Input" é o lado de SAÍDA do VB-Cable (o app toca nele; a chamada escuta "CABLE Output"). */
const VIRTUAL_RE = /cable input|vb-?audio|vb-?cable|voicemeeter|blackhole/i;
/** O melhor palpite: o cabo simples, que não tem mixagem própria para configurar. */
const PREFERIDO_RE = /cable input|blackhole/i;

export interface SaidasVirtuais {
  /** Todas as saídas com cara de cabo virtual. */
  virtuais: SaidaDeAudio[];
  /** A sugerida (a primeira do cabo simples; senão a primeira virtual). `null` sem nenhuma. */
  sugerida: SaidaDeAudio | null;
  /** Os rótulos vieram vazios: a detecção por nome não vale (falta a permissão do microfone). */
  semRotulos: boolean;
}

export function detectarSaidasVirtuais(saidas: SaidaDeAudio[]): SaidasVirtuais {
  const validas = saidas.filter((s) => s.deviceId && s.deviceId !== 'default' && s.deviceId !== 'communications');
  const semRotulos = validas.length > 0 && validas.every((s) => !s.label);
  const virtuais = validas.filter((s) => VIRTUAL_RE.test(s.label));
  const sugerida = virtuais.find((s) => PREFERIDO_RE.test(s.label)) ?? virtuais[0] ?? null;
  return { virtuais, sugerida, semRotulos };
}
