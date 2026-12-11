// data/megamons.json を読み込んでチェックした結果を、アプリ全体で使う
import raw from '../../../data/megamons.json'
import { parseMegamonFile, type MegamonFile } from './megamonSchema'

let loaded: MegamonFile | null = null
let loadError: string | null = null
try {
  loaded = parseMegamonFile(raw)
} catch (e) {
  loadError = e instanceof Error ? e.message : String(e)
}

export const megamonData = loaded
export const megamonLoadError = loadError
