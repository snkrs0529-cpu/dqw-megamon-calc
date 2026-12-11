import { describe, expect, it } from 'vitest'
import raw from '../../../data/megamons.json'
import { parseMegamonFile } from '../data/megamonSchema'
import { applyScreenshot, buildMegamon, emptyBattle, emptyForm, formFromMegamon, mergeIntoFile, parseNumberInput, todayJst, type MegamonForm } from './megamonForm'

function filledForm(): MegamonForm {
  const f = emptyForm('2026-12-12')
  f.id = 'test-megamon'
  f.name = 'テストメガモン'
  f.eventName = 'テストイベント'
  f.sourceUrl = 'https://example.com/megamon'
  const b = f.battles[0]
  b.id = 'test-1'
  b.name = 'テストモンスター'
  b.family = 'スライム系'
  b.maxHp = '1,000,000'
  b.defense = '2200'
  for (const k of Object.keys(b.attackTypeResist) as (keyof typeof b.attackTypeResist)[]) b.attackTypeResist[k] = '×'
  for (const k of Object.keys(b.elementResist) as (keyof typeof b.elementResist)[]) b.elementResist[k] = '－'
  return f
}

describe('parseNumberInput', () => {
  it('カンマ・全角・「万」に対応する', () => {
    expect(parseNumberInput('1,000,000')).toBe(1_000_000)
    expect(parseNumberInput('１０００')).toBe(1000)
    expect(parseNumberInput('260万')).toBe(2_600_000)
    expect(parseNumberInput('0.5')).toBe(0.5)
  })
  it('空なら undefined、読めなければ NaN', () => {
    expect(parseNumberInput('  ')).toBeUndefined()
    expect(parseNumberInput('abc')).toBeNaN()
  })
})

describe('buildMegamon', () => {
  it('全部入っていれば、アプリが読めるデータになる', () => {
    const r = buildMegamon(filledForm())
    expect(r.issues.filter((i) => i.level === 'error')).toEqual([])
    expect(r.megamon?.battles[0].maxHp).toBe(1_000_000)
    expect(r.json?.needsReview).toBeUndefined()
    // megamons.json に入れてもチェックに通る
    expect(() => parseMegamonFile({ megamons: [r.json] })).not.toThrow()
  })

  it('空欄はエラーにして、JSONは作らない', () => {
    const f = filledForm()
    f.battles[0].maxHp = ''
    f.battles[0].elementResist.mera = ''
    const r = buildMegamon(f)
    expect(r.json).toBeNull()
    expect(r.issues).toContainEqual(expect.objectContaining({ level: 'error', where: expect.stringContaining('最大HP') }))
    expect(r.issues).toContainEqual(expect.objectContaining({ level: 'error', where: expect.stringContaining('メラ') }))
  })

  it('不自然な値は要確認にして、needsReview に一覧を入れる', () => {
    const f = filledForm()
    f.battles[0].maxHp = '5000' // HPが小さすぎる
    f.battles[0].elementMultipliers.gira = '3' // 大きすぎ
    f.battles[0].elementResist.gira = '◎'
    f.battles[0].defense = ''
    const r = buildMegamon(f)
    expect(r.json).not.toBeNull()
    const review = r.json?.needsReview as string[]
    expect(review.some((s) => s.includes('最大HP'))).toBe(true)
    expect(review.some((s) => s.includes('ギラ') && s.includes('大きすぎ'))).toBe(true)
    expect(review.some((s) => s.includes('守備力'))).toBe(true)
  })

  it('％のまま入れた倍率はエラー', () => {
    const f = filledForm()
    f.battles[0].elementMultipliers.gira = '120'
    const r = buildMegamon(f)
    expect(r.json).toBeNull()
    expect(r.issues).toContainEqual(expect.objectContaining({ level: 'error', message: expect.stringContaining('％') }))
  })

  it('記号と倍率が食い違えば要確認', () => {
    const f = filledForm()
    f.battles[0].elementResist.bagi = '◎'
    f.battles[0].elementMultipliers.bagi = '0.5'
    const r = buildMegamon(f)
    expect(r.issues).toContainEqual(expect.objectContaining({ level: 'warning', where: expect.stringContaining('バギ') }))
  })

  it('倍率だけ入れたら、記号は自動で決まる', () => {
    const f = filledForm()
    f.battles[0].elementResist.jibaria = ''
    f.battles[0].elementMultipliers.jibaria = '1.3'
    const r = buildMegamon(f)
    expect(r.megamon?.battles[0].elementResist.jibaria).toBe('◎')
    expect(r.megamon?.battles[0].elementMultipliers?.jibaria).toBe(1.3)
  })

  it('2連戦の設定と戦闘の並びが合わないとエラー', () => {
    const f = filledForm()
    f.twoBattles = true
    expect(buildMegamon(f).issues).toContainEqual(expect.objectContaining({ level: 'error', where: '2連戦' }))
    f.battles.push({ ...filledForm().battles[0], id: 'test-2', battle: 2 })
    expect(buildMegamon(f).issues.filter((i) => i.level === 'error')).toEqual([])
    f.twoBattles = false
    expect(buildMegamon(f).issues).toContainEqual(expect.objectContaining({ level: 'error', where: '2連戦' }))
  })

  it('IDの形・重複をチェックする', () => {
    const f = filledForm()
    f.id = 'テスト'
    f.battles.push({ ...filledForm().battles[0] })
    const r = buildMegamon(f)
    expect(r.issues).toContainEqual(expect.objectContaining({ where: 'メガモンID' }))
    expect(r.issues.some((i) => i.message.includes('重複'))).toBe(true)
  })
})

describe('既存データの読み込みと書き出し', () => {
  it('megamons.json の各メガモンをフォームに戻して組み立て直すと、同じデータになる', () => {
    for (const m of raw.megamons) {
      const r = buildMegamon(formFromMegamon(m))
      expect(r.issues.filter((i) => i.level === 'error')).toEqual([])
      expect(r.json).toEqual(m)
    }
  })

  it('同じidなら置き換え、新しいidなら追加', () => {
    const first = raw.megamons[0]
    const replaced = mergeIntoFile(raw, { ...first, name: '変更後' })
    expect(replaced.replaced).toBe(true)
    expect(replaced.file.megamons).toHaveLength(raw.megamons.length)
    const added = mergeIntoFile(raw, { ...first, id: 'brand-new' })
    expect(added.replaced).toBe(false)
    expect(added.file.megamons).toHaveLength(raw.megamons.length + 1)
    // 元のデータは変わらない
    expect(raw.megamons[0].name).toBe(first.name)
  })

  it('emptyBattle は戦闘番号を受け取る', () => {
    expect(emptyBattle(2).battle).toBe(2)
  })

  it('todayJst は日本時間の日付', () => {
    expect(todayJst(new Date('2026-12-11T20:00:00Z'))).toBe('2026-12-12')
  })
})

describe('applyScreenshot', () => {
  it('読めた値だけを入れ、倍率を入れた耐性の記号は空にする', () => {
    const f = filledForm()
    const b = applyScreenshot(f.battles[0], {
      name: 'デュラン',
      family: '悪魔系',
      maxHp: 1_400_000,
      attackTypeMultipliers: { slash: 0.5 },
      elementMultipliers: { gira: 1.2, mera: 0 },
    })
    expect(b.name).toBe('デュラン')
    expect(b.maxHp).toBe('1400000')
    expect(b.defense).toBe('2200') // 読めなかったものはそのまま
    expect(b.attackTypeMultipliers.slash).toBe('0.5')
    expect(b.attackTypeResist.slash).toBe('')
    expect(b.attackTypeResist.martial).toBe('×')
    expect(b.elementMultipliers.mera).toBe('0')
    // 組み立てると、記号は倍率から決まる
    f.battles[0] = b
    const r = buildMegamon(f)
    expect(r.megamon?.battles[0].elementResist.gira).toBe('◯')
    expect(r.megamon?.battles[0].elementResist.mera).toBe('無')
    expect(r.megamon?.battles[0].attackTypeResist.slash).toBe('×')
    // 元の入力は変わらない
    expect(f.battles[0]).not.toBe(filledForm().battles[0])
  })
})
