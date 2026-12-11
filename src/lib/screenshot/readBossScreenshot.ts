// 攻略サイト（みんドラ）のボス情報の画面を、ユーザーが自分で撮ったスクショから読み取る
//
// 読み取る場所（暗い背景の枠の中）:
//   左上 … 名前 / その下に系統
//   左下 … 「HP 1400000」「守備力 2320」
//   右側 … アイコン＋「116%」の並び。右の列が9属性、左の列が攻撃の種類（斬撃・体技・呪文・ブレス）
//          ※ ％の高い順に並び替わるので、どのアイコンかは色で見分ける
//
// 文字認識そのもの（Tesseract）は外から渡す（ブラウザとテストで差し替えられるように）。

import type { AttackType, Element9 } from '../damage/types'
import { ATTACK_TYPE_LABELS, ELEMENT_LABELS } from '../data/megamonSchema'
import { assignLabels, colorFeature, crop, findBossCard, scaleUp, whiteTextToBlack, type Rect, type RgbaImage } from './image'
import { ATTACK_ICON_REFS, ELEMENT_ICON_REFS, ICON_MATCH_WARN, ICON_OFFSET, ICON_SIZE } from './iconRefs'

export interface OcrLine {
  text: string
  bbox: { x0: number; y0: number; x1: number; y1: number }
}

/** 文字認識の部品。画像はどれも「白地に黒い文字」 */
export interface OcrEngine {
  /** 画像の中の文字を行ごとに探す（場所付き） */
  findLines(img: RgbaImage): Promise<OcrLine[]>
  /** 1行の文字を読む */
  readLine(img: RgbaImage): Promise<string>
  /** 数字だけの1行を読む（wordMode=true なら「1語」として読む。1行で読めなかったときの予備） */
  readDigits(img: RgbaImage, wordMode?: boolean): Promise<string>
}

export interface BossReading {
  name?: string
  family?: string
  maxHp?: number
  defense?: number
  attackTypeMultipliers: Partial<Record<AttackType, number>>
  elementMultipliers: Partial<Record<Element9, number>>
  /** 読み取れなかった・自信がないもの（画面に出して確認してもらう） */
  notes: string[]
  /** アイコンの色の特徴（見本の作り直し用。上から順） */
  icons: { column: 'element' | 'attack'; value: number | undefined; feature: number[] }[]
}

export class ScreenshotReadError extends Error {}

/** ドラクエウォークの系統の一覧（読み間違いを近いものに直すのに使う） */
export const KNOWN_FAMILIES = [
  'スライム系', 'けもの系', 'ドラゴン系', '虫系', '鳥系', '植物系', '物質系', 'マシン系',
  'ゾンビ系', '悪魔系', 'エレメント系', '怪人系', '水系', '？？？？系',
]

function editDistance(a: string, b: string): number {
  const A = [...a]
  const B = [...b]
  const dp = Array.from({ length: A.length + 1 }, (_, i) => [i, ...new Array(B.length).fill(0)])
  for (let j = 1; j <= B.length; j++) dp[0][j] = j
  for (let i = 1; i <= A.length; i++)
    for (let j = 1; j <= B.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1))
  return dp[A.length][B.length]
}

/** 形が似ていて読み間違えやすい字 */
const CONFUSABLE: Record<string, string> = { 島: '鳥', 烏: '鳥', 夫: '悪' }

/**
 * 読んだ系統を、一覧のいちばん近いものに直す（1文字違いまで）。
 * 同じくらい近い候補が2つ以上あるときは、決めずに undefined を返す。
 */
export function snapFamily(read: string): string | undefined {
  const t = [...read.replace(/\?/g, '？')].map((c) => CONFUSABLE[c] ?? c).join('')
  if (KNOWN_FAMILIES.includes(t)) return t
  const scored = KNOWN_FAMILIES.map((f) => [f, editDistance(t, f)] as const).sort((x, y) => x[1] - y[1])
  if (scored[0][1] > 1) return undefined
  if (scored[1] && scored[1][1] === scored[0][1]) return undefined
  return scored[0][0]
}

// ---------------------------------------------------------------------------
// 白黒画像の「文字のかたまり」を左から順に探す

interface Segment {
  x0: number
  x1: number
}

function inkColumns(b: RgbaImage): Segment[] {
  const segs: Segment[] = []
  let start = -1
  for (let x = 0; x <= b.width; x++) {
    let ink = false
    if (x < b.width) {
      for (let y = 0; y < b.height; y++) {
        if (b.data[(y * b.width + x) * 4] === 0) {
          ink = true
          break
        }
      }
    }
    if (ink && start < 0) start = x
    if (!ink && start >= 0) {
      segs.push({ x0: start, x1: x })
      start = -1
    }
  }
  return segs
}

/** すき間が gap より広いところで区切る */
function splitByGap(segs: Segment[], gap: number): Segment[][] {
  const groups: Segment[][] = []
  for (const s of segs) {
    const last = groups[groups.length - 1]
    if (last && s.x0 - last[last.length - 1].x1 <= gap) last.push(s)
    else groups.push([s])
  }
  return groups
}

const toNumber = (s: string) => {
  const t = s.replace(/[Oo]/g, '0').replace(/[lI|]/g, '1').replace(/\D/g, '')
  return t === '' ? undefined : Number(t)
}

// ---------------------------------------------------------------------------

interface PercentItem {
  value: number | undefined
  /** ％記号の右端（列を分けるのに使う） */
  right: number
  /** 行の上下の中心と文字の高さ */
  cy: number
  h: number
}

export async function readBossScreenshot(img: RgbaImage, ocr: OcrEngine): Promise<BossReading> {
  const card = findBossCard(img)
  if (!card) throw new ScreenshotReadError('ボスの情報の枠（暗い背景の部分）が見つかりませんでした。ボスの画像・HP・耐性の％がすべて入るように撮ってください。')

  const color = crop(img, card)
  const bw = whiteTextToBlack(color)
  const lines = await ocr.findLines(bw)
  const notes: string[] = []
  const reading: BossReading = { attackTypeMultipliers: {}, elementMultipliers: {}, notes, icons: [] }

  const W = bw.width
  const H = bw.height
  const box = (l: OcrLine): Rect => ({ x: l.bbox.x0, y: l.bbox.y0, w: l.bbox.x1 - l.bbox.x0, h: l.bbox.y1 - l.bbox.y0 })
  const padded = (r: Rect, p: number): Rect => ({ x: r.x - p, y: r.y - p, w: r.w + 2 * p, h: r.h + 2 * p })

  // --- 名前と系統（左上） ---
  const nameLine = lines
    .filter((l) => l.bbox.x0 < W * 0.3 && l.bbox.y1 < H * 0.2 && l.text.trim() !== '')
    .sort((a, b) => a.bbox.y0 - b.bbox.y0)[0]
  if (nameLine) {
    const r = box(nameLine)
    // 「幻界の諸侯(グラコス)」のようにカッコ付きなら、カッコの中を相手の名前にする
    const full = nameLine.text.replace(/\s+/g, '')
    const inner = full.match(/[(（]([^()（）]+)[)）]?$/)
    reading.name = inner ? inner[1] : full
    // 系統は名前のすぐ下の行。最初の文字探しで見つかっていればそれを使い、なければその場所を読み直す
    const famLine = lines.find(
      (l) => l !== nameLine && l.bbox.x0 < W * 0.15 && l.bbox.y0 >= r.y + r.h * 0.5 && l.bbox.y0 < r.y + r.h * 2 && !/\d/.test(l.text),
    )
    // 系統の候補：最初の文字探しの結果 → その行を拡大して読み直し → 名前のすぐ下を拡大して読み直し
    const readFamAt = async (rect: Rect) => (await ocr.readLine(scaleUp(crop(bw, rect), 2))).replace(/\s+/g, '')
    const below: Rect = { x: Math.max(0, r.x - 10), y: r.y + r.h + 4, w: W * 0.3, h: r.h * 1.4 }
    const tries: (() => Promise<string>)[] = [
      async () => (famLine ? famLine.text.replace(/\s+/g, '') : ''),
      async () => (famLine ? readFamAt(padded(box(famLine), 6)) : ''),
      () => readFamAt(below),
    ]
    let fam = ''
    for (const t of tries) {
      const v = await t()
      if (!fam && v) fam = v // どれも系統として読めなければ、最初に読めたものを見せる
      if (snapFamily(v)) {
        fam = v
        break
      }
    }
    const snapped = snapFamily(fam)
    if (snapped) {
      reading.family = snapped
      if (snapped !== fam.replace(/\?/g, '？')) notes.push(`系統は「${fam}」と読めたので「${snapped}」にしました。確認してください`)
    } else {
      if (fam) reading.family = fam
      notes.push(`系統を「${fam || '（読めず）'}」と読みました。確認してください`)
    }
  } else notes.push('名前と系統を読み取れませんでした')

  // --- HP と 守備力（左下） ---
  const readNumberAfterLabel = async (l: OcrLine) => {
    const r = padded(box(l), 6)
    const part = crop(bw, r)
    const groups = splitByGap(inkColumns(part), r.h * 0.35)
    // ラベル（HP・守備力）と数字の間のすき間で区切り、右側を数字として読む
    const digits = groups.length > 1 ? groups[groups.length - 1] : groups[0]
    if (!digits) return undefined
    const x0 = digits[0].x0
    const num = await ocr.readDigits(scaleUp(crop(part, { x: x0 - 3, y: 0, w: part.width - x0 + 3, h: part.height }), 2))
    return toNumber(num) ?? toNumber(l.text)
  }
  const leftLines = lines.filter((l) => l.bbox.x0 < W * 0.3 && l.bbox.y0 > H * 0.5)
  const hpLine = leftLines.find((l) => /H\s*[PpＰ]/.test(l.text))
  const defLine = leftLines.find((l) => /守|備/.test(l.text)) ?? (hpLine ? leftLines.find((l) => l.bbox.y0 > hpLine.bbox.y1 && /\d/.test(l.text)) : undefined)
  if (hpLine) reading.maxHp = await readNumberAfterLabel(hpLine)
  if (!reading.maxHp) notes.push('HPを読み取れませんでした')
  if (defLine) reading.defense = await readNumberAfterLabel(defLine)
  if (!reading.defense) notes.push('守備力を読み取れませんでした')

  // --- 耐性の％（右側） ---
  const items: PercentItem[] = []
  for (const l of lines) {
    if (l.bbox.x1 < W * 0.5 || l.bbox.y0 < H * 0.2) continue
    const r = padded(box(l), 6)
    const part = crop(bw, r)
    const h = box(l).h
    // 1行に左右の列が混ざっていても分けられるよう、広いすき間で区切る
    for (const g of splitByGap(inkColumns(part), h * 0.9)) {
      // アイコンのかけらなど、細すぎるものは捨てる
      const glyphs = g.filter((s) => s.x1 - s.x0 >= h * 0.3)
      if (glyphs.length < 2) continue
      const pct = glyphs[glyphs.length - 1] // いちばん右は ％ 記号
      const digitGlyphs = glyphs.slice(0, -1)
      const x0 = digitGlyphs[0].x0
      const numImg = scaleUp(crop(part, { x: x0 - 3, y: 0, w: pct.x0 - x0 + 4, h: part.height }), 2)
      let text = await ocr.readDigits(numImg)
      // 「0」が1文字だけのときなど、1行としては読めないことがある
      if (text.trim() === '') text = await ocr.readDigits(numImg, true)
      const value = toNumber(text)
      items.push({ value, right: r.x + pct.x1, cy: r.y + r.h / 2, h })
    }
  }
  if (items.length === 0) {
    notes.push('耐性の％を読み取れませんでした')
    return reading
  }

  // 文字の高さがほかと極端に違うもの（アイコンやボスの絵の模様などの誤検出）を捨てる
  const medH = [...items].sort((a, b) => a.h - b.h)[Math.floor(items.length / 2)].h
  // （数字が読めたものは、ボスの絵の武器などが重なって行が高く見えるだけのことがあるので、上限は見ない）
  const valid = items.filter((i) => i.h >= medH * 0.6 && (i.value !== undefined || i.h <= medH * 1.6))
  // 右端の位置で、右の列（属性）と左の列（攻撃の種類）に分ける
  const maxRight = Math.max(...valid.map((i) => i.right))
  const elementItems = valid.filter((i) => i.right > maxRight - medH * 2).sort((a, b) => a.cy - b.cy)
  const attackItems = valid.filter((i) => i.right <= maxRight - medH * 2).sort((a, b) => a.cy - b.cy)

  const classify = <L extends string>(list: PercentItem[], refs: Record<L, number[]>, out: Partial<Record<L, number>>, kind: string, labelOf: (k: L) => string) => {
    const expected = Object.keys(refs).length
    if (list.length !== expected) notes.push(`${kind}の％が${list.length}個見つかりました（本来は${expected}個）。抜けがないか確認してください`)
    const use = list.slice(0, expected)
    if (use.length === 0) return
    // アイコンは、列の右端（％の右端）から一定の距離だけ左にある。距離は文字の高さに比例する。
    // 列ごとに同じ位置を使う（行ごとの文字の高さは「1」の有無などで少しぶれるため）
    const colRight = Math.max(...use.map((i) => i.right))
    const size = ICON_SIZE * medH
    const feats = use.map((i) => colorFeature(crop(color, { x: colRight - ICON_OFFSET * medH - size / 2, y: i.cy - size / 2, w: size, h: size })))
    use.forEach((item, n) => reading.icons.push({ column: refs === (ELEMENT_ICON_REFS as unknown) ? 'element' : 'attack', value: item.value, feature: feats[n] }))
    const { labels, cost } = assignLabels(feats, refs)
    use.forEach((item, n) => {
      const k = labels[n]
      if (item.value === undefined) notes.push(`${labelOf(k)}の％を読み取れませんでした`)
      else out[k] = item.value / 100
      if (cost[n] > ICON_MATCH_WARN) notes.push(`${labelOf(k)}のアイコンの判別に自信がありません（${item.value ?? '?'}%）`)
    })
  }
  classify(elementItems, ELEMENT_ICON_REFS, reading.elementMultipliers, '属性', (k) => ELEMENT_LABELS[k])
  classify(attackItems, ATTACK_ICON_REFS, reading.attackTypeMultipliers, '攻撃の種類', (k) => ATTACK_TYPE_LABELS[k])
  return reading
}
