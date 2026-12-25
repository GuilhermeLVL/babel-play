/**
 * O PERFIL DE LEITURA DA PESSOA (ACE04): um só, para todo livro, guardado no aparelho. O que vale é o de
 * `normalizarPerfil` (o disco pode ter qualquer coisa); sem armazenamento, vale o padrão nesta abertura.
 */
import { useCallback, useState } from 'react';

import {
  normalizarPerfil,
  PERFIL_PADRAO,
  type PerfilDeLeitura,
  type TemaDeLeitura,
} from '../../../core/leitura/perfilDeLeitura';

export const CHAVE_DO_PERFIL = 'leitor:perfil';

/** O tema de quem nunca escolheu: no desenho do Sinal (flag `visual_sinal`) a página nasce nas cores do app. */
export function temaPadraoDaPagina(): TemaDeLeitura {
  const raiz = document.documentElement;
  if (raiz.dataset.visual !== 'sinal') return PERFIL_PADRAO.tema;
  return raiz.classList.contains('dark') ? 'sinal' : 'sinal-claro';
}

export function lerPerfilGuardado(): PerfilDeLeitura {
  try {
    return normalizarPerfil(JSON.parse(localStorage.getItem(CHAVE_DO_PERFIL) ?? 'null'), temaPadraoDaPagina());
  } catch {
    return normalizarPerfil(null, temaPadraoDaPagina());
  }
}

export function usePerfilDeLeitura(): [PerfilDeLeitura, (mudanca: Partial<PerfilDeLeitura>) => void, () => void] {
  const [perfil, setPerfil] = useState<PerfilDeLeitura>(lerPerfilGuardado);
  const gravar = (p: PerfilDeLeitura) => {
    try {
      localStorage.setItem(CHAVE_DO_PERFIL, JSON.stringify(p));
    } catch {
      /* sem armazenamento: o perfil vale só nesta abertura */
    }
  };
  const mudar = useCallback((m: Partial<PerfilDeLeitura>) => {
    setPerfil((atual) => {
      const novo = normalizarPerfil({ ...atual, ...m });
      gravar(novo);
      return novo;
    });
  }, []);
  const restaurar = useCallback(() => {
    const p = normalizarPerfil(null, temaPadraoDaPagina());
    gravar(p);
    setPerfil(p);
  }, []);
  return [perfil, mudar, restaurar];
}
