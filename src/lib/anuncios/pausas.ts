/**
 * AS PAUSAS NATURAIS E A TELA OCUPADA DOS ANÚNCIOS (decisões assumidas de 29/11/2026): o que o app marca para a política
 * (`core/anuncios/politicaDeAnuncio`) saber que a pessoa está no meio de algo, e o que ele lembra para saber que ela VOLTOU
 * ao Início. Nada aqui fala com a rede nem grava em disco: é memória da página.
 */
import { useEffect, useLayoutEffect } from 'react';

const MARCA_DA_REVISAO = 'data-revisao-ativa';

/**
 * Enquanto `ativa`, o body leva `data-revisao-ativa`: é a "revisão em curso" que a política lê (nenhum anúncio, nem premiado).
 * Ao sair (o fim da sessão), tira a marca e avisa por `babel:rodada-fechou`, o mesmo evento do fim de rodada: os espaços do
 * fim da revisão nascem com a marca ainda posta e precisam perguntar de novo.
 */
export function useRevisaoEmCurso(ativa = true): void {
  useLayoutEffect(() => {
    if (!ativa || typeof document === 'undefined') return;
    document.body.setAttribute(MARCA_DA_REVISAO, '1');
    return () => {
      document.body.removeAttribute(MARCA_DA_REVISAO);
      window.dispatchEvent(new Event('babel:rodada-fechou'));
    };
  }, [ativa]);
}

let saiuDoInicio = false;

/**
 * O Início foi VISITADO DE NOVO? A primeira abertura da página não é "volta": só conta depois de a pessoa ter saído dele
 * dentro desta sessão do navegador. Devolve `true` se já tinha saído; registra a saída ao desmontar.
 */
export function useVoltouAoInicio(): boolean {
  const voltou = saiuDoInicio;
  useEffect(
    () => () => {
      saiuDoInicio = true;
    },
    [],
  );
  return voltou;
}

/** SÓ PARA TESTES. */
export function _reiniciarPausas(): void {
  saiuDoInicio = false;
}
