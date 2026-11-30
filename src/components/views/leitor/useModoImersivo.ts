import { useCallback, useEffect, useRef, useState } from 'react';

/** Quanto tempo as barras ficam à vista depois do último movimento, no modo imersivo. */
const BARRAS_POR_MS = 2600;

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
 */
export function useModoImersivo() {
  const [ligado, setLigado] = useState(false);
  const [barrasVisiveis, setBarrasVisiveis] = useState(true);
  const relogio = useRef<number | undefined>(undefined);
  const pediuTelaCheia = useRef<Promise<void> | null>(null);

  const agendarSumico = useCallback(() => {
    window.clearTimeout(relogio.current);
    relogio.current = window.setTimeout(() => setBarrasVisiveis(false), BARRAS_POR_MS);
  }, []);

  const mostrarBarras = useCallback(() => {
    if (!ligado) return;
    setBarrasVisiveis(true);
    agendarSumico();
  }, [ligado, agendarSumico]);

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
    if (ligado) agendarSumico();
    else {
      window.clearTimeout(relogio.current);
      setBarrasVisiveis(true);
    }
  }, [ligado, agendarSumico]);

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
    if (!ligado) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Tab') mostrarBarras();
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [ligado, mostrarBarras]);

  /* Sair do leitor com a tela cheia ligada devolve a janela. */
  useEffect(
    () => () => {
      window.clearTimeout(relogio.current);
      sairDaTelaCheia(pediuTelaCheia);
    },
    [],
  );

  return { ligado, barrasVisiveis: !ligado || barrasVisiveis, alternar, mostrarBarras };
}
