// data/megamons.json に data/overrides.json（手で直した値）を重ね、チェックした結果をアプリ全体で使う
import raw from '../../../data/megamons.json'
import rawOverrides from '../../../data/overrides.json'
import { parseMegamonFile, type MegamonFile } from './megamonSchema'
import { applyOverrides } from './overrides'

let loaded: MegamonFile | null = null
let loadError: string | null = null
try {
  loaded = parseMegamonFile(applyOverrides(raw, rawOverrides))
} catch (e) {
  loadError = e instanceof Error ? e.message : String(e)
}

export const megamonData = loaded
export const megamonLoadError = loadError
/** overrides を重ねる前の megamons.json（入力フォームで全体を書き出すときに使う） */
export const rawMegamonFile = raw
