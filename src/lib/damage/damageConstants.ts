// =============================================================================
// ダメージ計算の設定値（ここだけ直せば計算結果が変わるように、全部この1ファイルに集約）
//
// 出典はすべて攻略サイト「みんドラ（9db.jp）」の独自検証です。公式の値ではありません。
// 「未確認」と書いた値は、出典が見つからなかったか確証がないため仮置きしたものです。
// README の「未確認事項」にも同じ内容を書いています。
// 調査日: 2026-12-11
// =============================================================================

import type { ChargeId, ResistSymbol } from './types'

// -----------------------------------------------------------------------------
// 1. 物理（斬撃・体技）の基礎ダメージ
// 出典: https://9db.jp/dqwalk/data/3447 （守備力の計算方法）
//   「通常攻撃ダメージ ＝ 自身の攻撃力/2 - 敵の守備力/4」
// -----------------------------------------------------------------------------
export const PHYSICAL_ATTACK_COEF = 1 / 2
export const PHYSICAL_DEFENSE_COEF = 1 / 4

// -----------------------------------------------------------------------------
// 2. 乱数の幅
// 物理 出典: https://9db.jp/dqwalk/data/3447 「乱数幅 = 基礎ダメージ÷16+1」
//   → 基礎ダメージ ± floor(基礎ダメージ/16 + 1) として扱う。
//   （同ページの実測例: 攻撃力500・守備力548 → 105〜121。この式と一致）
// 呪文・ブレス 出典: https://9db.jp/dqwalk/data/4039
//   「基礎最高（最低）ダメージ = 基礎威力±(基礎威力×6%)」
// -----------------------------------------------------------------------------
export const PHYSICAL_RANDOM_DIVISOR = 16
export const PHYSICAL_RANDOM_ADD = 1
export const MAGIC_RANDOM_RATE = 0.06

// -----------------------------------------------------------------------------
// 3. 補正どうしの掛け合わせ方
// 出典: https://9db.jp/dqwalk/data/3447 / https://9db.jp/dqwalk/data/4039
//   「各項目を乗算」「各項目内の効果は加算」
//   → 斬撃・体技ダメ / 属性ダメ / 系統ダメ はそれぞれ (1 + 合計%) にして掛け算。
//     同じ項目の中（例: 属性ダメ+10% と +5%）は足し算（＝入力欄に合計値を入れる）。
// 'multiply' 以外は今のところ使っていない（切り替え用に残している）。
// -----------------------------------------------------------------------------
export const COMBINE_BETWEEN_GROUPS: 'multiply' | 'add' = 'multiply'

// -----------------------------------------------------------------------------
// 4. 耐性記号 → 倍率（記号しか分からないときの代表値）
// 記号の区分は 9db.jp の表記に合わせた（https://9db.jp/dqwalk/data/3082）:
//   大弱点＝1.25倍以上 / 極耐性(超耐性)＝0.75倍未満 / 無効＝ゲーム内の「無効」
// ただし「記号1つ ↔ 倍率1つ」の対応は公式にも攻略サイトにも存在しない。
// 下の値は代表値として【未確認・仮置き】。データに実測倍率（multipliers）があればそちらを優先する。
// -----------------------------------------------------------------------------
export const RESIST_SYMBOL_MULTIPLIER: Record<ResistSymbol, number> = {
  '◎': 1.5, // 未確認（仮置き）
  '◯': 1.2, // 未確認（仮置き）
  '－': 1.0,
  '△': 0.8, // 未確認（仮置き）
  '×': 0.5, // 未確認（仮置き）
  無: 0,
}

/**
 * 実測倍率 → 記号 の判定ライン（データの整合性チェック用）
 * 出典: https://9db.jp/dqwalk/data/3082 （みんドラでの表記方法）
 *   大弱点: 1.25倍以上 / 極耐性: 0.75倍未満。
 *   弱点・等倍・耐性の境目はゲーム内表示ライン（弱点105%以上、等倍95%以上105%未満）を使用。
 */
export const RESIST_SYMBOL_THRESHOLDS = {
  greatWeak: 1.25,
  weak: 1.05,
  neutral: 0.95,
  resist: 0.75,
} as const

// -----------------------------------------------------------------------------
// 5. バフ・デバフの段階ごとの効果
// 出典: https://9db.jp/dqwalk/data/8805 （バトル中のアイコンについて）
// -----------------------------------------------------------------------------
/** 攻撃力が増える/減る: 1段階 20%、2段階 40%、3段階 60% */
export const ATTACK_PER_STAGE = 0.2
export const ATTACK_STAGE_MIN = -3
export const ATTACK_STAGE_MAX = 3

/** 攻撃呪文威力が増える: 1段階 20%、2段階 40%、3段階 60% */
export const SPELL_POWER_PER_STAGE = 0.2
export const SPELL_STAGE_MAX = 3

/** ブレス威力が増える: 1段階 20%、2段階 40%、3段階 60% */
export const BREATH_POWER_PER_STAGE = 0.2
export const BREATH_STAGE_MAX = 3

/** 守備力が減る: 1段階 20%、2段階 40%、3段階 60% */
export const DEFENSE_DOWN_PER_STAGE = 0.2
export const DEFENSE_DOWN_STAGE_MAX = 3

/** 特定の属性耐性が減る: 1段階 30%、2段階 60% */
export const ELEMENT_RESIST_DOWN_PER_STAGE = 0.3
export const ELEMENT_RESIST_DOWN_STAGE_MAX = 2

/** 全属性耐性が減る: 1段階 20%、2段階 40% */
export const ALL_ELEMENT_RESIST_DOWN_PER_STAGE = 0.2
export const ALL_ELEMENT_RESIST_DOWN_STAGE_MAX = 2

/**
 * 属性耐性ダウンの効き方。
 * 「全属性耐性1段階ダウン → 属性ダメージ1.2倍、2段階 → 1.4倍」という記載から
 *   最終倍率 = 敵の属性倍率 × (1 + ダウン量)
 * として扱う。
 *   出典: https://yukishiba121.com/dq7/dq7-dm/ （デスマシーン攻略「属性ダメージ1段階1.2倍/2段階1.4倍」）
 * 【未確認】特定属性ダウンと全属性ダウンを同時にかけたときの合算方法（足し算と仮定）。
 * 【未確認】「無効（倍率0）」の属性にダウンをかけた場合（0のままと仮定）。
 */
export const RESIST_DOWN_MODE = 'multiplyOnePlus' as const

// -----------------------------------------------------------------------------
// 6. ためる系（次の1回だけ威力が上がる）
// 出典:
//   きあいため 2倍（斬撃・体技）… https://9db.jp/dqwalk/data/8805 「斬撃･体技威力が2倍になる」
//   いきをすいこむ 2倍（ブレス）… https://9db.jp/dqwalk/data/8805 「ブレス威力が2倍になる」
//   ちからため 1.5倍 … https://game8.jp/dqwalk/491790
//   超きあいため 2.25倍 … https://game8.jp/dqwalk/517458
//   勇者のきあいため 2.3倍 … https://game8.jp/dqwalk/753780
// 【未確認】他の補正と掛け算か足し算か（掛け算と仮定）。
// -----------------------------------------------------------------------------
export interface ChargeOption {
  id: ChargeId
  label: string
  multiplier: number
  /** この倍率が乗る攻撃の種類 */
  appliesTo: ('slash' | 'martial' | 'spell' | 'breath')[]
}

export const CHARGE_OPTIONS: ChargeOption[] = [
  { id: 'none', label: 'なし', multiplier: 1, appliesTo: ['slash', 'martial', 'spell', 'breath'] },
  { id: 'chikaratame', label: 'ちからため ×1.5', multiplier: 1.5, appliesTo: ['slash', 'martial'] },
  { id: 'kiaitame', label: 'きあいため ×2', multiplier: 2, appliesTo: ['slash', 'martial'] },
  { id: 'superKiaitame', label: '超きあいため ×2.25', multiplier: 2.25, appliesTo: ['slash', 'martial'] },
  { id: 'yushaKiaitame', label: '勇者のきあいため ×2.3', multiplier: 2.3, appliesTo: ['slash', 'martial'] },
  { id: 'ikiwosuikomu', label: 'いきをすいこむ ×2（ブレス）', multiplier: 2, appliesTo: ['breath'] },
]

// -----------------------------------------------------------------------------
// 7. 守備力が不明なときの既定値
// 出典: https://9db.jp/dqwalk/data/3778 （最強火力ランキングの計算条件「守備力 汎用：1500」）
// -----------------------------------------------------------------------------
export const DEFAULT_DEFENSE = 1500

// -----------------------------------------------------------------------------
// 8. 端数処理
// 【未確認】ゲーム内の端数処理の位置。最終ダメージを切り捨てとして扱う。
// -----------------------------------------------------------------------------
export const ROUNDING = 'floor' as const
