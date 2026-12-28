import { useEffect } from 'react';

import { adiantarDados } from '../data/funil';
import { tirarEsqueletoDepoisDaPintura } from '../lib/esqueleto';

/** Quanto se espera pelos dados da tela antes de soltar o resto assim mesmo (ms). */
const TETO_DOS_DADOS_MS = 8000;

/** O que a tela mostra já chegou: as leituras dela (as mesmas, sem pedir de novo) e, em Livros, o catálogo. */
async function dadosDaTela(tela: string): Promise<void> {
  if (tela === 'livros') await (await import('../lib/livros/catalogo')).carregarCatalogo();
  else await adiantarDados(tela);
}

/**
 * AVISA QUE A TELA ABERTA APARECEU, com os dados dela. Fica dentro do mesmo `<Suspense>` da tela: o efeito só roda quando o
 * pedaço dela chegou e montou. É o que solta o que espera a primeira tela (palco de partículas, guia, pré-carga das outras): no
 * celular simples, tudo isso descia junto com o baralho e segurava a grade do Jogar. O Início avisa por conta própria.
 */
export default function TelaMontada({ tela }: { tela: string }) {
  useEffect(() => {
    let feito = false;
    const avisar = () => {
      if (feito) return;
      feito = true;
      tirarEsqueletoDepoisDaPintura();
    };
    const relogio = window.setTimeout(avisar, TETO_DOS_DADOS_MS);
    void dadosDaTela(tela).then(avisar, avisar);
    return () => window.clearTimeout(relogio);
  }, [tela]);
  return null;
}
