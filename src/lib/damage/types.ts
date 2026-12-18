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
  /** スキル威力アップ（斬撃・体技・呪文・ブレスすべて）: 0〜2 */
  skillPowerStage?: number
  /** 斬撃・体技威力アップ: 0〜3 */
  slashMartialPowerStage?: number
  /** おうえん（守護天使）: なし / プチおうえん 40% / おうえん 80% */
  ouen?: 'none' | 'petit' | 'full'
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

/** テンション（p=プラス、m=マイナス。p100 はスーパーハイテンション） */
export type TensionId = 'none' | 'p5' | 'p20' | 'p50' | 'p100' | 'm5' | 'm20' | 'm50' | 'm100'

/** 職業（特級職） */
export type JobId =
  | 'none'
  | 'godhand'
  | 'daimadoushi'
  | 'daishinkan'
  | 'ninja'
  | 'makenshi'
  | 'mamoribito'
  | 'dragon'
  | 'tenchiRaimei'
  | 'majin'
  | 'tokiwatari'
  | 'madan'

/** 会心の種類 */
export type CritKind = 'none' | 'crit' | 'super'

/** テンション・ゾーン・職業特性・会心など */
export interface BattleEffects {
  tension: TensionId
  /** 自分がゾーン状態（職業ボーナスは job から自動で決まる） */
  zone: boolean
  /** ゾーン状態の味方に「スキルダメージ+45%」の職業がいる */
  allyZoneSkill: boolean
  /** ゾーン状態の味方に「全属性ダメージ+45%」の職業がいる */
  allyZoneElement: boolean
  /** ゾーン状態の味方に「会心・暴走ダメージ+69%」の職業がいる */
  allyZoneCrit: boolean
  job: JobId

  /** 直撃（敵の守備力を無視。斬撃・体技のみ） */
  direct: boolean
  /** 会心（呪文は暴走）の種類 */
  critKind: CritKind
  /** 単体1回攻撃か、全体・多段か（会心の基本倍率が変わる） */
  critTarget: 'single' | 'multi'
  /** 装備・こころの「会心ダメージ+○%」（呪文は暴走ダメージ） */
  critDamagePct: number
  /** 補助効果「会心ダメージアップ」の段階 0〜2 */
  critUpStage: number

  // --- 魔剣士 ---
  ingaStage: number
  forceChargeStage: number
  /** フォースブラスト（全属性ダメージ+125%の一撃） */
  forceBlast: boolean
  // --- ゴッドハンド ---
  godRage: boolean
  /** レイジの威力をこころ道・こころで上乗せした分（％） */
  godRageBonusPct: number
  kishidouStage: number
  /** 戦鬼解放 */
  senkiKaiho: boolean
  // --- 大魔道士 ---
  forceBreakStage: number
  // --- 魔人 ---
  tsukon: boolean
  /** 痛恨の一撃の会心ダメージ倍率をこころ道で上乗せした分（％） */
  tsukonBonusPct: number
  nedayashiMind: boolean
  /** 根絶やしマインドの系統ダメージ倍率をこころ道で上乗せした分（％） */
  nedayashiBonusPct: number
  nedayashiSkill: boolean
  // --- ドラゴン ---
  ryuNoChiStage: number
  kiga: boolean
  dragonicBurst: boolean
  /** ドラゴニックバースト：自分以外の味方の残りHP（％） */
  burstAllyHpPct: number

  /** そのほかの職業特性など（別枠の掛け算、％） */
  otherTraitPct: number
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
  /** テンション・ゾーン・職業特性・会心（省略時はすべて「なし」） */
  effects?: BattleEffects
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
  /** 与ダメ増加％のグループごとの内訳（装備・こころの％ → テンション等 → 特性などを足した合計） */
  pctGroups: { label: string; base: number; scaled: number; extras: { label: string; pct: number }[]; total: number }[]
}
