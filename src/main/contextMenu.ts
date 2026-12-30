import { clipboard, Menu, type BrowserWindow, type MenuItemConstructorOptions } from 'electron'
import { getSetting } from './services/settingsRepository'

// Electron no trae menú de click derecho: sin esto no se puede copiar/pegar con el mouse.
// Los menús propios de la UI (carpetas) hacen preventDefault y no llegan acá.
export function registerContextMenu(window: BrowserWindow): void {
  window.webContents.on('context-menu', (_event, params) => {
    const english = getSetting('language') === 'en'
    const label = (es: string, en: string): string => (english ? en : es)
    const groups: MenuItemConstructorOptions[][] = []

    if (params.misspelledWord) {
      groups.push([
        ...params.dictionarySuggestions.map((word) => ({
          label: word,
          click: () => window.webContents.replaceMisspelling(word)
        })),
        {
          label: label('Agregar al diccionario', 'Add to dictionary'),
          click: () => window.webContents.session.addWordToSpellCheckerDictionary(params.misspelledWord)
        }
      ])
    }

    const hasSelection = params.selectionText.trim() !== ''
    const edit: MenuItemConstructorOptions[] = []
    if (params.isEditable) {
      edit.push({ label: label('Cortar', 'Cut'), role: 'cut', enabled: params.editFlags.canCut })
    }
    if (params.isEditable || hasSelection) {
      edit.push({ label: label('Copiar', 'Copy'), role: 'copy', enabled: hasSelection })
    }
    if (params.isEditable) {
      edit.push({ label: label('Pegar', 'Paste'), role: 'paste', enabled: params.editFlags.canPaste })
    }
    if (params.isEditable || hasSelection) {
      edit.push({ label: label('Seleccionar todo', 'Select all'), role: 'selectAll' })
    }
    if (edit.length) groups.push(edit)

    if (params.linkURL) {
      groups.push([{ label: label('Copiar enlace', 'Copy link'), click: () => clipboard.writeText(params.linkURL) }])
    }

    if (!groups.length) return
    const template = groups.flatMap((group, i) => (i ? [{ type: 'separator' as const }, ...group] : group))
    Menu.buildFromTemplate(template).popup({ window })
  })
}
