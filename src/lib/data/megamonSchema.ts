// data/megamons.json の形を定義し、読み込み時にチェックする
import { z } from 'zod'
import { DEFAULT_DEFENSE } from '../damage/damageConstants'
import { resolveMultiplier } from '../damage/resistance'
import type { AttackType, DamageTarget, Element9 } from '../damage/types'

export const ELEMENT_KEYS = ['mera', 'gira', 'io', 'hyado', 'bagi', 'dein', 'doruma', 'jibaria', 'zaba'] as const
export const ATTACK_TYPE_KEYS = ['slash', 'martial', 'spell', 'breath'] as const

export const ELEMENT_LABELS: Record<Element9, string> = {
  mera: 'メラ',
  gira: 'ギラ',
  io: 'イオ',
  hyado: 'ヒャド',
  bagi: 'バギ',
  dein: 'デイン',
  doruma: 'ドルマ',
  jibaria: 'ジバリア',
  zaba: 'ザバ',
}

export const ATTACK_TYPE_LABELS: Record<AttackType, string> = {
  slash: '斬撃',
  martial: '体技',
  spell: '呪文',
  breath: 'ブレス',
}

const resistSymbol = z.enum(['◎', '◯', '－', '△', '×', '無'], {
  error: '耐性記号は ◎ ◯ － △ × 無 のどれかにしてください',
})
const multiplier = z.number().min(0).max(5)

const elementResist = z.object({
  mera: resistSymbol,
  gira: resistSymbol,
  io: resistSymbol,
  hyado: resistSymbol,
  bagi: resistSymbol,
  dein: resistSymbol,
  doruma: resistSymbol,
  jibaria: resistSymbol,
  zaba: resistSymbol,
})
const attackTypeResist = z.object({
  slash: resistSymbol,
  martial: resistSymbol,
  spell: resistSymbol,
  breath: resistSymbol,
})

export const battleSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    /** 1戦目 or 2戦目 */
    battle: z.union([z.literal(1), z.literal(2)]),
    /** 系統（例: 悪魔系） */
    family: z.string().min(1),
    maxHp: z.number().int().positive(),
    /** 守備力。不明なら省略 → 既定値1500 */
    defense: z.number().nonnegative().optional(),
    /** 守備力が推定値かどうか（省略時は defense が無ければ true） */
    defenseEstimated: z.boolean().optional(),
    attackTypeResist,
    elementResist,
    /** 実測倍率（任意）。あれば記号より優先して計算に使う */
    attackTypeMultipliers: z.partialRecord(z.enum(ATTACK_TYPE_KEYS), multiplier).optional(),
    elementMultipliers: z.partialRecord(z.enum(ELEMENT_KEYS), multiplier).optional(),
  })
  .transform((b) => ({
    ...b,
    defense: b.defense ?? DEFAULT_DEFENSE,
    defenseEstimated: b.defenseEstimated ?? b.defense === undefined,
  }))

export const megamonSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  eventName: z.string(),
  sourceUrl: z.url(),
  /** YYYY-MM-DD */
  updatedAt: z.iso.date(),
  battles: z.array(battleSchema).min(1),
  /** 入力フォームで「値が不自然かも」と判定された項目（要確認）。無ければ省略 */
  needsReview: z.array(z.string()).optional(),
})

export const megamonFileSchema = z
  .object({ megamons: z.array(megamonSchema) })
  .superRefine((data, ctx) => {
    const ids = new Set<string>()
    data.megamons.forEach((m, i) => {
      if (ids.has(m.id)) ctx.addIssue({ code: 'custom', message: `メガモンのIDが重複しています: ${m.id}`, path: ['megamons', i, 'id'] })
      ids.add(m.id)
      const bIds = new Set<string>()
      m.battles.forEach((b, j) => {
        if (bIds.has(b.id))
          ctx.addIssue({ code: 'custom', message: `戦闘のIDが重複しています: ${b.id}`, path: ['megamons', i, 'battles', j, 'id'] })
        bIds.add(b.id)
      })
    })
  })

export type Megamon = z.infer<typeof megamonSchema>
export type Battle = z.infer<typeof battleSchema>
export type MegamonFile = z.infer<typeof megamonFileSchema>

/** JSONをチェックして読み込む。形が違えば、どこが違うかを書いたエラーを投げる */
export function parseMegamonFile(raw: unknown): MegamonFile {
  const result = megamonFileSchema.safeParse(raw)
  if (!result.success) {
    const detail = result.error.issues.map((i) => `・${i.path.join('.')}: ${i.message}`).join('\n')
    throw new Error(`data/megamons.json の形が正しくありません。\n${detail}`)
  }
  return result.data
}

/** 戦闘データ → 計算用の敵情報（倍率は数値に変換） */
export function toDamageTarget(battle: Battle): DamageTarget & { measured: boolean } {
  let measured = true
  const elementMultipliers = Object.fromEntries(
    ELEMENT_KEYS.map((k) => {
      const r = resolveMultiplier(battle.elementResist[k], battle.elementMultipliers?.[k])
      if (!r.measured) measured = false
      return [k, r.value]
    }),
  ) as Record<Element9, number>
  const attackTypeMultipliers = Object.fromEntries(
    ATTACK_TYPE_KEYS.map((k) => {
      const r = resolveMultiplier(battle.attackTypeResist[k], battle.attackTypeMultipliers?.[k])
      if (!r.measured) measured = false
      return [k, r.value]
    }),
  ) as Record<AttackType, number>
  return { maxHp: battle.maxHp, defense: battle.defense, elementMultipliers, attackTypeMultipliers, measured }
}

/** 選択肢に出す戦闘名（例: 1戦目：グラコス） */
export function battleLabel(b: Battle): string {
  return `${b.battle}戦目：${b.name}`
}
