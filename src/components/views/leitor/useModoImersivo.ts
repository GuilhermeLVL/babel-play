import { useCallback, useEffect, useRef, useState } from 'react';

/** Quanto tempo as barras ficam à vista depois do último movimento, no modo imersivo e no modo limpo. */
const BARRAS_POR_MS = 2600;
/** No modo limpo, a que distância do alto e do pé da janela o ponteiro traz as barras (px). */
const PERTO_DO_ALTO = 84;
const PERTO_DO_PE = 110;
const LS_LIMPO = 'leitor:modo-limpo';
const lerLimpo = () => {
  try {
    return localStorage.getItem(LS_LIMPO) === '1';
  } catch {
    return false;
  }
};

/**
 * Devolve a janela, se foi o leitor que pediu a tela cheia. Se o pedido ainda não resolveu (ligar e desligar rápido), sai
 * quando ele resolver.
 */
function sairDaTelaCheia(pediu: { current: Promise<void> | null }) {
  const pedido = pediu.current;
  pediu.current = null;
  if (!pedido || typeof document === 'undefined') return;
  const sair = () => {
    if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
  };
  if (document.fullscreenElement) sair();
  else void pedido.then(sair, () => {});
}

/**
 * O MODO IMERSIVO DO LEITOR (tela cheia): as barras de cima e de baixo saem da frente e a página fica com a janela
 * inteira. Elas voltam ao mover o ponteiro, ao tocar nas bordas da página (as faixas `.leitor-borda-viva`) ou ao chegar
 * nelas pelo Tab; com o ponteiro ou o foco do teclado DENTRO de uma barra ela não some (`leitor.css`). No navegador que deixa, o
 * documento também vai para a tela cheia de verdade (a API Fullscreen; o Safari do iPhone não tem, e fica só o imersivo);
 * sair da tela cheia pelo navegador (Esc) sai do imersivo junto.
 *
 * O MODO LIMPO é o mesmo sumiço sem a tela cheia, guardado neste aparelho. Mais quieto: mexer o ponteiro sobre o texto não
 * traz nada, só chegar perto do alto ou do pé da janela.
 */
export function useModoImersivo() {
  const [ligado, setLigado] = useState(false);
  const [limpo, setLimpo] = useState(lerLimpo);
  const ativo = ligado || limpo;
  const [barrasVisiveis, setBarrasVisiveis] = useState(true);
  const relogio = useRef<number | undefined>(undefined);
  const pediuTelaCheia = useRef<Promise<void> | null>(null);

  const agendarSumico = useCallback(() => {
    window.clearTimeout(relogio.current);
    relogio.current = window.setTimeout(() => setBarrasVisiveis(false), BARRAS_POR_MS);
  }, []);

  const mostrarBarras = useCallback(() => {
    if (!ativo) return;
    setBarrasVisiveis(true);
    agendarSumico();
  }, [ativo, agendarSumico]);

  /** O ponteiro andou, na altura `y` da janela. */
  const aoMoverPonteiro = useCallback(
    (y: number) => {
      if (!limpo || y < PERTO_DO_ALTO || y > window.innerHeight - PERTO_DO_PE) mostrarBarras();
    },
    [limpo, mostrarBarras],
  );

  const alternarLimpo = useCallback(() => {
    const agora = !limpo;
    try {
      localStorage.setItem(LS_LIMPO, agora ? '1' : '0');
    } catch {
      /* sem armazenamento: vale só nesta visita */
    }
    setLimpo(agora);
    setBarrasVisiveis(true);
    return agora;
  }, [limpo]);

  const alternar = useCallback(() => {
    const agora = !ligado;
    if (agora) {
      const raiz = document.documentElement;
      if (document.fullscreenEnabled && !document.fullscreenElement && raiz.requestFullscreen) {
        const pedido = raiz.requestFullscreen();
        pediuTelaCheia.current = pedido;
        pedido.catch(() => {
          if (pediuTelaCheia.current === pedido) pediuTelaCheia.current = null;
        });
      }
    } else sairDaTelaCheia(pediuTelaCheia);
    setLigado(agora);
    setBarrasVisiveis(true);
  }, [ligado]);

  /* Ligado: as barras somem depois de um tempo parado. Desligado: ficam, e o relógio para. */
  useEffect(() => {
    if (ativo) agendarSumico();
    else {
      window.clearTimeout(relogio.current);
      setBarrasVisiveis(true);
    }
  }, [ativo, agendarSumico]);

  /* Saiu da tela cheia pelo navegador (Esc, F11): o imersivo sai junto, e as barras voltam. */
  useEffect(() => {
    const aoMudar = () => {
      if (document.fullscreenElement || !pediuTelaCheia.current) return;
      pediuTelaCheia.current = null;
      setLigado(false);
    };
    document.addEventListener('fullscreenchange', aoMudar);
    return () => document.removeEventListener('fullscreenchange', aoMudar);
  }, []);

  /* O Tab chega às barras: elas aparecem (o foco visível dentro delas as segura, `leitor.css`). */
  useEffect(() => {
    if (!ativo) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Tab') mostrarBarras();
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [ativo, mostrarBarras]);

  /* Sair do leitor com a tela cheia ligada devolve a janela. */
  useEffect(
    () => () => {
      window.clearTimeout(relogio.current);
      sairDaTelaCheia(pediuTelaCheia);
    },
    [],
  );

  return {
    ligado,
    limpo,
    ativo,
    barrasVisiveis: !ativo || barrasVisiveis,
    alternar,
    alternarLimpo,
    mostrarBarras,
    aoMoverPonteiro,
  };
}
