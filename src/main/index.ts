import { app, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { registerAccountsIpc } from './ipc/accounts'
import { registerMailIpc } from './ipc/mail'
import { registerSettingsIpc } from './ipc/settings'
import { registerAiIpc } from './ipc/ai'
import { migrateLegacyAiConfig } from './services/aiConfigMigration'
import { registerContactsIpc } from './ipc/contacts'
import { registerDialogIpc } from './ipc/dialog'
import { registerApiKeysIpc } from './ipc/apiKeys'
import { registerAppIpc } from './ipc/app'
import { registerPendingIpc } from './ipc/pending'
import { registerScheduledMailIpc } from './ipc/scheduledMail'
import { startScheduledMailWatcher } from './services/scheduleService'
import { backfillContactsInBackground } from './services/syncService'
import { stopSyncProcess } from './services/syncClient'
import { configureDb } from './db'
import { registerMcpIpc } from './ipc/mcp'
import { applyMcpConfig } from './services/mcpServer'
import { setMainWindow } from './windowManager'
import { registerContextMenu } from './contextMenu'

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 860,
    minHeight: 560,
    show: false,
    titleBarStyle: 'hiddenInset',
    autoHideMenuBar: true,
    icon: join(__dirname, '../../build/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  setMainWindow(mainWindow)
  registerContextMenu(mainWindow)

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // Los links dentro del cuerpo de un email (iframe sandboxeado) navegan el propio
  // frame en vez de abrir una ventana nueva — los mandamos al navegador del sistema.
  mainWindow.webContents.on('will-frame-navigate', (event) => {
    if (!event.isMainFrame && /^https?:/i.test(event.url)) {
      event.preventDefault()
      shell.openExternal(event.url)
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// Un error suelto (típicamente un socket que se cae en medio de una operación de red) no debe
// terminar en el diálogo de "error no capturado" de Electron ni dejar la app a medias.
process.on('uncaughtException', (error) => console.error('Excepción no capturada:', error))
process.on('unhandledRejection', (reason) => console.error('Promesa rechazada sin manejar:', reason))

app.whenReady().then(() => {
  configureDb(join(app.getPath('userData'), 'blaster.db'))
  electronApp.setAppUserModelId('ar.com.blaster.emailclient')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  migrateLegacyAiConfig()

  registerAccountsIpc()
  registerMailIpc()
  registerSettingsIpc()
  registerAiIpc()
  registerContactsIpc()
  registerDialogIpc()
  registerApiKeysIpc()
  registerAppIpc()
  registerPendingIpc()
  registerScheduledMailIpc()
  registerMcpIpc()

  startScheduledMailWatcher()

  applyMcpConfig().catch((error) => console.error('No se pudo iniciar el servidor MCP:', error))

  // Completa contactos de mensajes que ya estaban en la base antes de esta funcionalidad.
  // Una sola vez por arranque, en el proceso de sync (ver syncProcess.ts) y con la ventana ya
  // creada, para que no demore ni bloquee el arranque.
  setTimeout(() => {
    backfillContactsInBackground().catch((error) =>
      console.error('No se pudieron completar los contactos existentes:', error)
    )
  }, 5000)

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('will-quit', stopSyncProcess)

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
