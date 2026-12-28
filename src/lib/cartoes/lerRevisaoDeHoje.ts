/** A conta de `useRevisaoDeHoje`, num pedaço à parte: o Início e o menu não a carregam na entrada (`frontend.telas` do slo.json). */
import type { ContagensDeConteudo } from '../../core/learning/contagensDeConteudo';
import { lerResumoDosCartoes } from '../../data/rotas/cartoes';
import { lerContagensDeConteudo } from '../../data/rotas/conteudo';
import { hojeDaFonte } from '../conteudo/cartoes';
import type { Conteudo } from '../conteudo/estado';
import { restamDeHoje, sincronizarOpcoes } from '../revisao/opcoesNaConta';
import { lerOpcoesDaRevisao } from '../revisao/preferencias';
import { type Hoje, hojeDosCartoes } from './estadoDeHoje';

export async function lerRevisaoDeHoje(conteudo: Conteudo, idioma: string, v2: boolean): Promise<Hoje | null> {
  const [resumo, naConta, contagens] = await Promise.all([
    lerResumoDosCartoes(undefined, v2),
    sincronizarOpcoes().catch(() => null),
    lerContagensDeConteudo(idioma).catch((): ContagensDeConteudo | null => null),
  ]);
  if (!resumo) return null;
  const opcoes = naConta?.opcoes ?? lerOpcoesDaRevisao();
  const { fila } = hojeDaFonte(resumo, conteudo, contagens);
  return hojeDosCartoes(resumo, opcoes, fila, restamDeHoje(naConta?.hoje ?? null, opcoes));
}
