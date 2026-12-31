/**
 * O versorMT na transformers.js que o app já usa. A 4.4 traz a classe pronta, mas troca o motor ONNX da transcrição junto; o modelo é um
 * codificador-decodificador da mesma forma do Marian, com UMA entrada a mais no codificador: `languages`, os índices do idioma de origem e do alvo.
 * Ao subir a biblioteca, isto vira `pipeline('translation', …)`.
 */
import { AutoTokenizer, MarianMTModel, Tensor } from '@huggingface/transformers';

import { MODELO_MULTILINGUE } from '../../core/traducao/multilingue';

/** A ordem do `config.json` do modelo: a posição é o que ele recebe. */
const IDIOMAS = ['de', 'el', 'en', 'es', 'fr', 'it', 'nl', 'pl', 'pt', 'ro'];
/** Do `config.json` do modelo (revisão fixada), com o `model_type` que a biblioteca atual conhece. */
const CONFIG = {
  model_type: 'marian',
  architectures: ['MarianMTModel'],
  is_encoder_decoder: true,
  vocab_size: 100000,
  d_model: 512,
  encoder_layers: 5,
  decoder_layers: 3,
  encoder_attention_heads: 8,
  decoder_attention_heads: 8,
  decoder_start_token_id: 1,
  bos_token_id: 1,
  eos_token_id: 2,
  pad_token_id: 0,
};

export interface TradutorMultilingue {
  tokenizer: any;
  model: any;
  dispose: () => Promise<unknown>;
}

const indice = (lang: string): bigint => BigInt(IDIOMAS.indexOf(lang.toLowerCase().split('-')[0]));

export async function abrirVersorMT(opcoes: {
  dtype: string;
  progress_callback: unknown;
  graphOptimizationLevel: string;
}): Promise<TradutorMultilingue> {
  const { graphOptimizationLevel, ...resto } = opcoes;
  const [tokenizer, model] = await Promise.all([
    AutoTokenizer.from_pretrained(MODELO_MULTILINGUE),
    MarianMTModel.from_pretrained(MODELO_MULTILINGUE, {
      ...resto,
      config: CONFIG,
      device: 'wasm',
      session_options: { graphOptimizationLevel },
    } as any) as Promise<any>,
  ]);
  model.forward_params = [...model.forward_params, 'languages'];
  return { tokenizer, model, dispose: () => model.dispose() };
}

/** Uma frase, no modo guloso (o que foi medido). */
export async function traduzirComVersorMT(
  t: TradutorMultilingue,
  texto: string,
  de: string,
  para: string,
  extra: Record<string, unknown> = {},
): Promise<string> {
  const saida = await t.model.generate({
    ...t.tokenizer(texto),
    languages: new Tensor('int64', BigInt64Array.from([indice(de), indice(para)]), [2]),
    max_new_tokens: 256,
    ...extra,
  });
  return t.tokenizer.batch_decode(saida, { skip_special_tokens: true })[0] ?? '';
}
