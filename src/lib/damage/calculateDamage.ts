// ダメージ計算の本体。画面やデータ読み込みに依存しない「純粋な関数」だけを置く。
import * as C from './damageConstants'
import type { BattleEffects, DamageInput, DamageResult, DamageTarget } from './types'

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

/**
 * テンション・ゾーンで装備やこころの「+○%」が何倍になるか。
 * ゾーンはテンションと重ならず、高い方だけが使われる。
 */
export function effectScale(effects: Pick<BattleEffects, 'tension' | 'zone'>): { factor: number; label: string } {
  const t = C.TENSION_OPTIONS.find((o) => o.id === effects.tension) ?? C.TENSION_OPTIONS[0]
  if (effects.zone && C.ZONE_EFFECT_FACTOR >= t.factor) return { factor: C.ZONE_EFFECT_FACTOR, label: 'ゾーン' }
  return { factor: t.factor, label: t.id === 'none' ? '' : `テンション${t.label}` }
}

/** 「+○%」にテンション・ゾーンの倍率を掛ける（小数は0に近い方へ切り捨て） */
export function scalePct(pctValue: number, factor: number): number {
  const v = Number.isFinite(pctValue) ? pctValue : 0
  return Math.trunc(v * factor + (v >= 0 ? 1e-9 : -1e-9))
}

/** 1つの「与ダメ増加」グループの内訳（装備・こころの％をテンション等で増やし、特性などの％を足す） */
interface PctGroup {
  label: string
  /** 装備・こころの％（入力値） */
  base: number
  /** テンション・ゾーン後の％ */
  scaled: number
  /** 職業特性・ゾーンの職業ボーナスなどで足す％ */
  extras: { label: string; pct: number }[]
  total: number
}

function pctGroup(label: string, base: number, factor: number, extras: { label: string; pct: number }[]): PctGroup {
  const scaled = scalePct(base, factor)
  const used = extras.filter((e) => e.pct !== 0)
  return { label, base, scaled, extras: used, total: scaled + used.reduce((s, e) => s + e.pct, 0) }
}

/** 内訳表示用の説明（例: 斬撃・体技ダメージ +115%（77%→115% ゾーン）＋ゴッドレイジ80%） */
function describeGroup(g: PctGroup, scaleLabel: string): string {
  const parts: string[] = []
  if (g.scaled !== g.base) parts.push(`装備等${g.base}%→${g.scaled}%（${scaleLabel}）`)
  else if (g.extras.length > 0) parts.push(`装備等${g.base}%`)
  for (const e of g.extras) parts.push(`${e.label}${e.pct > 0 ? '+' : ''}${e.pct}%`)
  return `${g.label} ${g.total >= 0 ? '+' : ''}${g.total}%` + (parts.length > 0 ? `（${parts.join('、')}）` : '')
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
  const fx: BattleEffects = { ...C.NO_EFFECTS, ...input.effects }
  const job = fx.job
  const jobInfo = C.jobOption(job)

  // --- 1. 基礎ダメージ（乱数込みの最小・最大） ---
  let baseMin: number
  let baseMax: number
  if (isPhysical) {
    // 攻撃力アップ（バイキルトなど）と竜の血は足し算
    const s = clamp(Math.trunc(buffs.attackStage), C.ATTACK_STAGE_MIN, C.ATTACK_STAGE_MAX)
    const blood = job === 'dragon' ? C.RYU_NO_CHI_ATTACK_PCT[clamp(Math.trunc(fx.ryuNoChiStage), 0, C.RYU_NO_CHI_ATTACK_PCT.length - 1)] : 0
    const atk = input.attackPower * (1 + C.ATTACK_PER_STAGE * s + blood / 100)
    const def = fx.direct ? 0 : debuffedDefense(target.defense, buffs.defenseDownStage)
    const base = physicalBaseDamage(atk, def)
    const w = physicalRandomWidth(base)
    baseMin = Math.max(0, base - w)
    baseMax = base + w
    breakdown.push({
      label: fx.direct ? '基礎ダメージ（直撃：攻撃力/2、守備力は無視）' : '基礎ダメージ（攻撃力/2 − 守備力/4）',
      value: base,
    })
    if (blood > 0) breakdown.push({ label: `（攻撃力に竜の血 +${blood}% を含む）`, value: Math.round(atk) })
    if (base <= 0) warnings.push('攻撃力に対して敵の守備力が高く、基礎ダメージが0以下です。')
  } else {
    const r = magicBaseRange(input.basePower)
    baseMin = r.min
    baseMax = r.max
    breakdown.push({ label: '基礎威力', value: input.basePower })
    if (fx.direct) warnings.push('直撃は斬撃・体技だけの効果なので、計算に含めていません。')
    if (input.statCap > 0 && input.statValue > 0 && input.statValue < input.statCap) {
      const statName = attackType === 'spell' ? '攻撃魔力' : '攻撃力+きようさ'
      warnings.push(
        `${statName}（${input.statValue}）がスキルの上限（${input.statCap}）未満です。実際の威力は入力した基礎威力より低くなります。`,
      )
    }
  }

  // --- 2. 掛け算する補正 ---
  const scale = effectScale(fx)
  const factors: { label: string; value: number }[] = []
  const groups: PctGroup[] = []
  const addGroup = (g: PctGroup) => {
    groups.push(g)
    factors.push({ label: describeGroup(g, scale.label), value: 1 + g.total / 100 })
  }
  const zoneKind = jobInfo.zone
  // スキル威力アップ・斬撃体技威力アップ・おうえん・ゾーンは、攻撃の種類の「+○%」に足す
  const skillZoneExtras: { label: string; pct: number }[] = []
  const sp = clamp(Math.trunc(buffs.skillPowerStage ?? 0), 0, C.SKILL_POWER_STAGE_MAX)
  if (sp > 0) skillZoneExtras.push({ label: `スキル威力アップ${sp}段階`, pct: Math.round(C.SKILL_POWER_PER_STAGE * sp * 100) })
  const ouenPct = C.OUEN_PCT[buffs.ouen ?? 'none'] ?? 0
  if (ouenPct > 0) skillZoneExtras.push({ label: buffs.ouen === 'petit' ? 'プチおうえん' : 'おうえん', pct: ouenPct })
  if (fx.zone && zoneKind === 'skill') skillZoneExtras.push({ label: 'ゾーン職業ボーナス', pct: C.ZONE_SELF_BONUS_PCT.skill })
  if (fx.allyZoneSkill) skillZoneExtras.push({ label: '味方のゾーン', pct: C.ZONE_ALLY_BONUS_PCT.skill })

  // ドラゴンの飢餓・ドラゴニックバースト（斬撃・体技は足し算、ブレスは掛け算）
  const dragonPcts: { label: string; pct: number }[] = []
  if (job === 'dragon' && attackType !== 'spell') {
    const blood = clamp(Math.trunc(fx.ryuNoChiStage), 0, C.KIGA_PCT.length - 1)
    if (fx.kiga) dragonPcts.push({ label: '飢餓', pct: C.KIGA_PCT[blood] })
    if (fx.dragonicBurst) {
      const hp = clamp(Math.floor(fx.burstAllyHpPct), 0, 100)
      dragonPcts.push({ label: `ドラゴニックバースト（味方HP${hp}%）`, pct: C.DRAGONIC_BURST_BASE_PCT + hp * C.DRAGONIC_BURST_PER_HP_PCT })
    }
  }

  if (isPhysical) {
    factors.push({ label: 'スキル倍率', value: Math.max(0, input.skillMultiplierPct) / 100 })
    const extras = [...skillZoneExtras]
    const smp = clamp(Math.trunc(buffs.slashMartialPowerStage ?? 0), 0, C.SLASH_MARTIAL_POWER_STAGE_MAX)
    if (smp > 0) extras.push({ label: `斬撃・体技威力アップ${smp}段階`, pct: Math.round(C.SLASH_MARTIAL_POWER_PER_STAGE * smp * 100) })
    if (job === 'godhand' && fx.godRage) extras.push({ label: 'ゴッドレイジ', pct: C.GOD_RAGE_SLASH_MARTIAL_PCT + (fx.godRageBonusPct || 0) })
    if (job === 'godhand') {
      const k = clamp(Math.trunc(fx.kishidouStage), 0, C.KISHIDOU_SLASH_MARTIAL_PCT.length - 1)
      if (k > 0) extras.push({ label: `騎士道精神${k}段階`, pct: C.KISHIDOU_SLASH_MARTIAL_PCT[k] })
    }
    extras.push(...dragonPcts)
    addGroup(pctGroup('斬撃・体技ダメージ', bonuses.slashMartialPct, scale.factor, extras))
  } else if (attackType === 'spell') {
    addGroup(pctGroup('呪文ダメージ', bonuses.spellPct, scale.factor, skillZoneExtras))
    const s = clamp(Math.trunc(buffs.spellStage), 0, C.SPELL_STAGE_MAX)
    factors.push({ label: '攻撃呪文威力アップ', value: 1 + C.SPELL_POWER_PER_STAGE * s })
  } else {
    addGroup(pctGroup('ブレスダメージ', bonuses.breathPct, scale.factor, skillZoneExtras))
    const s = clamp(Math.trunc(buffs.breathStage), 0, C.BREATH_STAGE_MAX)
    factors.push({ label: 'ブレス威力アップ', value: 1 + C.BREATH_POWER_PER_STAGE * s })
    for (const d of dragonPcts) factors.push({ label: d.label, value: 1 + d.pct / 100 })
  }

  if (element !== 'none') {
    const extras: { label: string; pct: number }[] = []
    if (job === 'makenshi') {
      const fc = clamp(Math.trunc(fx.forceChargeStage), 0, C.FORCE_CHARGE_STAGE_MAX)
      if (fc > 0) extras.push({ label: `フォースチャージ${fc}段階`, pct: C.FORCE_CHARGE_ELEMENT_PCT_PER_STAGE * fc })
      if (fx.forceBlast) extras.push({ label: 'フォースブラスト', pct: C.FORCE_BLAST_ELEMENT_PCT })
    }
    if (fx.zone && zoneKind === 'element') extras.push({ label: 'ゾーン職業ボーナス', pct: C.ZONE_SELF_BONUS_PCT.element })
    if (fx.allyZoneElement) extras.push({ label: '味方のゾーン', pct: C.ZONE_ALLY_BONUS_PCT.element })
    addGroup(pctGroup('属性ダメージ', bonuses.elementPct, scale.factor, extras))
  } else {
    if (job === 'makenshi' && (fx.forceChargeStage > 0 || fx.forceBlast))
      warnings.push('フォースチャージ・フォースブラストは属性ダメージを上げる効果なので、無属性スキルには乗りません。')
    if (job === 'daimadoushi' && fx.forceBreakStage > 0) warnings.push('フォースブレイクは属性付きの攻撃にだけ乗ります。')
  }

  const familyExtras: { label: string; pct: number }[] = []
  // 根絶やしマインド・根絶やしは、装備・こころの系統ダメージ+○%の「効果値」を増やす（系統% × 上昇率）
  const familyBase = Number.isFinite(bonuses.familyPct) ? bonuses.familyPct : 0
  const nedayashiRates: { label: string; rate: number }[] = []
  if (job === 'majin' && fx.nedayashiMind)
    nedayashiRates.push({ label: '根絶やしマインド', rate: C.NEDAYASHI_MIND_RATE_PCT + (fx.nedayashiBonusPct || 0) })
  if (job === 'majin' && fx.nedayashiSkill) nedayashiRates.push({ label: '根絶やし', rate: C.NEDAYASHI_SKILL_RATE_PCT })
  for (const n of nedayashiRates)
    familyExtras.push({ label: `${n.label}（系統${familyBase}%の${n.rate}%）`, pct: Math.trunc((familyBase * n.rate) / 100 + 1e-9) })
  if (nedayashiRates.length > 0 && familyBase === 0)
    warnings.push('根絶やしマインド・根絶やしは「系統ダメージ+」の効果値を増やす特性です。系統特攻が0%だと効果がありません。')
  addGroup(pctGroup('系統特攻', bonuses.familyPct, scale.factor, familyExtras))

  // 職業特性（別枠の掛け算）
  if (job === 'makenshi') {
    const ig = clamp(Math.trunc(fx.ingaStage), 0, C.INGA_STAGE_MAX)
    if (ig > 0) factors.push({ label: `因果${ig}段階`, value: 1 + C.INGA_PER_STAGE * ig })
  }
  if (job === 'godhand' && fx.senkiKaiho) factors.push({ label: '戦鬼解放', value: C.SENKI_KAIHO_FACTOR })
  if (job === 'daimadoushi' && element !== 'none') {
    const fb = clamp(Math.trunc(fx.forceBreakStage), 0, C.FORCE_BREAK_FACTORS.length - 1)
    if (fb > 0) factors.push({ label: `フォースブレイク${fb}段階`, value: C.FORCE_BREAK_FACTORS[fb] })
  }
  if (fx.otherTraitPct) factors.push({ label: 'そのほかの職業特性など', value: pct(fx.otherTraitPct) })

  // 会心・超会心・暴走
  if (fx.critKind !== 'none') {
    const word = attackType === 'spell' ? '暴走' : '会心'
    const isSuper = fx.critKind === 'super'
    const baseCrit = isSuper ? C.SUPER_CRIT_MULTIPLIER : fx.critTarget === 'multi' ? C.CRIT_MULTIPLIER_MULTI : C.CRIT_MULTIPLIER_SINGLE
    const name = isSuper ? `超${word}` : word
    const extras: { label: string; pct: number }[] = []
    if (job === 'majin' && fx.tsukon) {
      if (attackType === 'breath') warnings.push('痛恨の一撃はブレスの会心には乗りません。')
      else extras.push({ label: '痛恨の一撃', pct: C.TSUKON_CRIT_PCT + (fx.tsukonBonusPct || 0) })
    }
    if (fx.zone && zoneKind === 'crit') extras.push({ label: 'ゾーン職業ボーナス', pct: C.ZONE_SELF_BONUS_PCT.crit })
    if (fx.allyZoneCrit) extras.push({ label: '味方のゾーン', pct: C.ZONE_ALLY_BONUS_PCT.crit })
    const g = pctGroup(`${word}ダメージ`, fx.critDamagePct, scale.factor, extras)
    groups.push(g)
    factors.push({
      label: `${name}の一撃 ×${baseCrit}${g.total !== 0 ? ` ＋ ${describeGroup(g, scale.label)}` : ''}`,
      value: baseCrit + g.total / 100,
    })
    const up = clamp(Math.trunc(fx.critUpStage), 0, C.CRIT_UP_FACTORS.length - 1)
    if (up > 0) factors.push({ label: `補助効果 会心ダメージアップ${up}段階`, value: C.CRIT_UP_FACTORS[up] })
    if (attackType === 'spell') warnings.push('魔力の暴走の倍率は確認できていないため、会心と同じ倍率で計算しています。')
    if (isSuper) warnings.push('超会心の倍率は2.3〜2.7倍の幅があるため、平均の2.5倍で計算しています。')
  }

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
    pctGroups: groups.map((g) => ({ label: g.label, base: g.base, scaled: g.scaled, extras: g.extras, total: g.total })),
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
