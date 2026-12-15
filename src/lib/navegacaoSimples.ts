/**
 * A CASCA NASCE NA NAVEGAÇÃO SIMPLES ENQUANTO AS FLAGS NÃO CHEGAM (quando a página veio com o esqueleto).
 *
 * Na primeira visita não há flags no cache do aparelho: `useFlag` dá `false` até o `/api/flags` responder, e o
 * app desenhava a casca antiga (sem cabeçalho no topo). Quando as flags chegavam com `navegacao_simples`
 * ligada, o cabeçalho de 56 px entrava em cima do `<main>` e empurrava a tela inteira (CLS 0,89 no `/app`,
 * auditoria de 14/12/2026). O esqueleto do `index.html` (`scripts/vite/esqueletoDoInicio.ts`) já desenha a
 * tela da navegação simples; então, se a página veio com ele e as flags ainda são desconhecidas, a casca
 * assume a navegação simples. Se o servidor disser que está desligada, a casca troca uma vez, como antes.
 *
 * A presença do esqueleto é lida UMA vez, quando este módulo é avaliado (junto do App, antes de o esqueleto
 * sair): os pedaços lazy (trilho, início) leem o mesmo valor e a casca não fica com metade de cada jeito.
 * Sem esqueleto (testes, edição estática), vale só a flag, como sempre.
 */
import { FLAG_NAVEGACAO_SIMPLES } from '../core/planos';
import { useFlag } from './flags';
import { useFlagsConhecidas } from './planoAVenda';

const VEIO_COM_ESQUELETO = typeof document !== 'undefined' && !!document.getElementById('esqueleto');

export function useNavegacaoSimples(): boolean {
  const ligada = useFlag(FLAG_NAVEGACAO_SIMPLES);
  const conhecidas = useFlagsConhecidas();
  return conhecidas || !VEIO_COM_ESQUELETO ? ligada : true;
}
