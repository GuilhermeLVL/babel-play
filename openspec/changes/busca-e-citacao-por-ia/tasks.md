# Tarefas

> Só planejamento. Nada começa sem o dono aprovar esta change. **[D]** = ato do dono.

## 1. Medir (primeiro, porque o resto depende disto)

- [ ] 1.1 **[D]** Verificar `frasy.com.br` no Search Console e no Bing Webmaster Tools, por DNS, e enviar o sitemap.
- [ ] 1.2 **[D]** No Search Console, conferir que o site está incluído nos recursos de IA.
- [ ] 1.3 Modelo do relatório mensal em `docs/`, com a linha de base do primeiro mês.

## 2. Robôs

- [ ] 2.1 Buscar a home, um guia e os planos de fora com o nome de cada robô de busca. Verificar: 200 e o texto no HTML.
- [ ] 2.2 **[D]** Decidir sobre os robôs de treino. Sem decisão, fica como está.
- [ ] 2.3 Teste que trava `/app`, `/api` e `/auth` fechados e as páginas públicas abertas.

## 3. Páginas com medição própria

- [ ] 3.1 Conferir se `/desempenho` tem amostra para publicar; **[D]** ligar `latencia_publicada`.
- [ ] 3.2 "Como medimos uma tradução de gíria", com números reproduzíveis por script do repositório.
- [ ] 3.3 "Livros gratuitos em inglês por nível", gerada das fichas, com o teto de 20 páginas de livro num teste.

## 4. Guias

- [ ] 4.1 Campos `autor`, `revisadoPor`, `atualizado` e `fontes` no cabeçalho, na página e no JSON-LD; o build falha se faltar fonte declarada.
- [ ] 4.2 Revisar os 21, começando pelos com mais impressões. **[D]** aprovar cada um.
- [ ] 4.3 `lastmod` real nas páginas fixas do sitemap.

## 5. Aviso e vídeos

- [ ] 5.1 IndexNow depois do deploy de produção, só com o que mudou, sem derrubar o deploy.
- [ ] 5.2 Roteiro de três vídeos da tela real, com transcrição; **[D]** gravar e publicar.
- [ ] 5.3 `VideoObject` e `sameAs` depois que os vídeos e perfis existirem.

## 6. Rever

- [ ] 6.1 Aos 60 dias: definir metas com a linha de base. Aos 90: fundir guia sem impressão.
