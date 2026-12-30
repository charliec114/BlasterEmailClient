import type { Message, Participant } from '@shared/types'
import { quoteHeader, wrapQuoteHtml } from '@shared/quote'
import { getAccountById } from './accountsRepository'
import { getThreadDetail } from './mailRepository'
import { getSetting } from './settingsRepository'

export interface ReplyPlan {
  accountId: string
  to: string[]
  cc: string[]
  subject: string
  inReplyTo: string
  references: string[]
  // Cita en texto plano ("> ") y en HTML (bloque con borde), como manda Gmail.
  quotedText: string
  quotedHtml: string
  // Mensaje al que se responde, para dar contexto a la IA del redactor.
  context: string
}

function dedupeExcluding(participants: Participant[], excluded: Set<string>): Participant[] {
  const seen = new Set(excluded)
  const result: Participant[] = []
  for (const p of participants) {
    const key = p.email.toLowerCase()
    if (!p.email || seen.has(key)) continue
    seen.add(key)
    result.push(p)
  }
  return result
}

function quote(text: string): string {
  return text
    .split('\n')
    .map((line) => (line.startsWith('>') ? `>${line}` : `> ${line}`))
    .join('\n')
}

export function textToHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>')
}

// Deja sólo el contenido del body, sin scripts ni estilos. El redactor además lo sanitiza con
// el DOM antes de mostrarlo (ver ComposeModal).
function quotableHtml(html: string): string {
  const body = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html)?.[1] ?? html
  return body.replace(/<(script|style|head|title)\b[\s\S]*?<\/\1>/gi, '').replace(/<!doctype[^>]*>|<\/?html[^>]*>|<(meta|link|base)\b[^>]*>/gi, '')
}

// Mismos criterios que "Responder" / "Responder a todos" del Reading Pane, con un agregado:
// si el último mensaje del hilo es uno propio (ej. un recordatorio), la respuesta va a sus
// destinatarios en vez de dirigirse a uno mismo.
export function planReply(accountId: string, threadId: string, replyAll: boolean): ReplyPlan {
  const thread = getThreadDetail(accountId, threadId)
  if (!thread || thread.messages.length === 0) throw new Error('Hilo no encontrado')

  const ownEmail = getAccountById(accountId).email.toLowerCase()
  const last: Message = thread.messages[thread.messages.length - 1]
  const own = new Set([ownEmail])
  const fromSelf = last.from.email.toLowerCase() === ownEmail

  const primary = fromSelf ? last.to : [last.from]
  const to = dedupeExcluding(replyAll ? [...primary, ...(fromSelf ? [] : last.to)] : primary, own)
  if (to.length === 0) throw new Error('No hay a quién responder en este hilo')
  const cc = replyAll
    ? dedupeExcluding(last.cc, new Set([...own, ...to.map((p) => p.email.toLowerCase())]))
    : []

  const header = quoteHeader(last.date, last.from.name, last.from.email, getSetting('language') === 'en')
  const inner = last.bodyHtml?.trim() ? quotableHtml(last.bodyHtml) : textToHtml(last.bodyText)

  return {
    accountId,
    to: to.map((p) => p.email),
    cc: cc.map((p) => p.email),
    subject: /^\s*re\s*:/i.test(thread.subject) ? thread.subject : `Re: ${thread.subject}`,
    inReplyTo: last.messageId,
    references: [...last.references, last.messageId],
    quotedText: `${header}\n${quote(last.bodyText)}`,
    quotedHtml: wrapQuoteHtml(textToHtml(header), inner),
    context: `${last.from.name}: ${last.bodyText}`
  }
}
