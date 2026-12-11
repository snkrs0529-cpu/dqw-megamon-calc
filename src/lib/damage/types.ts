// ダメージ計算で使う型定義（画面やデータの読み込みとは独立）

/** 攻撃の種類 */
export type AttackType = 'slash' | 'martial' | 'spell' | 'breath'

/** 9属性 */
export type Element9 =
  | 'mera'
  | 'gira'
  | 'io'
  | 'hyado'
  | 'bagi'
  | 'dein'
  | 'doruma'
  | 'jibaria'
  | 'zaba'

/** スキルの属性（無属性を含む） */
export type SkillElement = Element9 | 'none'

/** 耐性記号：◎大弱点 ◯弱点 －等倍 △耐性 ×極耐性 無無効 */
export type ResistSymbol = '◎' | '◯' | '－' | '△' | '×' | '無'

/** ためる系の種類 */
export type ChargeId = 'none' | 'chikaratame' | 'kiaitame' | 'superKiaitame' | 'yushaKiaitame' | 'ikiwosuikomu'

/** 計算対象（敵）の情報。倍率はすでに数値に変換済み */
export interface DamageTarget {
  maxHp: number
  defense: number
  elementMultipliers: Record<Element9, number>
  attackTypeMultipliers: Record<AttackType, number>
}

/** バフ・デバフの段階 */
export interface BuffState {
  /** 攻撃力アップ（マイナスは攻撃力ダウン）: -3〜3 */
  attackStage: number
  /** 攻撃呪文威力アップ（いわゆる攻撃魔力アップ）: 0〜3 */
  spellStage: number
  /** ブレス威力アップ: 0〜3 */
  breathStage: number
  /** 敵の守備力ダウン: 0〜3 */
  defenseDownStage: number
  /** 敵の特定属性耐性ダウン（スキルの属性と同じ属性）: 0〜2 */
  elementResistDownStage: number
  /** 敵の全属性耐性ダウン: 0〜2 */
  allElementResistDownStage: number
  /** ためる系 */
  charge: ChargeId
}

/** 与ダメージ増加（％で入力。12 なら +12%） */
export interface BonusState {
  elementPct: number
  slashMartialPct: number
  spellPct: number
  breathPct: number
  familyPct: number
}

export interface DamageInput {
  attackType: AttackType
  element: SkillElement
  /** 攻撃力（斬撃・体技で使用） */
  attackPower: number
  /** スキル倍率（％。250 なら 2.5 倍）。斬撃・体技で使用 */
  skillMultiplierPct: number
  /** 基礎威力（呪文・ブレスで使用。攻略サイトの「基礎威力」表の値） */
  basePower: number
  /** 呪文・ブレスのステ上限（任意。0 なら確認しない） */
  statCap: number
  /** 呪文なら攻撃魔力、ブレスなら攻撃力+きようさ（任意。上限チェック用） */
  statValue: number
  buffs: BuffState
  bonuses: BonusState
}

export interface DamageResult {
  min: number
  max: number
  /** 最大HPに対する割合（％） */
  hpPercentMin: number
  hpPercentMax: number
  /** 撃破に必要な回数（最良〜最悪） */
  hitsToKillBest: number
  hitsToKillWorst: number
  /** 注意書き（計算に影響する前提など） */
  warnings: string[]
  /** 掛け合わせた倍率の内訳（表示用） */
  breakdown: { label: string; value: number }[]
}
