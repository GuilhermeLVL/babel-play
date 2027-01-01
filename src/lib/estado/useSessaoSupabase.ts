import { useEffect, useState } from 'react';

import { precisaDoSegundoFator } from '../auth';
import { clearAuthCallbackUrl, isOnAuthCallback } from '../authCallback';
import { ehSessaoAnonima } from '../convidado';
import { limparEntitlements } from '../entitlements';
import { armarIdentidade, definirDonoDaConta, definirIdentidade } from '../identidade';
import { EVENTO_SUPABASE_PEDIDO, haSessaoOuVoltaDoLogin } from '../sessaoNoBoot';
import { authRequired, carregarSupabase } from '../supabase';

export interface EstadoDaSessaoSupabase {
  session: { user?: unknown } | null | undefined;
  recovery: boolean;
  setRecovery: (v: boolean) => void;
  processingCallback: boolean;
  /** Conta com 2FA e sessão ainda `aal1`: o App mostra o desafio do código antes de entrar. */
  segundoFatorPendente: boolean;
  /** Conta que acabou de entrar e ainda não se sabe se falta o código: o App espera, em vez de abrir e fechar. */
  conferindoSegundoFator: boolean;
  /** Reconfere o nível da sessão (depois de o código ser aceito). */
  reconferirSegundoFator: () => void;
}

/**
 * Sessão do Supabase e identidade — o mesmo bloco que morava no topo do `App`, palavra por
 * palavra. Mantido como hook único para que a ordem dos efeitos continue a mesma.
 */
/**
 * A SESSÃO ANÔNIMA NÃO É CONTA (Fase 7 — modo convidado). O convidado com nuvem tem uma sessão do
 * Supabase (`signInAnonymously`, `user.is_anonymous`), mas para o app ele continua SEM conta: os
 * dados ficam no aparelho e a identidade é `anonimo`. Quando ele converte (`updateUser`/
 * `linkIdentity`, mesmo id), o `USER_UPDATED` traz o usuário não-anônimo e aí sim vira `conta` — e o
 * `ModalDeMigracao` sobe o que estava no aparelho, como em qualquer login.
 */
function idDaConta(s: { user?: unknown } | null): string | null {
  const id = (s?.user as { id?: unknown } | undefined)?.id;
  return typeof id === 'string' && id ? id : null;
}

const PRAZO_DO_SEGUNDO_FATOR_MS = 4_000;

function sessaoDeConta<S extends { user?: unknown }>(s: S | null | undefined): S | null {
  return s && !ehSessaoAnonima(s) ? s : null;
}

export function useSessaoSupabase(): EstadoDaSessaoSupabase {
  /* ARMA A ESPERA NA RENDERIZAÇÃO, não só no efeito abaixo: os efeitos dos filhos rodam ANTES do efeito do
     pai, então um filho que lê as configurações ao montar chamava `apiFetch` com a identidade ainda
     `carregando` e NÃO armada — `aguardarIdentidade` devolvia na hora e o `GET /api/settings` saía sem token
     (401). Cada visita anônima gastava um ponto do limitador de falhas de autenticação do IP (30 por 15 min),
     e uma escola/NAT inteira ficava com 429. Idempotente. */
  /* Lido uma vez por montagem: com sessão guardada (ou na volta do login), o SDK desce no boot. */
  const [comSessaoNoBoot] = useState(() => authRequired && haSessaoOuVoltaDoLogin());
  if (comSessaoNoBoot) armarIdentidade();
  /* O VISITANTE SEM SESSÃO GUARDADA (carga-rapida-no-celular, 2.1) não espera o SDK: a sessão é `null` e a
     identidade é `anonimo` desde o primeiro desenho, e o Início pinta sem o `vendor-supabase`. Se ele entrar
     depois, a porta de login carrega o SDK e o efeito abaixo se inscreve no `onAuthStateChange`. */
  const [session, setSession] = useState<{ user?: unknown } | null | undefined>(() => {
    if (!authRequired) return null;
    return haSessaoOuVoltaDoLogin() ? undefined : null;
  });
  // Marco 1: fluxo de recuperação. O link do e-mail dispara PASSWORD_RECOVERY (com sessão temporária);
  // enquanto ativo, a tela de redefinir senha tem precedência sobre a porta de login e o app.
  const [recovery, setRecovery] = useState(false);
  // OAuth/recuperação voltam em /auth/callback: mostra um spinner até a sessão resolver e limpa a URL.
  const [processingCallback, setProcessingCallback] = useState(authRequired && isOnAuthCallback());
  // Fase 6 — 2FA de verdade: senha/Google dão sessão aal1; com fator ativo, falta o código.
  /* A resposta é DE UMA CONTA (`id`): trocar de conta pergunta de novo, e a renovação do token da mesma conta não
     desmonta o app. Sem resposta ainda, `conferindoSegundoFator`: antes o app abria inteiro e só depois pedia o código. */
  const [nivel, setNivel] = useState<{ id: string | null; pendente: boolean } | null>(null);
  const idAtual = idDaConta(session ?? null);
  const [conferencia, setConferencia] = useState(0);
  useEffect(() => {
    if (!authRequired || !session) {
      setNivel(null);
      return;
    }
    let vivo = true;
    const responder = (pendente: boolean) => {
      if (vivo) setNivel({ id: idAtual, pendente });
    };
    /* A pergunta é local (lê o token); o prazo é só para ela nunca segurar o app. O servidor é a barreira. */
    const prazo = setTimeout(() => responder(false), PRAZO_DO_SEGUNDO_FATOR_MS);
    void precisaDoSegundoFator().then((p) => {
      clearTimeout(prazo);
      responder(p);
    });
    return () => {
      vivo = false;
      clearTimeout(prazo);
    };
  }, [session, idAtual, conferencia]);
  /**
   * O pacote do Supabase agora chega por `import()` (ver lib/supabase — ele era 96% código não
   * executado no arranque de quem não usa login). Isso custa um `await` aqui, porque
   * `onAuthStateChange` não pode mais ser chamado na hora.
   *
   * A TELA NÃO MUDA: enquanto `session` é `undefined` o App já pintava "Carregando…" — a espera
   * pelo `getSession()`, que é uma ida ao servidor. Agora essa mesma espera cobre também o
   * download do pacote, que acontece antes e é a parte curta. Nada de piscada de login: o gate
   * `session === undefined` é testado ANTES do `!session` que monta a porta de login.
   *
   * `vivo` cobre a desmontagem no meio da carga, e a inscrição é desfeita mesmo que ela chegue
   * depois — senão um StrictMode em desenvolvimento deixaria um listener órfão por montagem.
   */
  useEffect(() => {
    if (!authRequired) return;
    if (comSessaoNoBoot) armarIdentidade();
    let vivo = true;
    let inscricao: { unsubscribe: () => void } | null = null;
    // Sem resposta do Supabase a identidade é `anonimo`, não `carregando`: ficar carregando para
    // sempre deixaria todo `apiFetch` pendurado.
    const semSessao = () => {
      if (vivo) {
        setSession(null);
        definirIdentidade('anonimo');
      }
    };
    void (async () => {
      try {
        /* Com sessão guardada, o SDK desce já; sem ela, espera alguém pedi-lo (a porta de login). */
        if (!comSessaoNoBoot)
          await new Promise<void>((ok) => window.addEventListener(EVENTO_SUPABASE_PEDIDO, () => ok(), { once: true }));
        if (!vivo) return;
        const sb = await carregarSupabase();
        if (!sb || !vivo) {
          if (!sb) semSessao();
          return;
        }
        sb.auth
          .getSession()
          .then(({ data }) => {
            if (!vivo) return;
            const conta = sessaoDeConta(data.session);
            setSession(conta);
            definirDonoDaConta(idDaConta(conta));
            definirIdentidade(conta ? 'conta' : 'anonimo');
            clearAuthCallbackUrl();
            setProcessingCallback(false);
          })
          .catch(semSessao);
        const { data: sub } = sb.auth.onAuthStateChange((event, s) => {
          if (event === 'PASSWORD_RECOVERY') setRecovery(true);
          const conta = sessaoDeConta(s);
          setSession(conta);
          definirDonoDaConta(idDaConta(conta));
          if (conta) definirIdentidade('conta');
          else if (event === 'SIGNED_OUT' || ehSessaoAnonima(s)) {
            definirIdentidade('anonimo');
            limparEntitlements();
          }
        });
        if (!vivo) {
          sub.subscription.unsubscribe();
          return;
        }
        inscricao = sub.subscription;
      } catch {
        semSessao();
      }
    })();
    return () => {
      vivo = false;
      inscricao?.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uma vez por montagem, como antes
  }, []);

  return {
    session,
    recovery,
    setRecovery,
    processingCallback,
    segundoFatorPendente: nivel?.id === idAtual && nivel.pendente,
    conferindoSegundoFator: authRequired && !!session && nivel?.id !== idAtual,
    reconferirSegundoFator: () => setConferencia((n) => n + 1),
  };
}
