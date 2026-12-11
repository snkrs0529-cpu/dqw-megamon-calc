import { describe, expect, it } from 'vitest'
import raw from '../../../data/megamons.json'
import { multiplierToSymbol } from '../damage/resistance'
import { ATTACK_TYPE_KEYS, ELEMENT_KEYS, parseMegamonFile, toDamageTarget } from './megamonSchema'

const minimalBattle = {
  id: 'test-1',
  name: 'テストモンスター',
  battle: 1,
  family: 'スライム系',
  maxHp: 500000,
  attackTypeResist: { slash: '－', martial: '－', spell: '－', breath: '－' },
  elementResist: {
    mera: '－', gira: '－', io: '－', hyado: '－', bagi: '◎',
    dein: '－', doruma: '－', jibaria: '－', zaba: '無',
  },
}
const minimalFile = {
  megamons: [
    {
      id: 'test',
      name: 'テスト',
      eventName: 'テストイベント',
      sourceUrl: 'https://example.com/',
      updatedAt: '2026-12-11',
      battles: [minimalBattle],
    },
  ],
}

describe('data/megamons.json', () => {
  const data = parseMegamonFile(raw)

  it('スキーマのチェックに通る', () => {
    expect(data.megamons.length).toBeGreaterThan(0)
  })

  it('実測倍率と耐性記号が食い違っていない', () => {
    for (const m of data.megamons) {
      for (const b of m.battles) {
        for (const k of ELEMENT_KEYS) {
          const v = b.elementMultipliers?.[k]
          if (v !== undefined) expect(`${b.name} ${k}: ${multiplierToSymbol(v)}`).toBe(`${b.name} ${k}: ${b.elementResist[k]}`)
        }
        for (const k of ATTACK_TYPE_KEYS) {
          const v = b.attackTypeMultipliers?.[k]
          if (v !== undefined)
            expect(`${b.name} ${k}: ${multiplierToSymbol(v)}`).toBe(`${b.name} ${k}: ${b.attackTypeResist[k]}`)
        }
      }
    }
  })
})

describe('スキーマ', () => {
  it('守備力を省略すると既定値1500・推定フラグtrue', () => {
    const f = parseMegamonFile(minimalFile)
    const b = f.megamons[0].battles[0]
    expect(b.defense).toBe(1500)
    expect(b.defenseEstimated).toBe(true)
  })

  it('実測倍率が無ければ記号の代表値で計算用データを作る', () => {
    const t = toDamageTarget(parseMegamonFile(minimalFile).megamons[0].battles[0])
    expect(t.elementMultipliers.mera).toBe(1)
    expect(t.elementMultipliers.bagi).toBe(1.5)
    expect(t.elementMultipliers.zaba).toBe(0)
    expect(t.measured).toBe(false)
  })

  it('知らない耐性記号はエラー', () => {
    const bad = structuredClone(minimalFile)
    ;(bad.megamons[0].battles[0].elementResist as Record<string, string>).mera = '○○'
    expect(() => parseMegamonFile(bad)).toThrow(/elementResist\.mera/)
  })

  it('必須項目（最大HP）が無いとエラー', () => {
    const bad = structuredClone(minimalFile) as { megamons: { battles: Record<string, unknown>[] }[] }
    delete bad.megamons[0].battles[0].maxHp
    expect(() => parseMegamonFile(bad)).toThrow(/maxHp/)
  })

  it('IDが重複するとエラー', () => {
    const dup = { megamons: [minimalFile.megamons[0], minimalFile.megamons[0]] }
    expect(() => parseMegamonFile(dup)).toThrow(/重複/)
  })

  it('3戦目はエラー', () => {
    const bad = structuredClone(minimalFile)
    ;(bad.megamons[0].battles[0] as { battle: number }).battle = 3
    expect(() => parseMegamonFile(bad)).toThrow()
  })
})
