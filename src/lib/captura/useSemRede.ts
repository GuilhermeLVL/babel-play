import { useEffect, useState } from 'react';

import { semRedeAgora, useTesteSemInternet } from './testeSemInternet';

/**
 * SEM INTERNET? O que o navegador diz (`navigator.onLine`), acompanhando os eventos `online` e
 * `offline`, ou o "Testar sem internet" ligado pela pessoa (`testeSemInternet.ts`). É a mesma leitura que o
 * previsto do selo da fala usa (`pipelineDeFala.ts`, `semRede`): a captura a observa para refazer o previsto
 * quando a conexão cai ou volta.
 */
export function useSemRede(): boolean {
  const [semRede, setSemRede] = useState(semRedeAgora);
  const [teste] = useTesteSemInternet();
  useEffect(() => {
    const atualizar = () => setSemRede(semRedeAgora());
    atualizar();
    window.addEventListener('online', atualizar);
    window.addEventListener('offline', atualizar);
    return () => {
      window.removeEventListener('online', atualizar);
      window.removeEventListener('offline', atualizar);
    };
  }, [teste]);
  return semRede;
}
