import { describe, expect, it } from 'vitest'
import raw from '../../../data/megamons.json'
import rawOverrides from '../../../data/overrides.json'
import { parseMegamonFile } from './megamonSchema'
import { applyOverrides } from './overrides'

describe('data/overrides.json', () => {
  it('今のファイルを重ねても、データのチェックに通る', () => {
    expect(() => parseMegamonFile(applyOverrides(raw, rawOverrides))).not.toThrow()
  })
})

describe('applyOverrides', () => {
  const ov = (o: unknown) => ({ overrides: o })

  it('手で直した値が、元の値より優先される', () => {
    const out = parseMegamonFile(
      applyOverrides(
        raw,
        ov({
          'genkai-no-shokou': {
            eventName: '直したイベント名',
            battles: { duran: { maxHp: 1_500_000, elementResist: { mera: '△' }, elementMultipliers: { mera: 0.8 } } },
          },
        }),
      ),
    )
    const m = out.megamons.find((x) => x.id === 'genkai-no-shokou')!
    const duran = m.battles.find((b) => b.id === 'duran')!
    expect(m.eventName).toBe('直したイベント名')
    expect(duran.maxHp).toBe(1_500_000)
    expect(duran.elementResist.mera).toBe('△')
    expect(duran.elementMultipliers?.mera).toBe(0.8)
    // 書いていない属性はそのまま
    expect(duran.elementResist.gira).toBe('◯')
    expect(duran.elementMultipliers?.gira).toBe(1.2)
  })

  it('元のデータは書き換えない', () => {
    const before = JSON.stringify(raw)
    applyOverrides(raw, ov({ 'genkai-no-shokou': { name: 'x' } }))
    expect(JSON.stringify(raw)).toBe(before)
  })

  it('存在しない id はエラー（打ち間違いに気づけるように）', () => {
    expect(() => applyOverrides(raw, ov({ 'no-such': { name: 'x' } }))).toThrow(/no-such/)
    expect(() => applyOverrides(raw, ov({ 'genkai-no-shokou': { battles: { nope: { maxHp: 1 } } } }))).toThrow(/nope/)
  })

  it('形が違えばエラー', () => {
    expect(() => applyOverrides(raw, { overrides: [] })).toThrow(/overrides\.json/)
  })
})
