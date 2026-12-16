/**
 * TODO 429 DO APP LEVA `Retry-After` (achado SEC-F4-3, rodada de segurança F4).
 *
 * Quem recebe um 429 sem `Retry-After` não sabe quando voltar e tende a repetir já, ou a desistir. Os
 * limitadores do `express-rate-limit` só escrevem o cabeçalho com `standardHeaders`/`legacyHeaders`
 * ligados, e os tetos escritos à mão (anúncios, placar, feedback) nunca o escreviam.
 *
 * A REDE DE SEGURANÇA mora aqui, num lugar só, em vez de cada 429 lembrar: o middleware envolve
 * `res.writeHead` e, se a resposta é 429 e ninguém pôs o cabeçalho, põe `ESPERA_PADRAO_S`. Um 429 novo
 * (de qualquer rota, limitador ou handler) já nasce correto; quem sabe a espera exata (fim do dia, fim
 * da janela) continua escrevendo a dele, que prevalece.
 */
import type { NextFunction, Request, Response } from 'express'

/** A janela dos tetos por minuto: o máximo que um deles pede para esperar. */
export const ESPERA_PADRAO_S = 60

const DIA_MS = 86_400_000

/** Segundos até a próxima meia-noite UTC (o dia dos tetos diários de anúncios e de testes). */
export function segundosAteOFimDoDia(agora: number = Date.now()): number {
  return Math.max(1, Math.ceil((DIA_MS - (agora % DIA_MS)) / 1000))
}

/** Segundos até o primeiro dia do próximo mês UTC (o teto mensal dos anúncios). */
export function segundosAteOFimDoMes(agora: number = Date.now()): number {
  const d = new Date(agora)
  const proximo = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)
  return Math.max(1, Math.ceil((proximo - agora) / 1000))
}

export function garantirRetryAfterNo429() {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const original = res.writeHead as (...args: unknown[]) => Response
    res.writeHead = function (this: Response, ...args: unknown[]): Response {
      const status = typeof args[0] === 'number' ? args[0] : this.statusCode
      if (status === 429 && !this.headersSent && this.getHeader('Retry-After') === undefined) {
        /* `writeHead(status, {cabeçalhos})` também pode trazer o dele: respeita. */
        const proprios = args.find((a) => a !== null && typeof a === 'object' && !Array.isArray(a)) as
          | Record<string, unknown>
          | undefined
        const trouxe = proprios && Object.keys(proprios).some((k) => k.toLowerCase() === 'retry-after')
        if (!trouxe) this.setHeader('Retry-After', String(ESPERA_PADRAO_S))
      }
      return original.apply(this, args)
    } as typeof res.writeHead
    next()
  }
}
