import { useEffect, useMemo, useState } from 'react';

import {
  agruparParaExibir,
  arrumarNotificacoes,
  type LinhaDoSino,
  notificacoes,
  ouvirNotificacoes,
} from '../../lib/notificacoes';
import { usePreferencias } from '../../lib/preferencias';

/** De quanto em quanto tempo a faxina roda com o app aberto (o dia vira, a lida envelhece). */
const FAXINA_MS = 10 * 60_000;

/**
 * A lista viva da central, já filtrada pelas preferências (o tipo de aviso desligado em Ajustes →
 * Notificações, canal "no app", some do sino e da contagem) e AGRUPADA: as recompensas do mesmo
 * dia viram uma linha só. A faxina (aviso de dia passado, lida antiga) roda ao montar, a cada
 * {@link FAXINA_MS} e quando a aba volta a ficar visível.
 */
export function useListaDeNotificacoes(): LinhaDoSino[] {
  const [lista, setLista] = useState(notificacoes);
  useEffect(() => {
    const parar = ouvirNotificacoes(setLista);
    const faxina = () => arrumarNotificacoes();
    const aoVoltar = () => document.visibilityState === 'visible' && faxina();
    faxina();
    const id = window.setInterval(faxina, FAXINA_MS);
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      parar();
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, []);
  const { avisos } = usePreferencias();
  return useMemo(
    () => agruparParaExibir(lista.filter((n) => n.tipo === 'sessao' || !n.tipo || avisos[n.tipo]?.app !== false)),
    [lista, avisos],
  );
}
