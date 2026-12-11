import { describe, expect, it } from 'vitest'
import { assignLabels, colorFeature, crop, findBossCard, scaleUp, whiteTextToBlack, type RgbaImage } from './image'
import { snapFamily } from './readBossScreenshot'

/** 単色で塗った画像を作り、rect の部分だけ別の色で塗る */
function makeImage(w: number, h: number, bg: number[], rects: { x: number; y: number; w: number; h: number; c: number[] }[] = []): RgbaImage {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const r = rects.find((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h)
      const c = r ? r.c : bg
      data.set([c[0], c[1], c[2], 255], (y * w + x) * 4)
    }
  return { width: w, height: h, data }
}

describe('findBossCard', () => {
  it('白いページの中の暗い枠を見つける', () => {
    const img = makeImage(200, 400, [255, 255, 255], [{ x: 10, y: 150, w: 180, h: 120, c: [30, 20, 60] }])
    expect(findBossCard(img)).toEqual({ x: 10, y: 150, w: 180, h: 120 })
  })
  it('暗い枠が無ければ null', () => {
    expect(findBossCard(makeImage(200, 400, [255, 255, 255]))).toBeNull()
  })
})

describe('画像の加工', () => {
  it('白い文字だけ黒にする', () => {
    const img = makeImage(3, 1, [30, 20, 60], [
      { x: 1, y: 0, w: 1, h: 1, c: [250, 250, 245] }, // 白
      { x: 2, y: 0, w: 1, h: 1, c: [250, 200, 40] }, // 黄色（文字ではない）
    ])
    const out = whiteTextToBlack(img)
    expect([out.data[0], out.data[4], out.data[8]]).toEqual([255, 0, 255])
  })
  it('切り出しと拡大', () => {
    const img = makeImage(10, 10, [0, 0, 0], [{ x: 2, y: 3, w: 1, h: 1, c: [255, 0, 0] }])
    const c = crop(img, { x: 2, y: 3, w: 2, h: 2 })
    expect([c.width, c.height, c.data[0]]).toEqual([2, 2, 255])
    const s = scaleUp(c, 3)
    expect([s.width, s.height, s.data[0], s.data[(2 * 6 + 2) * 4]]).toEqual([6, 6, 255, 255])
  })
})

describe('アイコンの色の判別', () => {
  const red = colorFeature(makeImage(8, 8, [10, 10, 10], [{ x: 2, y: 2, w: 4, h: 4, c: [230, 40, 30] }]))
  const green = colorFeature(makeImage(8, 8, [10, 10, 10], [{ x: 2, y: 2, w: 4, h: 4, c: [60, 200, 90] }]))
  const blue = colorFeature(makeImage(8, 8, [10, 10, 10], [{ x: 2, y: 2, w: 4, h: 4, c: [60, 120, 240] }]))

  it('同じものが重ならないように、いちばん近い組み合わせを選ぶ', () => {
    const refs = { mera: red, bagi: green, hyado: blue }
    expect(assignLabels([blue, red, green], refs).labels).toEqual(['hyado', 'mera', 'bagi'])
  })
  it('見本より少ない数でも選べる', () => {
    expect(assignLabels([green], { mera: red, bagi: green, hyado: blue }).labels).toEqual(['bagi'])
  })
  it('暗い背景は色の特徴に入らない', () => {
    const onPurple = colorFeature(makeImage(8, 8, [40, 20, 70], [{ x: 2, y: 2, w: 4, h: 4, c: [230, 40, 30] }]))
    expect(onPurple).toEqual(red)
  })
})

describe('snapFamily', () => {
  it('一覧にある系統はそのまま', () => {
    expect(snapFamily('悪魔系')).toBe('悪魔系')
  })
  it('1文字の読み間違いは近い系統に直す', () => {
    expect(snapFamily('夫魔系')).toBe('悪魔系')
    expect(snapFamily('??？？系')).toBe('？？？？系')
  })
  it('似た字の読み間違い（島→鳥）は直し、候補が複数あるときは決めない', () => {
    expect(snapFamily('島系')).toBe('鳥系')
    expect(snapFamily('亀系')).toBeUndefined() // 鳥系・虫系・水系… どれとも1文字違い
  })
  it('離れすぎていれば直さない', () => {
    expect(snapFamily('あいうえ')).toBeUndefined()
  })
})
