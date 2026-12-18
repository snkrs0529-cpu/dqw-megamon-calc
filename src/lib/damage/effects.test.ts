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

  it('味方のゾーン：属性+45%、会心ダメージ+69%、スキルダメージ+45%', () => {
    expect(groupTotal({ allyZoneSkill: true }, '斬撃・体技ダメージ')).toBe(77 + 45)
    expect(groupTotal({ allyZoneSkill: true }, '呪文ダメージ', { attackType: 'spell', basePower: 1000 })).toBe(45)
    expect(groupTotal({ allyZoneElement: true }, '属性ダメージ')).toBe(60 + 45)
    expect(groupTotal({ allyZoneCrit: true, critKind: 'crit' }, '会心ダメージ')).toBe(69)
  })

  it('大魔道士が自分でゾーン：会心・暴走ダメージ+230%', () => {
    expect(groupTotal({ zone: true, job: 'daimadoushi', critKind: 'crit' }, '会心ダメージ')).toBe(230)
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

  it('フォースブラスト：属性ダメージに+125%（出典の計算表 デイン174%→299% と一致）', () => {
    expect(groupTotal({ job: 'makenshi', forceBlast: true }, '属性ダメージ')).toBe(60 + 125)
    expect(groupTotal({ job: 'makenshi', forceBlast: true }, '属性ダメージ', { bonuses: { elementPct: 74, slashMartialPct: 0, spellPct: 0, breathPct: 0, familyPct: 0 } })).toBe(199)
    expect(ratio({ job: 'makenshi', forceBlast: true }, {}, { element: 'none' })).toBeCloseTo(1, 5)
  })

  it('フォースチャージは無属性には乗らず、注意が出る', () => {
    const r = calculateDamage(input({ job: 'makenshi', forceChargeStage: 2 }, { element: 'none' }), target)
    expect(r.warnings.some((w) => w.includes('フォースチャージ'))).toBe(true)
  })

  it('ゴッドレイジ：斬撃ダメージ+40%＋こころ道・こころの上乗せ、騎士道精神：+40/50/60/70%', () => {
    expect(groupTotal({ job: 'godhand', godRage: true }, '斬撃・体技ダメージ')).toBe(77 + 40)
    expect(groupTotal({ job: 'godhand', godRage: true, godRageBonusPct: 75 }, '斬撃・体技ダメージ')).toBe(77 + 115)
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
    expect(ratio({ critKind: 'crit' })).toBeCloseTo(1.6, 2)
    expect(ratio({ critKind: 'crit', critTarget: 'multi' })).toBeCloseTo(1.8, 2)
  })

  it('会心ダメージ+5% は会心倍率に足し算（1.65倍）', () => {
    expect(ratio({ critKind: 'crit', critDamagePct: 5 })).toBeCloseTo(1.65, 2)
  })

  it('補助効果の会心ダメージアップは総ダメージに掛け算（1.6→2.24 / 2.88）', () => {
    expect(ratio({ critKind: 'crit', critUpStage: 1 })).toBeCloseTo(2.24, 2)
    expect(ratio({ critKind: 'crit', critUpStage: 2 })).toBeCloseTo(2.88, 2)
  })

  it('会心ダメージ+%にもテンションが掛かる', () => {
    expect(groupTotal({ critKind: 'crit', critDamagePct: 10, tension: 'p100' }, '会心ダメージ')).toBe(15)
  })

  it('守備力は無視しない（基礎ダメージは同じ式）', () => {
    const t = { ...target, defense: 2000 }
    const a = calculateDamage(input({ critKind: 'crit' }), t)
    const b = calculateDamage(input({}), t)
    expect(avg(a) / avg(b)).toBeCloseTo(1.6, 2)
  })

  it('呪文は「暴走」として計算し、倍率が未確認である注意を出す', () => {
    const r = calculateDamage(input({ critKind: 'crit' }, { attackType: 'spell', basePower: 1000 }), target)
    expect(r.breakdown.some((b) => b.label.startsWith('暴走'))).toBe(true)
    expect(r.warnings.some((w) => w.includes('暴走'))).toBe(true)
  })
})

describe('内訳の合計と計算の一致', () => {
  it('内訳の倍率をすべて掛けると、計算に使った合計倍率になる', () => {
    const r = calculateDamage(
      input({ tension: 'p50', job: 'makenshi', forceChargeStage: 2, ingaStage: 3, critKind: 'crit', critDamagePct: 12, critUpStage: 1, allyZoneElement: true }),
      target,
    )
    const total = r.breakdown.find((b) => b.label === '補正の合計倍率')!.value
    const product = r.breakdown
      .filter((b) => b.label !== '補正の合計倍率' && !b.label.startsWith('基礎'))
      .reduce((p, b) => p * b.value, 1)
    expect(product).toBeCloseTo(total, 9)
  })

  it('グループの合計＝テンション後の％＋足した％', () => {
    const r = calculateDamage(input({ tension: 'p20', allyZoneElement: true, job: 'makenshi', forceChargeStage: 1 }), target)
    for (const g of r.pctGroups) expect(g.total).toBe(g.scaled + g.extras.reduce((s, e) => s + e.pct, 0))
    expect(r.pctGroups.find((g) => g.label === '属性ダメージ')).toMatchObject({ base: 60, scaled: 72, total: 72 + 30 + 45 })
  })
})

describe('職業ごとのゾーンボーナス（出典: 9db.jp/dqwalk/data/18333）', () => {
  it('スキルダメージ系（ゴッドハンド・ドラゴン・時渡り）は+150%', () => {
    for (const job of ['godhand', 'dragon', 'tokiwatari'] as const)
      expect(groupTotal({ zone: true, job }, '斬撃・体技ダメージ')).toBe(115 + 150)
  })
  it('属性系（魔剣士・天地雷鳴士・魔弾の剣士）は全属性+150%', () => {
    for (const job of ['makenshi', 'tenchiRaimei', 'madan'] as const)
      expect(groupTotal({ zone: true, job }, '属性ダメージ')).toBe(90 + 150)
  })
  it('会心系（大魔道士・魔人）は会心・暴走+230%', () => {
    for (const job of ['daimadoushi', 'majin'] as const)
      expect(groupTotal({ zone: true, job, critKind: 'crit' }, '会心ダメージ')).toBe(230)
  })
  it('会心率系（大神官など）はダメージに影響しない', () => {
    expect(ratio({ zone: true, job: 'daishinkan' }, { zone: true })).toBeCloseTo(1, 5)
  })
})

describe('直撃・超会心', () => {
  it('直撃は守備力を無視（出典の例：攻撃1152・守備1500 → 基礎576）', () => {
    const t = { ...target, defense: 1500 }
    const r = calculateDamage(input({ direct: true }, { attackPower: 1152 }), t)
    expect(r.breakdown[0].value).toBe(576)
    const n = calculateDamage(input({}, { attackPower: 1152 }), t)
    expect(n.breakdown[0].value).toBe(201)
  })
  it('直撃は呪文には乗らず注意が出る', () => {
    const r = calculateDamage(input({ direct: true }, { attackType: 'spell', basePower: 1000 }), target)
    expect(r.warnings.some((w) => w.includes('直撃'))).toBe(true)
  })
  it('超会心は平均2.5倍、直撃と同時に起こる', () => {
    expect(ratio({ critKind: 'super' })).toBeCloseTo(2.5, 2)
    const t = { ...target, defense: 1500 }
    const both = avg(calculateDamage(input({ critKind: 'super', direct: true }), t))
    const directOnly = avg(calculateDamage(input({ direct: true }), t))
    expect(both / directOnly).toBeCloseTo(2.5, 2)
  })
})

describe('職業特性（追加分）', () => {
  it('フォースブレイク：属性攻撃に ×1.3 / ×1.6、無属性には乗らない', () => {
    expect(ratio({ job: 'daimadoushi', forceBreakStage: 1 })).toBeCloseTo(1.3, 2)
    expect(ratio({ job: 'daimadoushi', forceBreakStage: 2 })).toBeCloseTo(1.6, 2)
    expect(ratio({ job: 'daimadoushi', forceBreakStage: 2 }, {}, { element: 'none' })).toBeCloseTo(1, 5)
  })
  it('根絶やしマインド：系統ダメージ+の効果値を60%上昇（系統44% → 44 + 26）', () => {
    expect(groupTotal({ job: 'majin', nedayashiMind: true }, '系統特攻')).toBe(44 + 26)
    // こころ道で+120% → 上昇率180%
    expect(groupTotal({ job: 'majin', nedayashiMind: true, nedayashiBonusPct: 120 }, '系統特攻')).toBe(44 + 79)
  })
  it('根絶やし：効果値を300%上昇、マインドと合わせて最大480%（系統% × 5.8）', () => {
    expect(groupTotal({ job: 'majin', nedayashiSkill: true }, '系統特攻')).toBe(44 + 132)
    expect(groupTotal({ job: 'majin', nedayashiMind: true, nedayashiBonusPct: 120, nedayashiSkill: true }, '系統特攻')).toBe(44 + 79 + 132)
  })
  it('根絶やしは系統特攻が0%なら効果なし（注意を出す）', () => {
    const o = { bonuses: { elementPct: 60, slashMartialPct: 77, spellPct: 0, breathPct: 0, familyPct: 0 } }
    expect(ratio({ job: 'majin', nedayashiMind: true, nedayashiSkill: true }, {}, o)).toBeCloseTo(1, 5)
    expect(calculateDamage(input({ job: 'majin', nedayashiSkill: true }, o), target).warnings.some((w) => w.includes('根絶やし'))).toBe(true)
  })
  it('根絶やしとテンションは足し合わせる（系統% × (1.5 + 3.0)）', () => {
    expect(groupTotal({ job: 'majin', nedayashiSkill: true, tension: 'p100' }, '系統特攻')).toBe(66 + 132)
  })
  it('痛恨の一撃：会心1.6→2.1、超会心2.5→3.0、こころ道+50%で2.6／3.5（出典の比較表どおり）', () => {
    expect(ratio({ job: 'majin', tsukon: true, critKind: 'crit' })).toBeCloseTo(2.1, 2)
    expect(ratio({ job: 'majin', tsukon: true, critKind: 'super' })).toBeCloseTo(3.0, 2)
    expect(ratio({ job: 'majin', tsukon: true, critKind: 'crit', tsukonBonusPct: 50 })).toBeCloseTo(2.6, 2)
    expect(ratio({ job: 'majin', tsukon: true, critKind: 'super', tsukonBonusPct: 50 })).toBeCloseTo(3.5, 2)
  })
  it('ゴッドハンドの戦鬼解放：×1.35', () => {
    expect(ratio({ job: 'godhand', senkiKaiho: true })).toBeCloseTo(1.35, 2)
  })
  it('一覧にない職業（保存されていた古い値など）は「選ばない」と同じ', () => {
    expect(ratio({ job: 'battleMaster' as never, zone: true }, { zone: true })).toBeCloseTo(1, 5)
  })
  it('竜の血：攻撃力に足し算（5段階+60%）', () => {
    const r = calculateDamage(input({ job: 'dragon', ryuNoChiStage: 5 }, { attackPower: 1000 }), target)
    expect(r.breakdown[0].value).toBe(800) // 1000×1.6/2
  })
  it('飢餓・ドラゴニックバースト：斬撃は足し算、ブレスは掛け算', () => {
    expect(groupTotal({ job: 'dragon', kiga: true, ryuNoChiStage: 5 }, '斬撃・体技ダメージ')).toBe(77 + 50)
    expect(groupTotal({ job: 'dragon', dragonicBurst: true, burstAllyHpPct: 80 }, '斬撃・体技ダメージ')).toBe(77 + 50 + 240)
    const o = { attackType: 'breath' as const, basePower: 1000 }
    expect(ratio({ job: 'dragon', kiga: true, ryuNoChiStage: 4 }, {}, o)).toBeCloseTo(1.35, 2)
  })
})

describe('威力アップ系の補助効果（出典: 9db.jp/dqwalk/data/8805, 10251, 7368）', () => {
  const run = (b: Partial<DamageInput['buffs']>, e: Partial<BattleEffects> = {}, o: Partial<DamageInput> = {}) => {
    const base = input(e, o)
    return calculateDamage({ ...base, buffs: { ...base.buffs, ...b } }, target)
  }
  const total = (r: ReturnType<typeof run>, label: string) => r.pctGroups.find((g) => g.label === label)?.total
  it('スキル威力アップ：斬撃・体技（呪文・ブレス）ダメージに +20%/+40% を足す', () => {
    expect(total(run({ skillPowerStage: 2 }), '斬撃・体技ダメージ')).toBe(77 + 40)
    expect(total(run({ skillPowerStage: 1 }, {}, { attackType: 'spell', basePower: 1000 }), '呪文ダメージ')).toBe(20)
    expect(total(run({ skillPowerStage: 9 }), '斬撃・体技ダメージ')).toBe(77 + 40) // 上限2段階
  })
  it('斬撃・体技威力アップ：+20/40/60% を足す、呪文には乗らない', () => {
    expect(total(run({ slashMartialPowerStage: 3 }), '斬撃・体技ダメージ')).toBe(77 + 60)
    expect(total(run({ slashMartialPowerStage: 3 }, {}, { attackType: 'spell', basePower: 1000 }), '呪文ダメージ')).toBe(0)
  })
  it('おうえん +80%・プチおうえん +40%（ブレスにも）を足す', () => {
    expect(total(run({ ouen: 'full' }), '斬撃・体技ダメージ')).toBe(77 + 80)
    expect(total(run({ ouen: 'petit' }, {}, { attackType: 'breath', basePower: 1000 }), 'ブレスダメージ')).toBe(40)
  })
  it('全部足し算で、テンションは装備等の％だけに掛かる', () => {
    expect(total(run({ skillPowerStage: 2, slashMartialPowerStage: 3, ouen: 'full' }, { tension: 'p100' }), '斬撃・体技ダメージ')).toBe(115 + 40 + 60 + 80)
  })
  it('実測例：斬撃+45%にタンバリン（+40%）で約1.28倍、さらにウォークライ2段階（+40%）で約1.55倍（出典: 9db.jp/dqwalk/comment/430277）', () => {
    const o = { bonuses: { elementPct: 0, slashMartialPct: 45, spellPct: 0, breathPct: 0, familyPct: 0 } }
    const a = avg(run({}, {}, o))
    expect(avg(run({ skillPowerStage: 2 }, {}, o)) / a).toBeCloseTo(1.85 / 1.45, 2)
    expect(avg(run({ skillPowerStage: 2, slashMartialPowerStage: 2 }, {}, o)) / a).toBeCloseTo(2.25 / 1.45, 2)
  })
  it('保存されていた古い入力（新しい項目がない）でも動く', () => {
    const base = input()
    const { skillPowerStage: _a, slashMartialPowerStage: _b, ouen: _c, ...old } = base.buffs
    expect(calculateDamage({ ...base, buffs: old }, target).max).toBe(calculateDamage(base, target).max)
  })
})
