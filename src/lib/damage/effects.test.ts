// テンション・ゾーン・職業特性・会心のテスト（出典の検証例と照らし合わせる）
import { describe, expect, it } from 'vitest'
import { calculateDamage, effectScale, scalePct } from './calculateDamage'
import { NO_EFFECTS } from './damageConstants'
import type { BattleEffects, DamageInput, DamageTarget, Element9 } from './types'

const ELEMENTS: Element9[] = ['mera', 'gira', 'io', 'hyado', 'bagi', 'dein', 'doruma', 'jibaria', 'zaba']
const target: DamageTarget = {
  maxHp: 10_000_000,
  defense: 0,
  elementMultipliers: Object.fromEntries(ELEMENTS.map((e) => [e, 1])) as Record<Element9, number>,
  attackTypeMultipliers: { slash: 1, martial: 1, spell: 1, breath: 1 },
}

function input(effects: Partial<BattleEffects> = {}, overrides: Partial<DamageInput> = {}): DamageInput {
  return {
    attackType: 'slash',
    element: 'dein',
    attackPower: 2000,
    skillMultiplierPct: 100,
    basePower: 0,
    statCap: 0,
    statValue: 0,
    buffs: {
      attackStage: 0,
      spellStage: 0,
      breathStage: 0,
      defenseDownStage: 0,
      elementResistDownStage: 0,
      allElementResistDownStage: 0,
      charge: 'none',
    },
    // 出典（9db.jp/dqwalk/data/15380）の検証と同じ「斬撃+77%・属性+60%・系統+44%」
    bonuses: { elementPct: 60, slashMartialPct: 77, spellPct: 0, breathPct: 0, familyPct: 44 },
    effects: { ...NO_EFFECTS, ...effects },
    ...overrides,
  }
}

const avg = (r: { min: number; max: number }) => (r.min + r.max) / 2
const ratio = (e: Partial<BattleEffects>, base: Partial<BattleEffects> = {}, o: Partial<DamageInput> = {}) =>
  avg(calculateDamage(input(e, o), target)) / avg(calculateDamage(input(base, o), target))
const groupTotal = (e: Partial<BattleEffects>, label: string, o: Partial<DamageInput> = {}) =>
  calculateDamage(input(e, o), target).pctGroups.find((g) => g.label === label)?.total

describe('テンション（出典: 9db.jp/dqwalk/data/15380）', () => {
  it('「+○%」の効果に倍率が掛かり、小数は切り捨て', () => {
    expect([scalePct(77, 1.1), scalePct(60, 1.1), scalePct(44, 1.1)]).toEqual([84, 66, 48])
    expect([scalePct(77, 1.5), scalePct(60, 1.5), scalePct(44, 1.5)]).toEqual([115, 90, 66])
    expect(scalePct(77, 0.05)).toBe(3)
    expect(scalePct(-11, 1.5)).toBe(-16) // マイナスは0に近い方へ
  })

  it('検証例の与ダメージの伸びと一致する（±0.2%）', () => {
    // 37143 → 41152（+5）、61732（SHT）、9851（-100）
    expect(ratio({ tension: 'p5' })).toBeCloseTo(41152 / 37143, 2)
    expect(ratio({ tension: 'p100' })).toBeCloseTo(61732 / 37143, 2)
    expect(ratio({ tension: 'm100' })).toBeCloseTo(9851 / 37143, 2)
  })

  it('ステータス（攻撃力）やスキル倍率は変わらない', () => {
    const r = calculateDamage(input({ tension: 'p100' }, { bonuses: { elementPct: 0, slashMartialPct: 0, spellPct: 0, breathPct: 0, familyPct: 0 } }), target)
    const r0 = calculateDamage(input({}, { bonuses: { elementPct: 0, slashMartialPct: 0, spellPct: 0, breathPct: 0, familyPct: 0 } }), target)
    expect(r.max).toBe(r0.max)
  })
})

describe('ゾーン（出典: 9db.jp/dqwalk/data/18333）', () => {
  it('「+○%」の効果が1.5倍', () => {
    expect(groupTotal({ zone: true }, '斬撃・体技ダメージ')).toBe(115)
    expect(groupTotal({ zone: true }, '属性ダメージ')).toBe(90)
    expect(groupTotal({ zone: true }, '系統特攻')).toBe(66)
  })

  it('テンションとは重ならず、高い方だけ（-100もゾーンで上書き）', () => {
    expect(effectScale({ tension: 'p100', zone: true }).factor).toBe(1.5)
    expect(effectScale({ tension: 'm100', zone: true }).factor).toBe(1.5)
    expect(effectScale({ tension: 'p20', zone: false }).factor).toBe(1.2)
  })

  it('魔剣士が自分でゾーン：全属性ダメージ+150%（1.5倍した後に足す）', () => {
    expect(groupTotal({ zone: true, job: 'makenshi' }, '属性ダメージ')).toBe(90 + 150)
  })

  it('味方の魔剣士・大魔道士のゾーン：属性+45%、会心ダメージ+69%', () => {
    expect(groupTotal({ allyZoneMakenshi: true }, '属性ダメージ')).toBe(60 + 45)
    expect(groupTotal({ allyZoneDaimadoushi: true, crit: true }, '会心ダメージ')).toBe(69)
  })

  it('大魔道士が自分でゾーン：会心・暴走ダメージ+230%', () => {
    expect(groupTotal({ zone: true, job: 'daimadoushi', crit: true }, '会心ダメージ')).toBe(230)
  })
})

describe('職業特性（出典: 9db.jp/dqwalk/data/9459）', () => {
  it('因果：段階ごとに別枠で×1.2、×1.4 …', () => {
    expect(ratio({ job: 'makenshi', ingaStage: 1 })).toBeCloseTo(1.2, 2)
    expect(ratio({ job: 'makenshi', ingaStage: 6 })).toBeCloseTo(2.2, 2)
  })

  it('フォースチャージ：属性ダメージに1段階30%ずつ足す', () => {
    expect(groupTotal({ job: 'makenshi', forceChargeStage: 3 }, '属性ダメージ')).toBe(60 + 90)
  })

  it('フォースチャージは無属性には乗らず、注意が出る', () => {
    const r = calculateDamage(input({ job: 'makenshi', forceChargeStage: 2 }, { element: 'none' }), target)
    expect(r.warnings.some((w) => w.includes('フォースチャージ'))).toBe(true)
  })

  it('ゴッドレイジ：斬撃ダメージ+80%、騎士道精神：+40/50/60/70%', () => {
    expect(groupTotal({ job: 'godhand', godRage: true }, '斬撃・体技ダメージ')).toBe(77 + 80)
    expect(groupTotal({ job: 'godhand', kishidouStage: 1 }, '斬撃・体技ダメージ')).toBe(77 + 40)
    expect(groupTotal({ job: 'godhand', kishidouStage: 4 }, '斬撃・体技ダメージ')).toBe(77 + 70)
  })

  it('職業を選んでいないと、その職業の特性は乗らない', () => {
    expect(ratio({ job: 'none', ingaStage: 3, godRage: true })).toBeCloseTo(1, 5)
  })

  it('そのほかの職業特性は別枠の掛け算', () => {
    expect(ratio({ otherTraitPct: 10 })).toBeCloseTo(1.1, 2)
  })
})

describe('会心・暴走（出典: 9db.jp/dqwalk/data/17200, 6582）', () => {
  it('単体1.6倍、全体・多段1.8倍', () => {
    expect(ratio({ crit: true })).toBeCloseTo(1.6, 2)
    expect(ratio({ crit: true, critTarget: 'multi' })).toBeCloseTo(1.8, 2)
  })

  it('会心ダメージ+5% は会心倍率に足し算（1.65倍）', () => {
    expect(ratio({ crit: true, critDamagePct: 5 })).toBeCloseTo(1.65, 2)
  })

  it('補助効果の会心ダメージアップは総ダメージに掛け算（1.6→2.24 / 2.88）', () => {
    expect(ratio({ crit: true, critUpStage: 1 })).toBeCloseTo(2.24, 2)
    expect(ratio({ crit: true, critUpStage: 2 })).toBeCloseTo(2.88, 2)
  })

  it('会心ダメージ+%にもテンションが掛かる', () => {
    expect(groupTotal({ crit: true, critDamagePct: 10, tension: 'p100' }, '会心ダメージ')).toBe(15)
  })

  it('守備力は無視しない（基礎ダメージは同じ式）', () => {
    const t = { ...target, defense: 2000 }
    const a = calculateDamage(input({ crit: true }), t)
    const b = calculateDamage(input({}), t)
    expect(avg(a) / avg(b)).toBeCloseTo(1.6, 2)
  })

  it('呪文は「暴走」として計算し、倍率が未確認である注意を出す', () => {
    const r = calculateDamage(input({ crit: true }, { attackType: 'spell', basePower: 1000 }), target)
    expect(r.breakdown.some((b) => b.label.startsWith('暴走'))).toBe(true)
    expect(r.warnings.some((w) => w.includes('暴走'))).toBe(true)
  })
})

describe('内訳の合計と計算の一致', () => {
  it('内訳の倍率をすべて掛けると、計算に使った合計倍率になる', () => {
    const r = calculateDamage(
      input({ tension: 'p50', job: 'makenshi', forceChargeStage: 2, ingaStage: 3, crit: true, critDamagePct: 12, critUpStage: 1, allyZoneMakenshi: true }),
      target,
    )
    const total = r.breakdown.find((b) => b.label === '補正の合計倍率')!.value
    const product = r.breakdown
      .filter((b) => b.label !== '補正の合計倍率' && !b.label.startsWith('基礎'))
      .reduce((p, b) => p * b.value, 1)
    expect(product).toBeCloseTo(total, 9)
  })

  it('グループの合計＝テンション後の％＋足した％', () => {
    const r = calculateDamage(input({ tension: 'p20', allyZoneMakenshi: true, job: 'makenshi', forceChargeStage: 1 }), target)
    for (const g of r.pctGroups) expect(g.total).toBe(g.scaled + g.extras.reduce((s, e) => s + e.pct, 0))
    expect(r.pctGroups.find((g) => g.label === '属性ダメージ')).toMatchObject({ base: 60, scaled: 72, total: 72 + 30 + 45 })
  })
})
