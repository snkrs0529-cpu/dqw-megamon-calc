// ブラウザ用：スクショのファイルを画像データにし、Tesseract（文字認識）で読む
//
// ・文字認識の本体（tesseract.js）は、使うときだけ読み込む（計算画面を重くしないため）
// ・日本語の学習データはこのアプリと一緒に置いている（public/tessdata/jpn.traineddata.gz）
//   ※ 認識エンジン本体（wasm）は tesseract.js の既定どおり jsDelivr から読み込まれる
// ・一度読み込んだ学習データはブラウザに保存され、2回目からは速い

import type { RgbaImage } from './image'
import type { OcrEngine } from './readBossScreenshot'

/** 画像ファイル → 画像データ */
export async function fileToImage(file: File): Promise<RgbaImage> {
  // iPhone のスクショは広い色域（Display P3）で保存されている。ブラウザに色を変換させると
  // アイコンの色の見本（変換なしの値で作成）とずれるので、変換せずにそのままの値を使う
  const bmp = await createImageBitmap(file, { colorSpaceConversion: 'none' })
  const canvas = document.createElement('canvas')
  canvas.width = bmp.width
  canvas.height = bmp.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('画像を読み込めませんでした')
  ctx.drawImage(bmp, 0, 0)
  bmp.close()
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

function toCanvas(img: RgbaImage): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = img.width
  canvas.height = img.height
  canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0)
  return canvas
}

let enginePromise: Promise<OcrEngine> | null = null

/** 文字認識を準備する（初回だけ時間がかかる）。onStatus で進み具合を知らせる */
export function getBrowserOcr(onStatus?: (msg: string) => void): Promise<OcrEngine> {
  if (enginePromise) return enginePromise
  enginePromise = (async () => {
    onStatus?.('文字認識の準備中…（初回は数十秒かかることがあります）')
    const { createWorker, PSM } = await import('tesseract.js')
    const w = await createWorker('jpn', 1, { langPath: new URL('tessdata', document.baseURI).href })
    const engine: OcrEngine = {
      async findLines(img) {
        await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, tessedit_char_whitelist: '' })
        const { data } = await w.recognize(toCanvas(img), {}, { blocks: true })
        return (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => ({ text: l.text.trim(), bbox: l.bbox }))))
      },
      async readLine(img) {
        await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE, tessedit_char_whitelist: '' })
        return (await w.recognize(toCanvas(img))).data.text.trim()
      },
      async readDigits(img, wordMode) {
        await w.setParameters({
          tessedit_pageseg_mode: wordMode ? PSM.SINGLE_WORD : PSM.SINGLE_LINE,
          tessedit_char_whitelist: '0123456789',
        })
        return (await w.recognize(toCanvas(img))).data.text.trim()
      },
    }
    return engine
  })()
  enginePromise.catch(() => {
    enginePromise = null // 失敗したら次回やり直せるように
  })
  return enginePromise
}
