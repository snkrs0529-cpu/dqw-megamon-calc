// スクショ読み取り用の画像処理（ブラウザにもNode.jsにも依存しない純粋な関数）

/** RGBA の画像（ブラウザの ImageData と同じ形） */
export interface RgbaImage {
  width: number
  height: number
  data: Uint8ClampedArray | Uint8Array
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

const lum = (d: RgbaImage['data'], i: number) => (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000

/** 連続して条件を満たす区間のうち、いちばん長いもの */
function longestRun(values: number[], test: (v: number) => boolean): [number, number] | null {
  let best: [number, number] | null = null
  let start = -1
  for (let i = 0; i <= values.length; i++) {
    const ok = i < values.length && test(values[i])
    if (ok && start < 0) start = i
    if (!ok && start >= 0) {
      if (!best || i - start > best[1] - best[0]) best = [start, i]
      start = -1
    }
  }
  return best
}

/**
 * ボスの情報が載っている「暗い背景の枠」を探す。
 * 行ごと・列ごとに暗い画素の割合を数え、いちばん長く暗い部分を枠とみなす。
 */
export function findBossCard(img: RgbaImage): Rect | null {
  const { width: w, height: h, data } = img
  const isDark = (x: number, y: number) => lum(data, (y * w + x) * 4) < 110

  const x0 = Math.floor(w / 4)
  const x1 = Math.floor((w * 3) / 4)
  const rowRatio: number[] = []
  for (let y = 0; y < h; y++) {
    let n = 0
    for (let x = x0; x < x1; x += 2) if (isDark(x, y)) n++
    rowRatio.push(n / ((x1 - x0) / 2))
  }
  const rows = longestRun(rowRatio, (v) => v > 0.6)
  if (!rows || rows[1] - rows[0] < h * 0.12) return null

  const colRatio: number[] = []
  for (let x = 0; x < w; x++) {
    let n = 0
    for (let y = rows[0]; y < rows[1]; y += 2) if (isDark(x, y)) n++
    colRatio.push(n / ((rows[1] - rows[0]) / 2))
  }
  const cols = longestRun(colRatio, (v) => v > 0.5)
  if (!cols || cols[1] - cols[0] < w * 0.5) return null
  return { x: cols[0], y: rows[0], w: cols[1] - cols[0], h: rows[1] - rows[0] }
}

/** 画像の一部を切り出す */
export function crop(img: RgbaImage, r: Rect): RgbaImage {
  const x = Math.max(0, Math.round(r.x))
  const y = Math.max(0, Math.round(r.y))
  const w = Math.max(1, Math.min(img.width - x, Math.round(r.w)))
  const h = Math.max(1, Math.min(img.height - y, Math.round(r.h)))
  const out = new Uint8ClampedArray(w * h * 4)
  for (let row = 0; row < h; row++) {
    const src = ((y + row) * img.width + x) * 4
    out.set(img.data.subarray(src, src + w * 4), row * w * 4)
  }
  return { width: w, height: h, data: out }
}

/**
 * 白い文字だけを黒、それ以外を白にする（文字認識しやすくするため）。
 * 明るくて色の薄い画素＝白い文字とみなす。
 */
export function whiteTextToBlack(img: RgbaImage): RgbaImage {
  const out = new Uint8ClampedArray(img.width * img.height * 4)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const max = Math.max(d[i], d[i + 1], d[i + 2])
    const min = Math.min(d[i], d[i + 1], d[i + 2])
    const text = min > 185 && max - min < 45
    const v = text ? 0 : 255
    out[i] = out[i + 1] = out[i + 2] = v
    out[i + 3] = 255
  }
  return { width: img.width, height: img.height, data: out }
}

/** 画像を整数倍に拡大する（小さい文字の認識精度を上げるため） */
export function scaleUp(img: RgbaImage, k: number): RgbaImage {
  if (k <= 1) return img
  const w = img.width * k
  const h = img.height * k
  const out = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    const sy = Math.floor(y / k)
    for (let x = 0; x < w; x++) {
      const s = (sy * img.width + Math.floor(x / k)) * 4
      const t = (y * w + x) * 4
      out[t] = img.data[s]
      out[t + 1] = img.data[s + 1]
      out[t + 2] = img.data[s + 2]
      out[t + 3] = 255
    }
  }
  return { width: w, height: h, data: out }
}

/** 色相の区分数（ほかに「彩度の低い画素」の区分が1つ付く） */
export const HUE_BINS = 24

/**
 * アイコンの色の特徴。
 * 鮮やかな画素の色相の分布（隣の区分にも少し配って、わずかな色ずれに強くする）
 * ＋ 色の薄い画素の割合 ＋ 平均の彩度・明るさ。暗い背景の画素は数えない。
 */
export function colorFeature(img: RgbaImage): number[] {
  const hist = new Array(HUE_BINS + 1).fill(0)
  let total = 0
  let colored = 0
  let satSum = 0
  let valSum = 0
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255
    const g = d[i + 1] / 255
    const b = d[i + 2] / 255
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    if (max < 0.35) continue // 暗い背景は無視
    const sat = (max - min) / max
    total++
    if (sat < 0.25) {
      hist[HUE_BINS]++
      continue
    }
    colored++
    satSum += sat
    valSum += max
    let hue: number
    if (max === r) hue = ((g - b) / (max - min) + 6) % 6
    else if (max === g) hue = (b - r) / (max - min) + 2
    else hue = (r - g) / (max - min) + 4
    const pos = (hue / 6) * HUE_BINS
    const bin = Math.floor(pos) % HUE_BINS
    hist[bin] += 0.6
    hist[(bin + 1) % HUE_BINS] += 0.2
    hist[(bin + HUE_BINS - 1) % HUE_BINS] += 0.2
  }
  if (total === 0) return [...hist, 0, 0]
  return [...hist.map((v) => v / total), colored ? satSum / colored : 0, colored ? valSum / colored : 0]
}

export function featureDistance(a: number[], b: number[]): number {
  let s = 0
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - (b[i] ?? 0))
  return s
}

/**
 * アイコンとラベルの組み合わせを、全体の色の違いが最小になるように決める（重複なし）。
 * 9個までなら全通り試しても一瞬で終わる。
 */
export function assignLabels<L extends string>(features: number[][], refs: Record<L, number[]>): { labels: L[]; cost: number[] } {
  const keys = Object.keys(refs) as L[]
  const n = features.length
  const cost = features.map((f) => keys.map((k) => featureDistance(f, refs[k])))
  let best: number[] = []
  let bestSum = Infinity
  const used = new Array(keys.length).fill(false)
  const cur: number[] = []
  const rec = (i: number, sum: number) => {
    if (sum >= bestSum) return
    if (i === n) {
      bestSum = sum
      best = [...cur]
      return
    }
    for (let j = 0; j < keys.length; j++) {
      if (used[j]) continue
      used[j] = true
      cur.push(j)
      rec(i + 1, sum + cost[i][j])
      cur.pop()
      used[j] = false
    }
  }
  rec(0, 0)
  return { labels: best.map((j) => keys[j]), cost: best.map((j, i) => cost[i][j]) }
}
