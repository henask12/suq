import { App as NativeApp } from '@capacitor/app'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { SplashScreen } from '@capacitor/splash-screen'
import { StatusBar, Style } from '@capacitor/status-bar'

export const isNativeApp = () => Capacitor.isNativePlatform()

interface BackupFinderPlugin {
  findLatest: () => Promise<{ found: boolean; name?: string; uri?: string }>
}

const BackupFinder = registerPlugin<BackupFinderPlugin>('BackupFinder')

const blobToBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const value = String(reader.result)
      resolve(value.includes(',') ? value.slice(value.indexOf(',') + 1) : value)
    }
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })

/** Share a file through the phone's share sheet. */
export async function shareNativeFile(file: File, title: string): Promise<'shared' | 'cancelled'> {
  const path = `my_cache_images/${file.name}`
  const written = await Filesystem.writeFile({
    path,
    data: await blobToBase64(file),
    directory: Directory.Cache,
    recursive: true,
  })
  try {
    await Share.share({ title, files: [written.uri], dialogTitle: title })
    return 'shared'
  } catch (e) {
    const msg = e instanceof Error ? e.message.toLowerCase() : ''
    if (msg.includes('cancel') || msg.includes('abort')) return 'cancelled'
    throw e
  }
}

export async function findLatestWebBackup(): Promise<Blob | null> {
  if (!isNativeApp()) return null
  try {
    const found = await BackupFinder.findLatest()
    if (!found.found || !found.uri) return null
    const res = await fetch(Capacitor.convertFileSrc(found.uri))
    if (!res.ok) return null
    return new Blob([await res.blob()], { type: 'application/json' })
  } catch {
    return null
  }
}

export async function prepareNativeApp() {
  if (!isNativeApp()) return
  try {
    await StatusBar.setStyle({ style: Style.Light })
    await StatusBar.setBackgroundColor({ color: '#F4F5F2' })
  } catch {
    /* status bar APIs are missing on some phones */
  }
  try {
    await SplashScreen.hide()
  } catch {
    /* splash already gone */
  }
  void NativeApp.addListener('backButton', () => {
    const hash = window.location.hash
    if (hash && hash !== '#/' && hash !== '#') window.history.back()
    else void NativeApp.exitApp()
  })
}
