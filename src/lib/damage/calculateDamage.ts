// ダメージ計算の本体。画面やデータ読み込みに依存しない「純粋な関数」だけを置く。
import * as C from './damageConstants'
import type { DamageInput, DamageResult, DamageTarget } from './types'

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const pct = (v: number) => 1 + (Number.isFinite(v) ? v : 0) / 100

/** 物理（斬撃・体技）の基礎ダメージ（乱数を除く中央値）。0未満は0にする */
export function physicalBaseDamage(attackPower: number, defense: number): number {
  const base = attackPower * C.PHYSICAL_ATTACK_COEF - defense * C.PHYSICAL_DEFENSE_COEF
  return Math.max(0, base)
}

/** 物理の乱数幅（±この値） */
export function physicalRandomWidth(base: number): number {
  if (base <= 0) return 0
  return Math.floor(base / C.PHYSICAL_RANDOM_DIVISOR + C.PHYSICAL_RANDOM_ADD)
}

/** 呪文・ブレスの基礎ダメージ範囲 */
export function magicBaseRange(basePower: number): { min: number; max: number } {
  const p = Math.max(0, basePower)
  return { min: p * (1 - C.MAGIC_RANDOM_RATE), max: p * (1 + C.MAGIC_RANDOM_RATE) }
}

/** バフ段階を反映した攻撃力 */
export function buffedAttack(attackPower: number, stage: number): number {
  const s = clamp(Math.trunc(stage), C.ATTACK_STAGE_MIN, C.ATTACK_STAGE_MAX)
  return attackPower * (1 + C.ATTACK_PER_STAGE * s)
}

/** 守備力ダウンを反映した敵の守備力 */
export function debuffedDefense(defense: number, stage: number): number {
  const s = clamp(Math.trunc(stage), 0, C.DEFENSE_DOWN_STAGE_MAX)
  return defense * Math.max(0, 1 - C.DEFENSE_DOWN_PER_STAGE * s)
}

/** 属性耐性ダウンを反映した属性倍率 */
export function elementMultiplierWithDown(base: number, specificStage: number, allStage: number): number {
  const s1 = clamp(Math.trunc(specificStage), 0, C.ELEMENT_RESIST_DOWN_STAGE_MAX)
  const s2 = clamp(Math.trunc(allStage), 0, C.ALL_ELEMENT_RESIST_DOWN_STAGE_MAX)
  const down = C.ELEMENT_RESIST_DOWN_PER_STAGE * s1 + C.ALL_ELEMENT_RESIST_DOWN_PER_STAGE * s2
  return base * (1 + down)
}

/** 補正の配列を1つの倍率にまとめる */
function combine(factors: number[]): number {
  if (C.COMBINE_BETWEEN_GROUPS === 'add') {
    return 1 + factors.reduce((sum, f) => sum + (f - 1), 0)
  }
  return factors.reduce((p, f) => p * f, 1)
}

/** 撃破に必要な回数 */
export function hitsToKill(maxHp: number, damage: number): number {
  if (damage <= 0) return Infinity
  return Math.ceil(maxHp / damage)
}

/** メインの計算 */
export function calculateDamage(input: DamageInput, target: DamageTarget): DamageResult {
  const warnings: string[] = []
  const breakdown: { label: string; value: number }[] = []
  const { attackType, element, buffs, bonuses } = input
  const isPhysical = attackType === 'slash' || attackType === 'martial'

  // --- 1. 基礎ダメージ（乱数込みの最小・最大） ---
  let baseMin: number
  let baseMax: number
  if (isPhysical) {
    const atk = buffedAttack(input.attackPower, buffs.attackStage)
    const def = debuffedDefense(target.defense, buffs.defenseDownStage)
    const base = physicalBaseDamage(atk, def)
    const w = physicalRandomWidth(base)
    baseMin = Math.max(0, base - w)
    baseMax = base + w
    breakdown.push({ label: '基礎ダメージ（攻撃力/2 − 守備力/4）', value: base })
    if (base <= 0) warnings.push('攻撃力に対して敵の守備力が高く、基礎ダメージが0以下です。')
  } else {
    const r = magicBaseRange(input.basePower)
    baseMin = r.min
    baseMax = r.max
    breakdown.push({ label: '基礎威力', value: input.basePower })
    if (input.statCap > 0 && input.statValue > 0 && input.statValue < input.statCap) {
      const statName = attackType === 'spell' ? '攻撃魔力' : '攻撃力+きようさ'
      warnings.push(
        `${statName}（${input.statValue}）がスキルの上限（${input.statCap}）未満です。実際の威力は入力した基礎威力より低くなります。`,
      )
    }
  }

  // --- 2. 掛け算する補正 ---
  const factors: { label: string; value: number }[] = []
  if (isPhysical) {
    factors.push({ label: 'スキル倍率', value: Math.max(0, input.skillMultiplierPct) / 100 })
    factors.push({ label: '斬撃・体技ダメージ', value: pct(bonuses.slashMartialPct) })
  } else if (attackType === 'spell') {
    factors.push({ label: '呪文ダメージ', value: pct(bonuses.spellPct) })
    const s = clamp(Math.trunc(buffs.spellStage), 0, C.SPELL_STAGE_MAX)
    factors.push({ label: '攻撃呪文威力アップ', value: 1 + C.SPELL_POWER_PER_STAGE * s })
  } else {
    factors.push({ label: 'ブレスダメージ', value: pct(bonuses.breathPct) })
    const s = clamp(Math.trunc(buffs.breathStage), 0, C.BREATH_STAGE_MAX)
    factors.push({ label: 'ブレス威力アップ', value: 1 + C.BREATH_POWER_PER_STAGE * s })
  }

  if (element !== 'none') {
    factors.push({ label: '属性ダメージ', value: pct(bonuses.elementPct) })
  }
  factors.push({ label: '系統特攻', value: pct(bonuses.familyPct) })

  // 敵の耐性（攻撃の種類 × 属性）
  factors.push({ label: '敵の攻撃種類耐性', value: target.attackTypeMultipliers[attackType] })
  if (element !== 'none') {
    const em = elementMultiplierWithDown(
      target.elementMultipliers[element],
      buffs.elementResistDownStage,
      buffs.allElementResistDownStage,
    )
    factors.push({ label: '敵の属性耐性（耐性ダウン込み）', value: em })
    if (target.elementMultipliers[element] === 0) warnings.push('この属性は無効のため、ダメージは0です。')
  } else if (buffs.elementResistDownStage > 0 || buffs.allElementResistDownStage > 0) {
    warnings.push('無属性スキルには属性耐性ダウンは乗りません。')
  }

  // ためる系
  const charge = C.CHARGE_OPTIONS.find((c) => c.id === buffs.charge) ?? C.CHARGE_OPTIONS[0]
  if (charge.id !== 'none') {
    if (charge.appliesTo.includes(attackType)) {
      factors.push({ label: charge.label, value: charge.multiplier })
    } else {
      warnings.push(`「${charge.label}」はこの攻撃の種類には乗らないため、計算に含めていません。`)
    }
  }

  const total = combine(factors.map((f) => f.value))
  breakdown.push(...factors)
  breakdown.push({ label: '補正の合計倍率', value: total })

  // --- 3. 最終ダメージ ---
  // 小数の誤差（1483.99999… など）で1少なくならないよう、ごく小さい値を足してから切り捨てる
  const EPS = 1e-9
  const min = Math.floor(baseMin * total + EPS)
  const max = Math.floor(baseMax * total + EPS)

  return {
    min,
    max,
    hpPercentMin: (min / target.maxHp) * 100,
    hpPercentMax: (max / target.maxHp) * 100,
    hitsToKillBest: hitsToKill(target.maxHp, max),
    hitsToKillWorst: hitsToKill(target.maxHp, min),
    warnings,
    breakdown,
  }
}
