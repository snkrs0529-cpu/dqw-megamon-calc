import { describe, expect, it } from 'vitest'
import {
  buffedAttack,
  calculateDamage,
  debuffedDefense,
  elementMultiplierWithDown,
  hitsToKill,
  magicBaseRange,
  physicalBaseDamage,
  physicalRandomWidth,
} from './calculateDamage'
import { multiplierToSymbol, resolveMultiplier, symbolToMultiplier } from './resistance'
import type { DamageInput, DamageTarget, Element9 } from './types'

const ELEMENTS: Element9[] = ['mera', 'gira', 'io', 'hyado', 'bagi', 'dein', 'doruma', 'jibaria', 'zaba']
const allElements = (v: number) => Object.fromEntries(ELEMENTS.map((e) => [e, v])) as Record<Element9, number>

/** 全部等倍の敵 */
function target(overrides: Partial<DamageTarget> = {}): DamageTarget {
  return {
    maxHp: 1_000_000,
    defense: 0,
    elementMultipliers: allElements(1),
    attackTypeMultipliers: { slash: 1, martial: 1, spell: 1, breath: 1 },
    ...overrides,
  }
}

/** 補正なしの入力 */
function input(overrides: Partial<DamageInput> = {}): DamageInput {
  return {
    attackType: 'slash',
    element: 'none',
    attackPower: 0,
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
    bonuses: { elementPct: 0, slashMartialPct: 0, spellPct: 0, breathPct: 0, familyPct: 0 },
    ...overrides,
  }
}

describe('物理の基礎ダメージ', () => {
  it('攻撃力/2 − 守備力/4', () => {
    expect(physicalBaseDamage(500, 548)).toBe(113)
  })
  it('0未満にはならない', () => {
    expect(physicalBaseDamage(100, 2000)).toBe(0)
  })
  it('乱数幅 = floor(基礎/16 + 1)', () => {
    expect(physicalRandomWidth(113)).toBe(8)
    expect(physicalRandomWidth(0)).toBe(0)
  })
})

describe('攻略サイトの実測例との照合', () => {
  // 出典: https://9db.jp/dqwalk/data/3447
  // 攻撃力500で守備力548（キラートーチ）を通常攻撃 → 実測 最低105・最大121
  it('通常攻撃: 攻撃力500・守備力548 → 105〜121', () => {
    const r = calculateDamage(input({ attackPower: 500 }), target({ defense: 548 }))
    expect(r.min).toBe(105)
    expect(r.max).toBe(121)
  })

  // 出典: https://9db.jp/dqwalk/data/4039
  // メラミ（基礎威力389・上限800）を攻撃魔力800、呪文ダメ+48%で使用 → 実測 最低543・最大609
  // 式の値は 541〜610。端数処理などの差で ±3 程度ずれる（README「未確認事項」参照）。
  it('呪文: メラミ 基礎威力389・呪文ダメ+48% → 実測543〜609に近い', () => {
    const r = calculateDamage(
      input({
        attackType: 'spell',
        element: 'mera',
        basePower: 389,
        bonuses: { elementPct: 0, slashMartialPct: 0, spellPct: 48, breathPct: 0, familyPct: 0 },
      }),
      target(),
    )
    expect(Math.abs(r.min - 543)).toBeLessThanOrEqual(3)
    expect(Math.abs(r.max - 609)).toBeLessThanOrEqual(3)
  })

  // 出典: https://9db.jp/dqwalk/data/4039 「基礎威力389 x 1.5 = 平均583」
  it('呪文: 基礎威力389・呪文ダメ+50% → 平均583', () => {
    const r = calculateDamage(
      input({
        attackType: 'spell',
        element: 'mera',
        basePower: 389,
        bonuses: { elementPct: 0, slashMartialPct: 0, spellPct: 50, breathPct: 0, familyPct: 0 },
      }),
      target(),
    )
    expect(Math.round((r.min + r.max) / 2)).toBe(583)
  })
})

describe('補正の掛け合わせ', () => {
  const base = input({ attackPower: 2000, skillMultiplierPct: 200 }) // 基礎 1000、乱数±63

  it('スキル倍率が掛かる', () => {
    const r = calculateDamage(base, target())
    expect(r.min).toBe((1000 - 63) * 2)
    expect(r.max).toBe((1000 + 63) * 2)
  })

  it('斬撃・体技ダメ、属性ダメ、系統特攻は別グループなので掛け算', () => {
    const r = calculateDamage(
      input({
        ...base,
        element: 'gira',
        bonuses: { elementPct: 50, slashMartialPct: 50, spellPct: 0, breathPct: 0, familyPct: 100 },
      }),
      target(),
    )
    // 2 × 1.5 × 1.5 × 2 = 9
    expect(r.max).toBe(Math.floor(1063 * 9))
  })

  it('無属性スキルには属性ダメ％が乗らない', () => {
    const r = calculateDamage(
      input({ ...base, bonuses: { elementPct: 50, slashMartialPct: 0, spellPct: 0, breathPct: 0, familyPct: 0 } }),
      target(),
    )
    expect(r.max).toBe(1063 * 2)
  })

  it('敵の攻撃種類耐性と属性耐性が掛かる', () => {
    const r = calculateDamage(
      input({ ...base, element: 'gira' }),
      target({
        attackTypeMultipliers: { slash: 0.5, martial: 1, spell: 1, breath: 1 },
        elementMultipliers: { ...allElements(1), gira: 1.2 },
      }),
    )
    expect(r.max).toBe(Math.floor(1063 * 2 * 0.5 * 1.2))
  })

  it('無効属性はダメージ0で警告が出る', () => {
    const r = calculateDamage(input({ ...base, element: 'dein' }), target({ elementMultipliers: { ...allElements(1), dein: 0 } }))
    expect(r.max).toBe(0)
    expect(r.warnings.join()).toContain('無効')
  })
})

describe('バフ・デバフ', () => {
  it('攻撃力アップは1段階20%', () => {
    expect(buffedAttack(1000, 2)).toBeCloseTo(1400)
    expect(buffedAttack(1000, -1)).toBeCloseTo(800)
    expect(buffedAttack(1000, 9)).toBeCloseTo(1600) // 3段階で頭打ち
  })

  it('守備力ダウンは1段階20%', () => {
    expect(debuffedDefense(2000, 1)).toBeCloseTo(1600)
    expect(debuffedDefense(2000, 3)).toBeCloseTo(800)
  })

  it('属性耐性ダウン: 特定30%/段階、全属性20%/段階を (1+合計) で掛ける', () => {
    expect(elementMultiplierWithDown(1.2, 1, 0)).toBeCloseTo(1.56)
    expect(elementMultiplierWithDown(1.0, 0, 2)).toBeCloseTo(1.4)
    expect(elementMultiplierWithDown(1.0, 2, 2)).toBeCloseTo(2.0)
    expect(elementMultiplierWithDown(0, 2, 2)).toBe(0)
  })

  it('攻撃呪文威力アップは呪文だけに乗る', () => {
    const spell = calculateDamage(
      input({ attackType: 'spell', basePower: 1000, buffs: { ...input().buffs, spellStage: 2 } }),
      target(),
    )
    expect(spell.max).toBe(Math.floor(1060 * 1.4))
  })

  it('きあいためは斬撃・体技に2倍、呪文には乗らず警告', () => {
    const slash = calculateDamage(
      input({ attackPower: 2000, buffs: { ...input().buffs, charge: 'kiaitame' } }),
      target(),
    )
    expect(slash.max).toBe(1063 * 2)

    const spell = calculateDamage(
      input({ attackType: 'spell', basePower: 1000, buffs: { ...input().buffs, charge: 'kiaitame' } }),
      target(),
    )
    expect(spell.max).toBe(1060)
    expect(spell.warnings.length).toBeGreaterThan(0)
  })
})

describe('HP割合と撃破回数', () => {
  it('最大HPに対する割合', () => {
    const r = calculateDamage(input({ attackPower: 2000, skillMultiplierPct: 100 }), target({ maxHp: 10_000 }))
    expect(r.hpPercentMax).toBeCloseTo(10.63)
  })
  it('撃破に必要な回数は切り上げ', () => {
    expect(hitsToKill(1_000_000, 300_000)).toBe(4)
    expect(hitsToKill(1_000_000, 250_000)).toBe(4)
    expect(hitsToKill(1_000_000, 0)).toBe(Infinity)
  })
})

describe('呪文・ブレス', () => {
  it('乱数は±6%', () => {
    const r = magicBaseRange(1000)
    expect(r.min).toBeCloseTo(940)
    expect(r.max).toBeCloseTo(1060)
  })
  it('攻撃魔力が上限未満なら警告', () => {
    const r = calculateDamage(input({ attackType: 'spell', basePower: 1000, statCap: 1200, statValue: 900 }), target())
    expect(r.warnings.join()).toContain('上限')
  })
  it('呪文は敵の守備力の影響を受けない', () => {
    const a = calculateDamage(input({ attackType: 'spell', basePower: 1000 }), target({ defense: 0 }))
    const b = calculateDamage(input({ attackType: 'spell', basePower: 1000 }), target({ defense: 9999 }))
    expect(a.max).toBe(b.max)
  })
})

describe('耐性記号', () => {
  it('記号 → 代表倍率', () => {
    expect(symbolToMultiplier('－')).toBe(1)
    expect(symbolToMultiplier('無')).toBe(0)
  })
  it('実測倍率 → 記号（9db.jp の区分）', () => {
    expect(multiplierToSymbol(1.3)).toBe('◎')
    expect(multiplierToSymbol(1.2)).toBe('◯')
    expect(multiplierToSymbol(1.0)).toBe('－')
    expect(multiplierToSymbol(0.8)).toBe('△')
    expect(multiplierToSymbol(0.7)).toBe('×')
    expect(multiplierToSymbol(0)).toBe('無')
  })
  it('実測倍率があれば優先', () => {
    expect(resolveMultiplier('◯', 1.1)).toEqual({ value: 1.1, measured: true })
    expect(resolveMultiplier('◯')).toEqual({ value: 1.2, measured: false })
  })
})
