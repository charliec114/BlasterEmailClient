// Cita de respuestas al estilo Gmail, compartida entre la UI y las respuestas armadas por MCP.

// "El lun, 28 dic 2026 a las 12:17, Nombre <email> escribió:"
export function quoteHeader(iso: string, name: string, email: string, english: boolean): string {
  const locale = english ? 'en-US' : 'es-AR'
  const date = new Date(iso)
  const part = (options: Intl.DateTimeFormatOptions): string => date.toLocaleString(locale, options).replace(/\./g, '')
  const weekday = part({ weekday: 'short' })
  const month = part({ month: 'short' })
  const time = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const who = name && name !== email ? `${name} <${email}>` : email
  return english
    ? `On ${weekday}, ${month} ${date.getDate()}, ${date.getFullYear()} at ${time} ${who} wrote:`
    : `El ${weekday}, ${date.getDate()} ${month} ${date.getFullYear()} a las ${time}, ${who} escribió:`
}

// `header` y `inner` ya tienen que venir como HTML seguro.
export function wrapQuoteHtml(header: string, inner: string): string {
  return (
    `<div class="gmail_quote"><div class="gmail_attr">${header}<br></div>` +
    `<blockquote class="gmail_quote" style="margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex">${inner}</blockquote></div>`
  )
}
