/**
 * OS MODELOS PEQUENOS NO APARELHO, medidos onde vão rodar: no navegador, com WebGPU. Só para a bancada (nada disto entra no app).
 *
 * No console do app local (`npm run dev:local`), com a pessoa sabendo do download:
 *   const m = await import('/scripts/eval-ia/noNavegador.ts'); await m.rodar('qwen-0.8b')
 * Devolve uma linha por caso; juntas num `.jsonl`, entram em `assistente.mjs --locais` com o mesmo juiz da nuvem.
 */
import {
  lerJeitos,
  PARAMETROS_DO_ASSISTENTE,
  systemDoAssistente,
  userDoAssistente,
} from '../../src/lib/estudo/promptDoAssistente';

/** Licença aberta (Apache 2.0) e tamanho que um computador comum aguenta. `gb` = o download só da parte de texto. */
export const PEQUENOS = {
  'qwen-0.8b': { repo: 'onnx-community/Qwen3.5-0.8B-Text-ONNX', dtype: 'q4f16', gb: 0.5 },
  'qwen-2b': { repo: 'onnx-community/Qwen3.5-2B-ONNX-OPT', dtype: 'q4f16', gb: 1.4 },
  'gemma-e2b': { repo: 'onnx-community/gemma-4-E2B-it-qat-mobile-ONNX', dtype: 'q2f16', gb: 2.3 },
} as const;

export async function rodar(nome: keyof typeof PEQUENOS, limite = 99) {
  const { repo, dtype } = PEQUENOS[nome];
  const { AutoTokenizer, AutoModelForCausalLM } = await import('@huggingface/transformers');
  const antes = performance.now();
  const tk = await AutoTokenizer.from_pretrained(repo);
  const modelo = await AutoModelForCausalLM.from_pretrained(repo, { dtype, device: 'webgpu' });
  const abriuMs = Math.round(performance.now() - antes);
  const casos = (await (await fetch('/tests/eval/fixtures/gold-assistente-como-digo-v1.jsonl')).text())
    .split('\n')
    .filter(Boolean)
    .slice(0, limite)
    .map((l) => JSON.parse(l));
  const linhas = [];
  for (const c of casos) {
    const mensagens = [
      { role: 'system', content: systemDoAssistente('comoDigo', c.lang, c.langDaPessoa) },
      {
        role: 'user',
        content: userDoAssistente({
          recurso: 'comoDigo',
          minhaFala: c.minhaFala,
          ...(c.perfil !== 'menor' && c.contexto.length ? { contexto: c.contexto } : {}),
        }),
      },
    ];
    const entrada = tk.apply_chat_template(mensagens, {
      add_generation_prompt: true,
      return_dict: true,
      enable_thinking: false,
    } as never) as { input_ids: { dims: number[] } };
    const t = performance.now();
    const saida = (await modelo.generate({
      ...entrada,
      max_new_tokens: PARAMETROS_DO_ASSISTENTE.comoDigo.maxTokens,
      do_sample: false,
    } as never)) as unknown as { slice: (a: null, b: [number, null]) => never; dims: number[] };
    const texto = tk.batch_decode(saida.slice(null, [entrada.input_ids.dims[1], null]), {
      skip_special_tokens: true,
    })[0];
    linhas.push({
      modelo: nome,
      recurso: 'comoDigo',
      caso: c.id,
      texto,
      ms: Math.round(performance.now() - t),
      tokens: saida.dims[1] - entrada.input_ids.dims[1],
      valido: !!lerJeitos(texto),
    });
  }
  await modelo.dispose();
  return { nome, abriuMs, linhas };
}
