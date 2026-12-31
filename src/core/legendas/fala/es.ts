import type { RegrasDaFala } from './regras';

/** ESPANHOL (neutro, com o que se ouve na América Latina e na Espanha). */
export const es: RegrasDaFala = {
  hesitacoes: [
    ['(?:lo que (?:quería|quiero) decir es que|quiero decir|lo primero es que)\\s*,?', ''],
    ['(?:e+h+|e+m+|m+h*m+|a+h+|o sea|es que como que|y tal)\\s*,?', ''],
    ['(?:como que|tipo)(?= (?:el|la|yo|él|ella|que|así|tú)(?:$|\\W))', ''],
  ],
  /* "Este libro" é palavra de verdade: "este" só sai antes de vírgula. */
  aberturas: '(?:este(?=\\s*,)|pues|bueno|entonces|mira|oye|a ver|nada(?=\\s*,)|y nada)',
  muletasDoFim: 'sabes|entiendes|me entiendes|viste',
  girias: [
    ['pa', 'para'],
    ["pa'", 'para'],
    ['porfa', 'por favor'],
    ['finde', 'fin de semana'],
    ['vale(?=\\s*[,.!])', 'de acuerdo'],
    ['me late', 'me gusta'],
    ['qué onda', 'cómo estás'],
    ['(?:yo )?quería (\\p{L}+[aei]r)', 'me gustaría $1'],
    ['no me da tiempo(?: a| de)?', 'no tengo tiempo para'],
    ['(plazo|tiempo|dinero|espacio) no (?:da|alcanza)', '$1 no es suficiente'],
    ['un caos', 'muy malo'],
    ['(?:puedes )?déjamelo a mí', 'yo me encargo de eso'],
  ],
  formais: [
    ['perdón|perdona', 'le pido disculpas'],
    ['(?:muchas )?gracias', 'muchas gracias'],
    ['me muero de hambre', 'tengo mucha hambre'],
    ['me puedes (\\p{L}+[aei]r)', 'podría usted, por favor, $1me'],
    ['(?:tú )?puedes (\\p{L}+[aei]r(?:me|lo|la|nos)?)', 'podría usted, por favor, $1'],
    ['puedo (\\p{L}+[aei]r(?:me|lo|la)?)', 'podría $1'],
    ['(?:yo )?quiero (\\p{L}+[aei]r)', 'me gustaría $1'],
    ['(?:tú )?sabes (dónde|cuándo|cómo|cuánto|si)', 'podría decirme $1'],
  ],
  conectivos: 'pero|porque|por eso|entonces|así que|aunque|y por eso|y entonces',
  e: 'y',
  porFavor: 'por favor',
  abrePergunta: '¿',
  sujeitos: 'yo|tú|usted|nosotros|él|ella|eso|puedo|puedes|podemos|vamos|los|las|el|la',
  ligacao: 'y por eso|y entonces|entonces|y',
  perguntaColada: {
    abre: '(?:¿|(?:me )?puedes|podrías|sabes)',
    continua: 'que|si|cuando|como|cómo|donde|dónde|y|pero|porque|o|de|para|quien|no|tú|me',
  },
};
