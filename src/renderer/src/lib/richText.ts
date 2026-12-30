import { wrapQuoteHtml } from '@shared/quote'

export function textToEditorHtml(text: string): string {
  if (!text) return ''
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML.replace(/\n/g, '<br>')
}

// quoteMarks prefija con "> " lo citado, como la versión de texto plano que manda Gmail.
export function htmlToPlainText(html: string, { quoteMarks = false } = {}): string {
  if (!html) return ''
  // DOMParser no ejecuta ni carga nada del HTML (puede venir de un correo ajeno).
  const div = new DOMParser().parseFromString(html, 'text/html').body
  div.querySelectorAll('br').forEach((br) => br.replaceWith('\n'))
  div.querySelectorAll('p, div, li, h1, h2, h3, h4, h5, h6, blockquote').forEach((el) => {
    el.append('\n')
  })
  if (quoteMarks) {
    // De adentro hacia afuera, así las citas anidadas acumulan un ">" por nivel.
    Array.from(div.querySelectorAll('blockquote'))
      .reverse()
      .forEach((el) => {
        const lines = (el.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim().split('\n')
        el.textContent = lines.map((line) => (line.startsWith('>') ? `>${line}` : `> ${line}`)).join('\n') + '\n'
      })
  }
  return (div.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim()
}

function escapeHtml(text: string): string {
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}

// Limpia el HTML de un mail recibido para meterlo dentro del editor (contentEditable):
// saca scripts/estilos/embebidos y atributos on*, para que no se ejecute nada al citarlo.
export function sanitizeQuotedHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('script, style, link, meta, title, iframe, object, embed, form, base').forEach((el) => el.remove())
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase()
      if (name.startsWith('on') || ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(attr.value))) {
        el.removeAttribute(attr.name)
      }
    }
  })
  return doc.body.innerHTML
}

// Estilo Gmail: línea "El <fecha>, Nombre <email> escribió:" y el mensaje original dentro de
// un blockquote con borde a la izquierda, en lugar de prefijar cada línea con "> ".
export function buildQuotedReplyHtml(header: string, bodyHtml: string | undefined, bodyText: string): string {
  const inner = bodyHtml?.trim() ? sanitizeQuotedHtml(bodyHtml) : textToEditorHtml(bodyText)
  return `<div><br></div><div><br></div>${wrapQuoteHtml(escapeHtml(header), inner)}`
}
