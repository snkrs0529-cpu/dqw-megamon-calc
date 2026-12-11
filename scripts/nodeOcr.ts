// Node.js 用：スクショ読み取りを手元で試すための文字認識（Tesseract）と画像の読み込み
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'
import { PNG } from 'pngjs'
import { createWorker, PSM } from 'tesseract.js'
import type { RgbaImage } from '../src/lib/screenshot/image'
import type { OcrEngine } from '../src/lib/screenshot/readBossScreenshot'

const require = createRequire(import.meta.url)

export function loadPng(path: string): RgbaImage {
  const png = PNG.sync.read(readFileSync(path))
  return { width: png.width, height: png.height, data: png.data }
}

const toPng = (b: RgbaImage) => {
  const o = new PNG({ width: b.width, height: b.height })
  o.data = Buffer.from(b.data)
  return PNG.sync.write(o)
}

/** 日本語の学習データは npm の @tesseract.js-data/jpn を使う（ネットに取りに行かない） */
export async function createNodeOcr(): Promise<OcrEngine & { terminate: () => Promise<unknown> }> {
  const langPath = join(dirname(require.resolve('@tesseract.js-data/jpn/package.json')), '4.0.0_best_int')
  const w = await createWorker('jpn', 1, { langPath, cacheMethod: 'none' })
  return {
    async findLines(img) {
      await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, tessedit_char_whitelist: '' })
      const { data } = await w.recognize(toPng(img), {}, { blocks: true })
      return (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => ({ text: l.text.trim(), bbox: l.bbox }))))
    },
    async readLine(img) {
      await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE, tessedit_char_whitelist: '' })
      return (await w.recognize(toPng(img))).data.text.trim()
    },
    async readDigits(img, wordMode) {
      await w.setParameters({ tessedit_pageseg_mode: wordMode ? PSM.SINGLE_WORD : PSM.SINGLE_LINE, tessedit_char_whitelist: '0123456789' })
      return (await w.recognize(toPng(img))).data.text.trim()
    },
    terminate: () => w.terminate(),
  }
}
