/**
 * EQUIPAR EM UM LUGAR SÓ: a tela Estilo pergunta e veste por aqui, e cada peça cai no módulo que manda nela.
 * Tema, letra e posição do menu têm dono próprio no App (`useAparencia`) e não passam por este arquivo.
 */
import { efeitosGuardados, equiparEfeito } from '../comemoracao/efeitos';
import { equiparEstiloDeLegenda, lerEstiloDeLegenda } from '../estilosDeLegenda';
import type { ItemDaLoja } from '../loja';
import { type ParticulasType, readParticulas, setParticulas } from '../particulas';
import { RASTROS, readRastro, setRastro } from '../rastroDoMouse';

/** Veste a peça. `false` = o tipo não se veste por aqui. */
export function equiparItem(item: ItemDaLoja): boolean {
  switch (item.tipo) {
    case 'particulas':
      setParticulas(item.alvo as ParticulasType);
      return true;
    case 'rastro':
      setRastro(RASTROS.find((r) => r.id === item.alvo)?.id ?? 'off');
      return true;
    case 'efeito-acerto':
    case 'efeito-combo':
      equiparEfeito(item.tipo, item.alvo);
      return true;
    case 'legenda':
      equiparEstiloDeLegenda(item.alvo);
      return true;
    default:
      return false;
  }
}

/** A peça está em uso agora? */
export function estaEquipado(item: ItemDaLoja): boolean {
  switch (item.tipo) {
    case 'particulas':
      return readParticulas() === item.alvo;
    case 'rastro':
      return readRastro() === item.alvo;
    case 'legenda':
      return lerEstiloDeLegenda() === item.alvo;
    case 'efeito-acerto':
      return efeitosGuardados().acerto === item.alvo;
    case 'efeito-combo':
      return efeitosGuardados().combo === item.alvo;
    default:
      return false;
  }
}
