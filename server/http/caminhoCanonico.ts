/**
 * O CAMINHO CANÔNICO, ANTES DE QUALQUER ROTEAMENTO (achado SEC-F4-1, rodada de segurança F4).
 *
 * Os limitadores moram em sub-prefixos (`app.use('/api/me/exportar', limitador)`), e o Express monta cada router
 * consumindo o prefixo MAIS UMA barra opcional: `/api/me//exportar` chega ao router como `/exportar` e executa a
 * rota, mas NÃO casa o prefixo `/api/me/exportar` do limitador — passava por baixo do teto de 5 por hora. A caixa
 * era o mesmo furo e se fecha nos routers (`Router({ caseSensitive: true })`); a barra repetida se fecha aqui,
 * colapsando `//+` do PATHNAME numa barra só antes de qualquer `app.use`, de modo que limitador, portão de segundo
 * fator e router enxerguem a MESMA URL. A query string fica intacta (`?url=https://…` do import web).
 *
 * Colapsar (e não responder 404) mantém um cliente que gerou `//` por concatenação funcionando, e tira de graça o
 * `//host` que um redirecionamento ou um proxy tomaria por URL relativa ao protocolo.
 */
import type { NextFunction, Request, Response } from 'express'

export function colapsarBarrasRepetidas(url: string): string {
  const i = url.indexOf('?')
  const caminho = i === -1 ? url : url.slice(0, i)
  if (!caminho.includes('//')) return url
  return caminho.replace(/\/{2,}/g, '/') + (i === -1 ? '' : url.slice(i))
}

export function caminhoCanonico() {
  return (req: Request, _res: Response, next: NextFunction): void => {
    req.url = colapsarBarrasRepetidas(req.url)
    next()
  }
}
