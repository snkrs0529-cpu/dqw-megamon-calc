// 管理用入力フォームの中身（画面とは独立した計算部分）
//
// 攻略サイトのページを見ながら手で入力した値を、data/megamons.json と同じ形に組み立てる。
// ・足りない項目や形の間違い → 「エラー」（JSONは作らない）
// ・入ってはいるが不自然な値 → 「要確認」（JSONは作り、needsReview に一覧を入れる）

import { ATTACK_TYPE_KEYS, ATTACK_TYPE_LABELS, ELEMENT_KEYS, ELEMENT_LABELS, megamonSchema, type Megamon } from '../data/megamonSchema'
import { multiplierToSymbol } from '../damage/resistance'
import type { AttackType, Element9, ResistSymbol } from '../damage/types'

export const RESIST_SYMBOLS: ResistSymbol[] = ['◎', '◯', '－', '△', '×', '無']

/** 「値が不自然」とみなす目安 */
export const SANITY = {
  hpMin: 100_000,
  hpMax: 30_000_000,
  defenseMin: 500,
  defenseMax: 5_000,
  multiplierMax: 2,
} as const

export interface BattleForm {
  id: string
  name: string
  battle: 1 | 2
  family: string
  /** 入力途中も扱えるよう文字列で持つ（「1,000,000」「100万」も可） */
  maxHp: string
  defense: string
  attackTypeResist: Record<AttackType, ResistSymbol | ''>
  attackTypeMultipliers: Record<AttackType, string>
  elementResist: Record<Element9, ResistSymbol | ''>
  elementMultipliers: Record<Element9, string>
}

export interface MegamonForm {
  id: string
  name: string
  eventName: string
  sourceUrl: string
  updatedAt: string
  /** 2連戦（1戦目と2戦目がある）かどうか */
  twoBattles: boolean
  battles: BattleForm[]
}

export interface Issue {
  level: 'error' | 'warning'
  /** どこの項目か（例: 1戦目 グラコス・最大HP） */
  where: string
  message: string
}

export interface BuildResult {
  megamon: Megamon | null
  /** megamons.json に書く形（schema の既定値の補完などが入る前の、そのままの形） */
  json: Record<string, unknown> | null
  issues: Issue[]
}

const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

const emptyRecord = <K extends string, V>(keys: readonly K[], v: V) => Object.fromEntries(keys.map((k) => [k, v])) as Record<K, V>

export function emptyBattle(battle: 1 | 2 = 1): BattleForm {
  return {
    id: '',
    name: '',
    battle,
    family: '',
    maxHp: '',
    defense: '',
    attackTypeResist: emptyRecord(ATTACK_TYPE_KEYS, ''),
    attackTypeMultipliers: emptyRecord(ATTACK_TYPE_KEYS, ''),
    elementResist: emptyRecord(ELEMENT_KEYS, ''),
    elementMultipliers: emptyRecord(ELEMENT_KEYS, ''),
  }
}

export function emptyForm(today: string): MegamonForm {
  return { id: '', name: '', eventName: '', sourceUrl: '', updatedAt: today, twoBattles: false, battles: [emptyBattle(1)] }
}

/** 今日の日付（日本時間, YYYY-MM-DD） */
export function todayJst(now = new Date()): string {
  return new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10)
}

/**
 * 数値の入力を読む。「1,000,000」「１００００００」「100万」「1.2」に対応。
 * 空なら undefined、読めなければ NaN。
 */
export function parseNumberInput(text: string): number | undefined {
  const s = text
    .replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[,，\s]/g, '')
  if (s === '') return undefined
  const man = s.match(/^(\d+(?:\.\d+)?)万$/)
  if (man) return Math.round(Number(man[1]) * 10_000)
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN
  return Number(s)
}

/** 既存のメガモンデータをフォームの形に戻す（編集用） */
export function formFromMegamon(m: Record<string, unknown>): MegamonForm {
  const str = (v: unknown) => (v === undefined || v === null ? '' : String(v))
  const battles = (Array.isArray(m.battles) ? m.battles : []) as Record<string, unknown>[]
  return {
    id: str(m.id),
    name: str(m.name),
    eventName: str(m.eventName),
    sourceUrl: str(m.sourceUrl),
    updatedAt: str(m.updatedAt),
    twoBattles: battles.some((b) => b.battle === 2),
    battles: battles.map((b) => {
      const ar = (b.attackTypeResist ?? {}) as Record<string, ResistSymbol>
      const am = (b.attackTypeMultipliers ?? {}) as Record<string, number>
      const er = (b.elementResist ?? {}) as Record<string, ResistSymbol>
      const em = (b.elementMultipliers ?? {}) as Record<string, number>
      return {
        id: str(b.id),
        name: str(b.name),
        battle: b.battle === 2 ? 2 : 1,
        family: str(b.family),
        maxHp: str(b.maxHp),
        // 守備力が「推定」なら、空欄（＝既定値）として読み込む
        defense: b.defenseEstimated === true ? '' : str(b.defense),
        attackTypeResist: Object.fromEntries(ATTACK_TYPE_KEYS.map((k) => [k, ar[k] ?? ''])) as BattleForm['attackTypeResist'],
        attackTypeMultipliers: Object.fromEntries(ATTACK_TYPE_KEYS.map((k) => [k, str(am[k])])) as BattleForm['attackTypeMultipliers'],
        elementResist: Object.fromEntries(ELEMENT_KEYS.map((k) => [k, er[k] ?? ''])) as BattleForm['elementResist'],
        elementMultipliers: Object.fromEntries(ELEMENT_KEYS.map((k) => [k, str(em[k])])) as BattleForm['elementMultipliers'],
      }
    }),
  }
}

/** フォームの入力から、megamons.json に入れる1体分のデータを組み立てる */
export function buildMegamon(form: MegamonForm): BuildResult {
  const issues: Issue[] = []
  const err = (where: string, message: string) => issues.push({ level: 'error', where, message })
  const warn = (where: string, message: string) => issues.push({ level: 'warning', where, message })

  // --- メガモン全体 ---
  const id = form.id.trim()
  if (!id) err('メガモンID', '未入力です')
  else if (!ID_PATTERN.test(id)) err('メガモンID', '半角の小文字・数字・ハイフンだけで入力してください（例: mugen-no-maou-mudo）')
  if (!form.name.trim()) err('メガモン名', '未入力です')
  if (!form.eventName.trim()) warn('イベント名', '未入力です')

  const sourceUrl = form.sourceUrl.trim()
  if (!sourceUrl) err('出典URL', '未入力です')
  else if (!/^https?:\/\/[^\s]+$/.test(sourceUrl)) err('出典URL', 'URLの形になっていません')

  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.updatedAt) || Number.isNaN(Date.parse(form.updatedAt))) err('確認日', '日付を入力してください')

  // --- 戦闘ごと ---
  if (form.battles.length === 0) err('戦闘', '1つ以上必要です')
  const has1 = form.battles.some((b) => b.battle === 1)
  const has2 = form.battles.some((b) => b.battle === 2)
  if (form.battles.length > 0 && !has1) err('戦闘', '1戦目がありません')
  if (form.twoBattles && !has2) err('2連戦', '「2連戦」になっていますが、2戦目の相手がいません')
  if (!form.twoBattles && has2) err('2連戦', '2戦目の相手がいます。「2連戦」をオンにしてください')

  const battleIds = new Set<string>()
  const battles = form.battles.map((b, i) => {
    const label = `${b.battle}戦目 ${b.name.trim() || `(${i + 1}体目)`}`
    const bid = b.id.trim()
    if (!bid) err(`${label}・ID`, '未入力です')
    else if (!ID_PATTERN.test(bid)) err(`${label}・ID`, '半角の小文字・数字・ハイフンだけで入力してください（例: mudo）')
    else if (battleIds.has(bid)) err(`${label}・ID`, `「${bid}」が重複しています`)
    battleIds.add(bid)
    if (!b.name.trim()) err(`${label}・名前`, '未入力です')
    if (!b.family.trim()) err(`${label}・系統`, '未入力です')
    else if (!b.family.trim().endsWith('系')) warn(`${label}・系統`, `「${b.family.trim()}」は「〜系」で終わっていません`)

    const hp = parseNumberInput(b.maxHp)
    if (hp === undefined) err(`${label}・最大HP`, '未入力です')
    else if (Number.isNaN(hp) || !Number.isInteger(hp) || hp <= 0) err(`${label}・最大HP`, '正の整数で入力してください')
    else if (hp < SANITY.hpMin || hp > SANITY.hpMax)
      warn(`${label}・最大HP`, `${hp.toLocaleString()} はメガモンとしては不自然です（目安 ${SANITY.hpMin.toLocaleString()}〜${SANITY.hpMax.toLocaleString()}）`)

    const def = parseNumberInput(b.defense)
    if (def === undefined) warn(`${label}・守備力`, '未入力のため、既定値1500（推定）で計算されます')
    else if (Number.isNaN(def) || def < 0) err(`${label}・守備力`, '0以上の数で入力してください')
    else if (def < SANITY.defenseMin || def > SANITY.defenseMax)
      warn(`${label}・守備力`, `${def.toLocaleString()} は不自然です（目安 ${SANITY.defenseMin.toLocaleString()}〜${SANITY.defenseMax.toLocaleString()}）`)

    const resist = <K extends string>(
      keys: readonly K[],
      labels: Record<K, string>,
      symbols: Record<K, ResistSymbol | ''>,
      mults: Record<K, string>,
      kind: string,
    ) => {
      const outSym = {} as Record<K, ResistSymbol>
      const outMul = {} as Partial<Record<K, number>>
      for (const k of keys) {
        const where = `${label}・${kind}「${labels[k]}」`
        const m = parseNumberInput(mults[k])
        let sym: ResistSymbol | '' = symbols[k]
        if (m !== undefined) {
          if (Number.isNaN(m) || m < 0 || m > 5) {
            err(where, '倍率は 0〜5 の数で入力してください。％のまま入れていませんか？（120% → 1.2）')
            continue
          }
          if (m > SANITY.multiplierMax) warn(where, `倍率 ${m} は大きすぎます。打ち間違いではありませんか？`)
          outMul[k] = m
          const derived = multiplierToSymbol(m)
          if (!sym) sym = derived // 倍率だけ入れたら記号は自動で決める
          else if (sym !== derived) warn(where, `記号「${sym}」と倍率 ${m}（${derived} 相当）が食い違っています`)
        }
        if (sym === '') {
          err(where, '記号か倍率のどちらかを入力してください')
          continue
        }
        outSym[k] = sym
      }
      return { outSym, outMul }
    }
    const at = resist(ATTACK_TYPE_KEYS, ATTACK_TYPE_LABELS, b.attackTypeResist, b.attackTypeMultipliers, '攻撃の種類')
    const el = resist(ELEMENT_KEYS, ELEMENT_LABELS, b.elementResist, b.elementMultipliers, '属性')

    const json: Record<string, unknown> = { id: bid, name: b.name.trim(), battle: b.battle, family: b.family.trim(), maxHp: hp }
    if (def !== undefined && !Number.isNaN(def)) {
      json.defense = def
      json.defenseEstimated = false
    }
    json.attackTypeResist = at.outSym
    if (Object.keys(at.outMul).length > 0) json.attackTypeMultipliers = at.outMul
    json.elementResist = el.outSym
    if (Object.keys(el.outMul).length > 0) json.elementMultipliers = el.outMul
    return json
  })

  if (issues.some((i) => i.level === 'error')) return { megamon: null, json: null, issues }

  const json: Record<string, unknown> = {
    id,
    name: form.name.trim(),
    eventName: form.eventName.trim(),
    sourceUrl,
    updatedAt: form.updatedAt,
    battles,
  }
  const warnings = issues.filter((i) => i.level === 'warning')
  if (warnings.length > 0) json.needsReview = warnings.map((w) => `${w.where}: ${w.message}`)

  // 最後に、アプリが読み込むときと同じチェックにかける（ここで落ちたらフォーム側の不具合）
  const checked = megamonSchema.safeParse(json)
  if (!checked.success) {
    for (const i of checked.error.issues) err(i.path.join('.'), i.message)
    return { megamon: null, json: null, issues }
  }
  return { megamon: checked.data, json, issues }
}

/**
 * megamons.json 全体に1体分を入れた新しい中身を返す。
 * 同じ id があれば置き換え、無ければ末尾に追加する。
 */
export function mergeIntoFile(file: unknown, megamon: Record<string, unknown>): { file: { megamons: unknown[] }; replaced: boolean } {
  const list = (file as { megamons?: unknown[] })?.megamons ?? []
  const idx = list.findIndex((m) => (m as { id?: unknown })?.id === megamon.id)
  const megamons = [...list]
  if (idx >= 0) megamons[idx] = megamon
  else megamons.push(megamon)
  return { file: { ...(file as object), megamons }, replaced: idx >= 0 }
}

/** スクショの読み取り結果（必要な部分だけ） */
export interface ScreenshotValues {
  name?: string
  family?: string
  maxHp?: number
  defense?: number
  attackTypeMultipliers: Partial<Record<AttackType, number>>
  elementMultipliers: Partial<Record<Element9, number>>
}

/**
 * スクショから読んだ値を、相手1体分の入力欄に入れる。
 * 読めた項目だけを上書きし、倍率を入れた耐性は記号を空にする（倍率から自動で決まるため）。
 */
export function applyScreenshot(b: BattleForm, r: ScreenshotValues): BattleForm {
  const next: BattleForm = {
    ...b,
    attackTypeResist: { ...b.attackTypeResist },
    attackTypeMultipliers: { ...b.attackTypeMultipliers },
    elementResist: { ...b.elementResist },
    elementMultipliers: { ...b.elementMultipliers },
  }
  if (r.name) next.name = r.name
  if (r.family) next.family = r.family
  if (r.maxHp !== undefined) next.maxHp = String(r.maxHp)
  if (r.defense !== undefined) next.defense = String(r.defense)
  for (const k of ATTACK_TYPE_KEYS) {
    const v = r.attackTypeMultipliers[k]
    if (v === undefined) continue
    next.attackTypeMultipliers[k] = String(v)
    next.attackTypeResist[k] = ''
  }
  for (const k of ELEMENT_KEYS) {
    const v = r.elementMultipliers[k]
    if (v === undefined) continue
    next.elementMultipliers[k] = String(v)
    next.elementResist[k] = ''
  }
  return next
}
