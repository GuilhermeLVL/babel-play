/**
 * O ÍNDICE DA BUSCA DOS AJUSTES (etapa 2 do plano de 28/12/2026): o nome de cada ajuste, como aparece na tela, a aba dele e as
 * palavras que a pessoa usaria para procurá-lo. `rotulo` é a mesma frase da linha (`tests/busca-nos-ajustes.test.ts` confere que
 * ela existe na aba): é por ele que a tela rola até o ajuste.
 */
import type { AbaDosAjustes } from '../../../lib/rotas';

export interface AjusteAchavel {
  rotulo: string;
  aba: AbaDosAjustes;
  /** Outros jeitos de dizer. */
  tambem?: string;
}

export const INDICE_DOS_AJUSTES: readonly AjusteAchavel[] = [
  { rotulo: 'Meta diária', aba: 'voce', tambem: 'minutos por dia objetivo' },
  { rotulo: 'Seu nível em cada idioma', aba: 'voce', tambem: 'A1 A2 B1 B2 C1 iniciante' },
  { rotulo: 'Do que você gosta', aba: 'voce', tambem: 'assuntos interesses temas' },
  { rotulo: 'Idioma que estou aprendendo', aba: 'idiomas', tambem: 'língua estudar inglês espanhol' },
  { rotulo: 'Meu idioma', aba: 'idiomas', tambem: 'língua tradução português' },
  { rotulo: 'Idioma da interface', aba: 'idiomas', tambem: 'língua do app textos' },
  { rotulo: 'Voz', aba: 'idiomas', tambem: 'narração narrador leitura ouvir sotaque velocidade' },
  { rotulo: 'Tradução Nuance', aba: 'idiomas', tambem: 'formal informal glossário registro' },
  { rotulo: 'Tema', aba: 'aparencia', tambem: 'claro escuro noturno cor' },
  { rotulo: 'Tamanho do texto', aba: 'aparencia', tambem: 'letra fonte zoom maior' },
  { rotulo: 'Reduzir movimento', aba: 'aparencia', tambem: 'animação partículas enjoo' },
  { rotulo: 'Sons', aba: 'aparencia', tambem: 'barulho efeitos volume' },
  { rotulo: 'Modo desempenho', aba: 'aparencia', tambem: 'lento travando leve bateria rápido' },
  { rotulo: 'Lembrar de estudar', aba: 'notificacoes', tambem: 'lembrete aviso notificação horário' },
  { rotulo: 'Não avisar à noite', aba: 'notificacoes', tambem: 'silencioso não perturbe' },
  { rotulo: 'Receber o resumo', aba: 'notificacoes', tambem: 'e-mail semanal relatório' },
  { rotulo: 'Onde as contas rodam', aba: 'contas', tambem: 'inteligência artificial IA nuvem processamento' },
  { rotulo: 'Chave de API', aba: 'contas', tambem: 'openai groq openrouter token' },
  { rotulo: 'Modelos no aparelho', aba: 'contas', tambem: 'baixar apagar espaço offline sem internet' },
  { rotulo: 'O que você autoriza', aba: 'privacidade', tambem: 'consentimento métricas LGPD permissões' },
  { rotulo: 'Ocultar palavras sensíveis na legenda', aba: 'privacidade', tambem: 'palavrão censura' },
  { rotulo: 'Baixar os seus dados', aba: 'privacidade', tambem: 'exportar cópia backup LGPD' },
  { rotulo: 'E-mail', aba: 'conta', tambem: 'trocar endereço login' },
  { rotulo: 'Senha', aba: 'conta', tambem: 'trocar login acesso' },
  { rotulo: 'Verificação em duas etapas', aba: 'conta', tambem: '2FA autenticador segurança código' },
  { rotulo: 'Aparelhos conectados', aba: 'conta', tambem: 'sessões dispositivos sair' },
  { rotulo: 'Rever a apresentação', aba: 'conta', tambem: 'tutorial boas-vindas começar' },
  { rotulo: 'Sair da conta', aba: 'conta', tambem: 'logout desconectar' },
  { rotulo: 'Excluir a conta', aba: 'conta', tambem: 'apagar deletar cancelar' },
];

const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();

/** Os ajustes que casam com tudo o que foi digitado: quem casa pelo nome vem antes de quem casa pelo sinônimo. */
export function procurarAjuste(
  texto: string,
  rotuloDe: (chave: string) => string = (c) => c,
  abas?: ReadonlySet<string>,
): AjusteAchavel[] {
  const termos = semAcento(texto).split(/\s+/).filter(Boolean);
  if (!termos.length) return [];
  return INDICE_DOS_AJUSTES.filter((a) => !abas || abas.has(a.aba))
    .map((a) => {
      const nome = semAcento(rotuloDe(a.rotulo));
      const tudo = `${nome} ${semAcento(a.tambem ?? '')}`;
      if (!termos.every((x) => tudo.includes(x))) return null;
      return { a, peso: nome.startsWith(termos[0]) ? 0 : termos.every((x) => nome.includes(x)) ? 1 : 2 };
    })
    .filter((x) => x !== null)
    .sort((x, y) => x.peso - y.peso)
    .map((x) => x.a)
    .slice(0, 7);
}
