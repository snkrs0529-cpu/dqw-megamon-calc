// data/overrides.json（手で直した値）を data/megamons.json に重ねる
//
// 形:
// {
//   "overrides": {
//     "<メガモンのid>": {
//       "eventName": "…",                 ← メガモン全体の項目（必要なものだけ）
//       "battles": {
//         "<戦闘のid>": { "maxHp": 1200000, "elementResist": { "mera": "△" } }  ← 戦闘の項目（必要なものだけ）
//       }
//     }
//   }
// }
//
// ・書いた項目だけが置き換わる（耐性や倍率は、書いた属性だけが置き換わる）
// ・megamons.json に無い id を書くと、打ち間違いに気づけるようエラーにする

import { z } from 'zod'

const megamonOverrideSchema = z
  .object({
    battles: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
  })
  .catchall(z.unknown())

export const overridesFileSchema = z
  .object({
    overrides: z.record(z.string(), megamonOverrideSchema),
  })
  .catchall(z.unknown())

export type OverridesFile = z.infer<typeof overridesFileSchema>

type Json = Record<string, unknown>

function isPlainObject(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** オブジェクト同士は中まで重ね、それ以外（数値・文字・配列）は丸ごと置き換える */
function overlay(base: unknown, patch: unknown): unknown {
  if (!isPlainObject(base) || !isPlainObject(patch)) return structuredClone(patch)
  const out: Json = { ...base }
  for (const [k, v] of Object.entries(patch)) out[k] = overlay(base[k], v)
  return out
}

/**
 * megamons.json（チェック前の生データ）に overrides を重ねた新しいデータを返す。
 * 元のデータは書き換えない。id の打ち間違いなどがあればエラーを投げる。
 */
export function applyOverrides(rawMegamons: unknown, rawOverrides: unknown): unknown {
  const parsed = overridesFileSchema.safeParse(rawOverrides)
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => `・${i.path.join('.')}: ${i.message}`).join('\n')
    throw new Error(`data/overrides.json の形が正しくありません。\n${detail}`)
  }
  if (!isPlainObject(rawMegamons) || !Array.isArray(rawMegamons.megamons)) return rawMegamons

  const errors: string[] = []
  const megamons = rawMegamons.megamons.map((m: unknown) => structuredClone(m))
  for (const [megamonId, ov] of Object.entries(parsed.data.overrides)) {
    const target = megamons.find((m: unknown) => isPlainObject(m) && m.id === megamonId) as Json | undefined
    if (!target) {
      errors.push(`・メガモンのid「${megamonId}」が data/megamons.json にありません`)
      continue
    }
    const { battles: battleOverrides, ...megamonFields } = ov
    if ('id' in megamonFields) errors.push(`・${megamonId}: id は overrides では変えられません`)
    Object.assign(target, overlay(target, megamonFields))

    for (const [battleId, bov] of Object.entries(battleOverrides ?? {})) {
      const battles = Array.isArray(target.battles) ? target.battles : []
      const idx = battles.findIndex((b: unknown) => isPlainObject(b) && b.id === battleId)
      if (idx < 0) {
        errors.push(`・${megamonId}: 戦闘のid「${battleId}」がありません`)
        continue
      }
      if ('id' in bov) errors.push(`・${megamonId}.${battleId}: id は overrides では変えられません`)
      battles[idx] = overlay(battles[idx], bov)
    }
  }
  if (errors.length > 0) throw new Error(`data/overrides.json に問題があります。\n${errors.join('\n')}`)
  return { ...rawMegamons, megamons }
}
