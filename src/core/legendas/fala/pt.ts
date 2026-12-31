import { COMECO, FIM, type RegrasDaFala } from './regras';

/**
 * PORTUGUÊS DO BRASIL. As gírias saíram do que se mediu em 30/12/2026: "bora comer alguma coisa?" saía "is it going to eat something?" e "foi mal o
 * atraso", "it was bad the delay". "Queria" pedindo algo é "gostaria": ao pé da letra viraria "I wanted".
 */
const SO_ABRE =
  '(?=\\s*,|\\s+(?:eu|você|vocês|a gente|nós|ele|ela|eles|elas|acho|então|assim|tipo|olha|mas|vamos|bora|agora)(?![\\p{L}]))';

export const pt: RegrasDaFala = {
  hesitacoes: [
    ['o que eu (?:queria|quero) (?:dizer|falar) é que\\s*,?', ''],
    [`${COMECO}quer dizer\\s*,`, ''],
    ['(?:h+u+m+|a+hn+|e+h+|né|tipo assim)\\s*,?', ''],
    [`e tal${FIM}\\s*,?`, ''],
    [`(?<=,\\s*)tá ligado${FIM}`, ''],
    ['(queria|quero|preciso) é(?= \\p{L}+[aei]r(?:$|\\W))', '$1'],
    [`${COMECO}tipo(?= (?:a|o|eu|ele|ela|que|assim|você)(?:$|\\W))`, ''],
  ],
  /* "É" e "então" só no começo: no meio, são palavras de verdade. As outras também abrem frase de verdade ("bom dia", "assim que der", "olha o
     carro", "gente boa"): só saem antes de vírgula ou de quem começa outra frase. */
  aberturas: `(?:é(?=\\s*,|\\s+(?:então|assim|tipo|bom)(?![\\p{L}]))|(?:então|ah|aí|e aí|bom|olha|assim|tipo|cara|gente)${SO_ABRE})`,
  /* "É caro" e "É que" não são hesitação. */
  naoEAbertura: /^\s*é\s+(?!então|assim|tipo|que)/iu,
  gagueira: 'eu|o|a|os|as|de|do|da|um|uma|ele|ela|você|para|com|em|na|se|mas',
  muletasDoFim: 'sabe|entendeu|viu',
  girias: [
    ['(vou|vai|vamos|vão|pode|deve) tá', '$1 estar'],
    ['tô', 'estou'],
    ['tá', 'está'],
    ['tava', 'estava'],
    ['pra', 'para'],
    ['pro', 'para o'],
    ['pros', 'para os'],
    ['pras', 'para as'],
    ['cê', 'você'],
    [`${COMECO}foi mal (?:pel)?([oa])`, 'desculpe pel$1'],
    [`${COMECO}foi mal${FIM}`, 'desculpe'],
    [`${COMECO}(?:bora|vambora|simbora)`, 'vamos'],
    [`${COMECO}valeu(?=\\s*(?:[,.!?;]|$|(?:mesmo|cara|gente|pessoal|galera|mano)(?![\\p{L}])))`, 'obrigado'],
    [`(?:eu |${COMECO})queria (\\p{L}+[aeio]r)`, 'eu gostaria de $1'],
    ['coloc(ar|amos|ou) no ar', 'public$1'],
    ['um caos', 'uma bagunça'],
    ['remarcar(?= (?:a|o|as|os|noss[ao]|minha|meu|ess[ae]|est[ae]|aquel[ae])(?:$|\\W))', 'mudar'],
    [`${COMECO}(?:pode )?deixar? comigo`, 'eu cuido disso'],
    ['(prazo|tempo|dinheiro|espaço) não dá', '$1 não é suficiente'],
    ['não dá para (\\p{L}+r)', 'não é possível $1'],
  ],
  formais: [
    ['desculpa|desculpe', 'peço desculpas'],
    ['obrigad[oa]', 'muito obrigado'],
    ['muito muito', 'muito'],
    ['morrendo de fome', 'com muita fome'],
    ['vamos (\\p{L}+r)(?=[^.!?]*\\?)', 'você gostaria de $1'],
    ['eu cuido disso', 'eu cuidarei disso'],
    ['(?:você )?pode (\\p{L}+[aei]r)', 'você poderia, por favor, $1'],
    ['posso (\\p{L}+[aei]r)', 'eu poderia $1'],
    ['(?:eu )?quero (\\p{L}+r)', 'eu gostaria de $1'],
    ['acho que', 'acredito que'],
    ['você sabe (onde|quando|como|quanto|se)', 'você poderia me dizer $1'],
  ],
  conectivos: 'mas|porém|porque|por isso|então|só que|aí|e por isso|e aí',
  e: 'e',
  porFavor: 'por favor',
  sujeitos: 'a gente|eu|você|nós|ele|ela|isso|posso|pode|bora|vamos|conseguimos|os|as|o|a',
  ligacao: 'e por isso|e aí|aí|então|e',
  perguntaColada: {
    abre: '(?:você (?:pode|poderia|sabe|consegue)|será que)',
    continua: 'que|se|quando|como|onde|e|mas|porque|ou|de|para|quem',
  },
};
