# Decisões

Os números entre colchetes são as fontes de `proposal.md`. O que não tem fonte está marcado como **hipótese**.

## 1. Os espaços

O anúncio comum só aparece numa pausa natural: fim de rodada, fim da revisão ou volta ao Início (`REGRAS_DE_PAUSA_DOS_ANUNCIOS`).

| Espaço            | Onde                           | Hoje          | Proposta                                 |
| ----------------- | ------------------------------ | ------------- | ---------------------------------------- |
| `fim-bloco`       | fim da rodada, fim da revisão  | aparece       | fica                                     |
| `intersticial`    | entre rodadas                  | aparece       | fica                                     |
| `inicio-nativo`   | volta ao Início                | aparece       | fica                                     |
| `jogar-faixa`     | alto do Jogar                  | nunca aparece | **sai**                                  |
| `jogar-miniatura` | grade do Jogar                 | nunca aparece | **sai**                                  |
| `bib-infeed`      | Gravações                      | nunca aparece | **sai**                                  |
| `estat-faixa`     | Progresso                      | nunca aparece | **sai**                                  |
| `fim-capitulo`    | fim do episódio ou do capítulo | não existe    | **entra**, com a pausa `fim_de_capitulo` |

Os quatro que saem estão em telas de navegação, onde não há pausa. A alternativa é afrouxar a regra, e isso poria anúncio no caminho de
quem só quer abrir um jogo.

**Achado a mais.** Outros três têm o mesmo defeito: `ancora` (Progresso e Biblioteca) e `trilha-oferecida` são montados sem pausa, e
`loja-tema` não é usado em tela nenhuma. A proposta é tirar também, mas eles não estavam no pedido: **[D]** decide.

**O espaço novo.** Aparece depois do resultado do episódio (`FimDoEpisodio`) ou da prática do capítulo, abaixo do botão de continuar e
longe dele. Não aparece com o narrador tocando nem quando o capítulo seguinte começa sozinho. Conta nos mesmos 2 por dia.

## 2. Mais de uma rede, na ordem em que cada uma é possível

O AdSense aceita anúncio de outra rede na mesma página, desde que as regras dele sejam seguidas e não haja mais anúncio que conteúdo [3].

| Fonte                             | Hoje                                                                                                                                      | Posição                    |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| **Patrocínio próprio**            | Possível já: um texto e uma imagem servidos por nós, sem script, cookie ou leilão                                                         | 1ª                         |
| **Google (AdSense + Ad Manager)** | Site recusado; Ad Manager não configurado. A página de anúncios isolada já está pronta                                                    | 2ª, com as condições do §4 |
| **Journey (Mediavine)**           | Pede 5.000 sessões por mês vindas de EUA, Reino Unido, Canadá, Austrália, Alemanha, França ou Holanda [4]. O público do Frasy é do Brasil | Não se encaixa             |
| **Mediavine**                     | Pede US$ 5.000 por ano de receita de anúncio e boa situação no AdSense [4]                                                                | Só muito depois            |
| **Monetag, Adsterra**             | Nenhuma regra de proteção de menores encontrada [6]; formatos de pop-up e notificação                                                     | **Não usar**               |

Então "mais de uma rede" começa com o patrocínio próprio ao lado do Google, e não com duas redes de leilão. Ele também é o único que não
depende de aprovação de terceiro.

**Patrocínio próprio.** Lista fechada no repositório: nome, texto, imagem nossa, link e datas. Sempre com "Patrocinado". Só produto de
estudo (livro, dicionário, curso), sem promessa de resultado, sem medir a pessoa: conta exibição e clique por dia, somados. Contrato, nota
e quem aceitar são do dono **[D]**. Link de afiliado segue a mesma regra e diz que o Frasy recebe comissão.

**Quem escolhe.** Uma função pura ordena as fontes: patrocínio válido para o espaço; se não houver, a rede; se não vier nada, o espaço some
sem deixar buraco. A política (`podeMostrar`) decide antes, igual para todas: nenhuma fonte contorna menor, teto ou pausa.

## 3. Menores e a lei

A lei vale para produto de acesso provável por crianças e adolescentes (art. 1º) e proíbe usar perfilamento para dirigir publicidade a eles
(art. 22) [5]. A regra do Frasy é mais dura: perfil protegido não vê anúncio nenhum. Ela vale desde 28/11/2026 em `politicaDeAnuncio.ts`.

**Correção a fazer:** a spec `openspec/specs/anuncios-no-gratis` ainda diz que o menor pode ver o anúncio comum, a regra de 25/10/2026. Esta
change a corrige. A política de privacidade precisa da mesma conferência antes de ligar.

## 4. Quando pedir nova análise ao AdSense

O Google pede conteúdo único, relevante, navegação clara e boa experiência [1], e "conteúdo de valor suficiente" antes de monetizar [2]. As
páginas dele não dão número de páginas nem de visitas. O motivo escrito na recusa também fala em interesse genuíno de usuários. Por isso as
condições abaixo são **critério nosso**, não exigência do Google:

1. As três páginas de medição própria no ar, e os guias com autor e fontes.
2. Ao menos 60 dias de Search Console, com a maioria das páginas indexada e impressões crescendo por dois meses seguidos.
3. Visitas de busca em mais da metade dos guias.

A análise costuma levar alguns dias e pode levar de 2 a 4 semanas [2]. Pedir antes só repete a recusa (**hipótese**). O `ads.txt` já está no
ar e não muda até haver outra rede.

## 5. Dinheiro

Não há conta de receita aqui, porque não há fonte confiável de preço por mil exibições no Brasil nem visitas para multiplicar. Com 2 anúncios
por dia, só para adultos e sem personalização, **é prudente contar com zero** ao decidir preço e plano. O dinheiro do Frasy vem do Premium e
dos créditos; o anúncio é complemento.

## 6. Se der errado

Desligar `anuncios` tira tudo em até 60 segundos, sem deploy. Tirar um patrocinador é apagar a linha dele. Os espaços removidos voltam com
um `git revert`: não há dado guardado neles.
