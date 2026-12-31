import { COMECO, FIM, type RegrasDaFala } from './regras';

/** ESPANHOL (neutro, com o que se ouve na América Latina e na Espanha). */
const SO_ABRE =
  '(?=\\s*,|\\s+(?:yo|tú|usted|ustedes|nosotros|él|ella|ellos|ellas|creo|entonces|pues|pero|vamos|ahora)(?![\\p{L}]))';

export const es: RegrasDaFala = {
  hesitacoes: [
    ['lo que (?:quería|quiero) decir es que\\s*,?', ''],
    [`${COMECO}quiero decir\\s*,`, ''],
    ['(?:e+h+|e+m+|m+h*m+|es que como que)\\s*,?', ''],
    ['(?:a+h+|o sea)\\s*,', ''],
    [`y tal${FIM}\\s*,?`, ''],
    [`${COMECO}(?:como que|tipo)(?= (?:el|la|yo|él|ella|que|así|tú)(?:$|\\W))`, ''],
  ],
  /* "Este libro" é palavra de verdade: "este" só sai antes de vírgula. "Mira el perro" e "a ver la película" também são frase. */
  aberturas: `(?:este(?=\\s*,)|(?:pues|entonces|bueno|mira|oye|a ver)${SO_ABRE}|nada(?=\\s*,)|y nada)`,
  gagueira: 'yo|el|la|los|las|de|un|una|él|ella|tú|para|con|en|se|que|pero',
  muletasDoFim: 'sabes|entiendes|me entiendes|viste',
  girias: [
    ['pa', 'para'],
    ["pa'", 'para'],
    ['porfa', 'por favor'],
    ['finde', 'fin de semana'],
    [`${COMECO}vale(?=\\s*[,.!])`, 'de acuerdo'],
    [`me late${FIM}`, 'me gusta'],
    [`qué onda${FIM}`, 'cómo estás'],
    ['yo quería (\\p{L}+[aei]r)', 'me gustaría $1'],
    ['no me da tiempo (?:a|de)', 'no tengo tiempo para'],
    ['(plazo|tiempo|dinero|espacio) no (?:da|alcanza)', '$1 no es suficiente'],
    ['un caos', 'un desastre'],
    [`${COMECO}(?:puedes )?déjamelo a mí`, 'yo me encargo de eso'],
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
