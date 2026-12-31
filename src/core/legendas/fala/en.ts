import { COMECO, FIM, type RegrasDaFala } from './regras';

/** INGLÊS (de quem fala inglês e aprende outro idioma). */
const SO_ABRE =
  "(?=\\s*,|\\s+(?:I|I'm|I'll|you|we|we're|he|she|they|it|it's|let's|but|okay|ok|yeah|anyway)(?![\\p{L}]))";

export const en: RegrasDaFala = {
  hesitacoes: [
    [`${COMECO}what I (?:mean|meant) is(?: that)?\\s*,?`, ''],
    [`${COMECO}I mean\\s*,`, ''],
    ['(?:u+h+|u+m+|e+r+m*|h+m+)\\s*,?', ''],
    [`and stuff${FIM}\\s*,?`, ''],
    ['(?<=, )(?:like|you know)\\s*,', ''],
    ['like(?= (?:I|he|she|they|we|really|totally)(?:$|\\W))(?<=\\b(?:was|and|but|so) like)', ''],
  ],
  /* "So much", "well done" e "look at this" são frase de verdade: só saem antes de vírgula ou de quem começa outra frase. */
  aberturas: `(?:(?:so|well|look|okay|ok|oh|yeah|anyway)${SO_ABRE}|like(?=\\s*,)|right(?=\\s*,)|hey(?=\\s*,))`,
  gagueira: 'I|the|a|an|to|of|and|he|she|we|they|you|it|my|in|on|for|but',
  muletasDoFim: 'you know what I mean|you know',
  girias: [
    ['gonna', 'going to'],
    ['wanna', 'want to'],
    ['gotta', 'have to'],
    ['gimme', 'give me'],
    ['lemme', 'let me'],
    ['dunno', "don't know"],
    ['kinda', 'a little'],
    ["y'all", 'you all'],
    ["ain't", 'is not'],
    [`${COMECO}my bad(?: (?:for|about))(?: the)?`, 'sorry for the'],
    [`${COMECO}my bad${FIM}`, 'sorry'],
    ['no worries', "don't worry"],
    ["(deadline|time|money|space) won't work", '$1 is not enough'],
  ],
  formais: [
    ["(?:I'm |I am )?sorry I(?:'m| am) late", 'I apologize for being late'],
    ["(?:I'm |I am )?sorry(?= (?:for|about))", 'I apologize'],
    ['thanks', 'thank you very much'],
    ['starving', 'very hungry'],
    ['shall we (\\p{L}+)', 'would you like to $1'],
    ['leave it to me', 'I will take care of it'],
    ['can you (\\p{L}+)', 'could you please $1'],
    ['can I (\\p{L}+)', 'could I $1'],
    ['I want to (\\p{L}+)', 'I would like to $1'],
    ['I think', 'I believe'],
    ['do you know (where|when|how|if|what)', 'could you tell me $1'],
  ],
  conectivos: 'but|because|so|then|although|and so|and then',
  e: 'and',
  porFavor: 'please',
  sujeitos: "I|you|we|he|she|they|it|I'm|we're|can|could|let's|the",
  ligacao: 'and so|and then|so|and',
  perguntaColada: {
    abre: '(?:(?:can|could|do|would) you|can I|is there)',
    continua: 'that|if|when|how|where|and|but|because|or|to|what|who|which|so|as',
  },
};
