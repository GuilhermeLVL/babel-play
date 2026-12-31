/**
 * Sobe o app em modo dev COM O LOGIN DESLIGADO, para inspeção local.
 *
 *     node scripts/subir-dev.mjs          (ou `npm run dev:local`)
 *
 * POR QUE ESTE ARQUIVO EXISTE. O `.env` real tem `VITE_AUTH_REQUIRED=1` e não existe conta
 * cadastrada — a tabela `users` tem só `local-owner`, com email NULL. Rodar `npm run dev` puro
 * abre na tela de login e para ali, sem caminho para frente. Passar as variáveis como env de
 * PROCESSO funciona sem tocar no `.env` versionado: o `dotenv.config()` (server.ts) só preenche
 * chave AUSENTE, e o `loadEnv` do Vite copia `process.env` por cima do `.env` para o prefixo
 * `VITE_`.
 *
 * RODA EM PRIMEIRO PLANO, de propósito. Uma versão anterior usava `detached: true` + `unref()`
 * para sobreviver a quem a iniciou. Não sobrevivia: ambientes que executam comandos em sandbox
 * encerram a árvore de processos inteira quando a chamada termina, e o servidor morria em
 * silêncio — o log terminava sem uma linha de erro, o que torna a falha especialmente confusa.
 *
 * Em primeiro plano o processo pertence ao SEU terminal: fica de pé enquanto o terminal estiver
 * aberto, os logs aparecem na hora, e Ctrl+C encerra. Para deixar rodando enquanto trabalha,
 * use uma aba de terminal dedicada.
 */
import { spawn } from 'node:child_process'

const PORTA = process.env.PORT || '3100'

console.log(`\n  Frasy — modo local, sem login`)
console.log(`  http://localhost:${PORTA}`)
console.log(`  Ctrl+C para encerrar. Mantenha este terminal aberto.\n`)

const filho = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'server.ts'], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    // Sem isto a app renderiza <Login/> e mais nada (App.tsx), e não há conta para entrar.
    /* A PORTA PRECISA IR JUNTO. A mensagem acima anuncia a PORTA, mas ela não era repassada ao
       filho: o servidor caía no padrão 3000 e quem seguisse o texto abriria uma porta vazia. E o
       cache dos modelos no navegador é POR PORTA — trocar de porta faz baixar o Whisper de novo. */
    PORT: PORTA,
    // Cada cópia do projeto com o seu cache do Vite: o padrão é uma pasta temporária só, e duas cópias abertas ao
    // mesmo tempo invalidavam uma à outra (504 `Outdated Optimize Dep`, tela branca).
    VITE_CACHE_DIR: process.env.VITE_CACHE_DIR || `${process.cwd()}/node_modules/.vite-dev-local`,
    VITE_AUTH_REQUIRED: '0',
    VITE_SUPABASE_URL: '',
    VITE_SUPABASE_ANON_KEY: '',
    AUTH_REQUIRED: '0',
    NODE_ENV: 'development',
    // Banco embutido (PGlite) em ./data/pg, sem Postgres instalado. Quem já exportou outra URL a mantém.
    DATABASE_URL: process.env.DATABASE_URL || 'pglite:./data/pg',
    // As IAs do leitor (explicar e parceiro) nascem desligadas no banco; aqui o dono as vê ligadas. Só vale sem
    // login e fora de produção (`flagsLigadasNoDev` em server/lib/flags.ts). `FLAGS_LIGADAS_NO_DEV=` (vazio) desliga.
    // Outra lista substitui esta: `FLAGS_LIGADAS_NO_DEV=navegacao_simples npm run dev:local` abre o app com a navegação
    // "O Início é o menu" (openspec navegacao-mais-simples).
    FLAGS_LIGADAS_NO_DEV:
      process.env.FLAGS_LIGADAS_NO_DEV ??
      'ia_de_estudo,parceiro_de_leitura,livro_em_historia,visual_sinal,cena_viva,voz_no_aparelho,assistente_ao_vivo,tradutor_multilingue,legenda_antecipada',
    // Os pesos da voz de alta qualidade (Supertonic 3), os mesmos de produção: baixados só quando a pessoa pede.
    VITE_VOZ_MODELO_URL: process.env.VITE_VOZ_MODELO_URL || `http://localhost:${PORTA}/modelos-em-dev/supertonic-3`,
  },
  // `inherit`: os logs do servidor saem no seu terminal, sem arquivo intermediário.
  stdio: 'inherit',
})

filho.on('exit', (codigo) => process.exit(codigo ?? 0))
process.on('SIGINT', () => {
  filho.kill('SIGINT')
})
