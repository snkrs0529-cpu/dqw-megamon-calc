// =============================================================================
// ダメージ計算の設定値（ここだけ直せば計算結果が変わるように、全部この1ファイルに集約）
//
// 出典はすべて攻略サイト「みんドラ（9db.jp）」の独自検証です。公式の値ではありません。
// 「未確認」と書いた値は、出典が見つからなかったか確証がないため仮置きしたものです。
// README の「未確認事項」にも同じ内容を書いています。
// 調査日: 2026-12-11
// =============================================================================

import type { BattleEffects, ChargeId, JobId, ResistSymbol, TensionId } from './types'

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

/** スキル威力が増える: 1段階 20%、2段階 40%（斬撃・体技・呪文・ブレスすべて） */
export const SKILL_POWER_PER_STAGE = 0.2
export const SKILL_POWER_STAGE_MAX = 2

/** 斬撃・体技威力が増える: 1段階 20%、2段階 40%、3段階 60% */
export const SLASH_MARTIAL_POWER_PER_STAGE = 0.2
export const SLASH_MARTIAL_POWER_STAGE_MAX = 3

/**
 * おうえん（守護天使）: 斬撃・体技・じゅもん威力・ブレス威力が 80% 増える（1ターン、戦闘中1回）
 * プチおうえん: 40%
 * 出典: https://9db.jp/dqwalk/data/8805 の状態変化の表（おうえん 80%）、
 *       ゲームエイトのスキル一覧（おうえん 80% / プチおうえん 40%）
 */
export const OUEN_PCT = { none: 0, petit: 40, full: 80 } as const

// スキル威力アップ・斬撃体技威力アップ・おうえんは、別枠の掛け算ではなく
// 「斬撃・体技（呪文・ブレス）ダメージ+○%」の合計に足し算される。テンション・ゾーンの倍率は掛からない。
// 出典: https://9db.jp/dqwalk/data/10251 （守護天使：おうえんは各スキルアップ補正に「加算」、検証あり）
//        https://9db.jp/dqwalk/data/7368 （ウォークライ＝斬撃･体技威力UPは斬撃･体技ダメージ倍率に加算）
//        https://9db.jp/dqwalk/comment/430277 （タンバリン＋ウォークライの実測が加算の計算と一致）
//        https://github.com/AruDqw/dqw-damege-calc （斬体合計 = 100 + 斬体×テンション + スキルUP + 斬体UP + おうえん + …）
// 【未確認】攻撃呪文威力アップ・ブレス威力アップ（上の SPELL/BREATH_POWER）は今も別枠の掛け算のまま。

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

// -----------------------------------------------------------------------------
// 9. テンション
// 出典: https://9db.jp/dqwalk/data/15380 （バトルの特殊効果・テンションの解説、2025/6/10 時点の検証）
//   装備・こころの「+○%」の特殊効果（斬撃・体技/じゅもん/ブレスダメージ、属性・系統ダメージ、
//   会心ダメージなど）が、テンションに応じて次の倍率になる。ステータス（ちから+50 など）は変わらない。
//     +5: 1.1倍 / +20: 1.2倍 / +50: 1.3倍 / +100(スーパーハイテンション): 1.5倍
//     -5: 0.5倍 / -20: 0.35倍 / -50: 0.2倍 / -100: 0.05倍
//   検証例: 斬撃+77% → テンション+5で+84%、4段階で+115%、-100で+3% （小数は切り捨て）
// 【未確認】マイナスの％（例: デイン属性ダメージ-11%）の端数処理（0に近づく方向に切り捨てと仮定）。
// 【未確認】職業固有特性で増える％（フォースチャージなど）にもテンションが掛かるか（掛からないと仮定）。
// -----------------------------------------------------------------------------
export interface TensionOption {
  id: TensionId
  label: string
  factor: number
}

export const TENSION_OPTIONS: TensionOption[] = [
  { id: 'none', label: 'なし', factor: 1 },
  { id: 'p5', label: '+5', factor: 1.1 },
  { id: 'p20', label: '+20', factor: 1.2 },
  { id: 'p50', label: '+50', factor: 1.3 },
  { id: 'p100', label: 'SHT', factor: 1.5 },
  { id: 'm5', label: '-5', factor: 0.5 },
  { id: 'm20', label: '-20', factor: 0.35 },
  { id: 'm50', label: '-50', factor: 0.2 },
  { id: 'm100', label: '-100', factor: 0.05 },
]

// -----------------------------------------------------------------------------
// 10. 職業とゾーン
// 出典: https://9db.jp/dqwalk/data/18333 （スキルの効果・ゾーンの解説）
//   ・自分がゾーン状態: テンションと同じ「+○%」の特殊効果が1.5倍（斬撃+77%→+115%）
//   ・テンションとは重ねがけされず、高い方だけが適用（テンション-100の0.05倍もゾーンで上書き）
//   ・職業ボーナス（自分がゾーン／ゾーン中の味方から）は職業ごとに次の4種類:
//       スキルダメージ +150% / +45%   … ゴッドハンド・ドラゴン・時渡りの剣士
//       全属性ダメージ +150% / +45%   … 魔剣士・天地雷鳴士・魔弾の剣士
//       会心・暴走ダメージ +230% / +69% … 大魔道士・魔人
//       会心・暴走率 +40% / +12%      … 大神官・ニンジャ・守り人（ダメージ計算には影響なし）
//   （上級職にも同じ4種類のボーナスがあるが、このアプリでは特級職だけを扱う）
//   ・同じ職業どうしのボーナスは重ならない
// 【未確認】職業ボーナスを足す順番（1.5倍した後に足すと仮定。出典の「別に加算」から）。
// 【未確認】「スキルダメージ」が呪文・ブレスにも同じように足されるか（足されると仮定）。
// -----------------------------------------------------------------------------
export const ZONE_EFFECT_FACTOR = 1.5

export type ZoneBonusKind = 'skill' | 'element' | 'crit' | 'rate'

export interface JobOption {
  id: JobId
  label: string
  /** ゾーンの職業ボーナスの種類 */
  zone: ZoneBonusKind | null
}

export const JOBS: JobOption[] = [
  { id: 'none', label: '選ばない', zone: null },
  { id: 'godhand', label: 'ゴッドハンド', zone: 'skill' },
  { id: 'daimadoushi', label: '大魔道士', zone: 'crit' },
  { id: 'daishinkan', label: '大神官', zone: 'rate' },
  { id: 'ninja', label: 'ニンジャ', zone: 'rate' },
  { id: 'makenshi', label: '魔剣士', zone: 'element' },
  { id: 'mamoribito', label: '守り人', zone: 'rate' },
  { id: 'dragon', label: 'ドラゴン', zone: 'skill' },
  { id: 'tenchiRaimei', label: '天地雷鳴士', zone: 'element' },
  { id: 'majin', label: '魔人', zone: 'crit' },
  { id: 'tokiwatari', label: '時渡りの剣士', zone: 'skill' },
  { id: 'madan', label: '魔弾の剣士', zone: 'element' },
]

export const ZONE_SELF_BONUS_PCT: Record<Exclude<ZoneBonusKind, 'rate'>, number> = { skill: 150, element: 150, crit: 230 }
export const ZONE_ALLY_BONUS_PCT: Record<Exclude<ZoneBonusKind, 'rate'>, number> = { skill: 45, element: 45, crit: 69 }

export function jobOption(id: JobId): JobOption {
  return JOBS.find((j) => j.id === id) ?? JOBS[0]
}

// -----------------------------------------------------------------------------
// 11. 職業固有特性（ダメージに関わり、効き方が分かっているもの）
// 魔剣士（出典: https://9db.jp/dqwalk/data/9459 の計算表、https://9db.jp/dqwalk/data/15199）
//   因果: 別枠の補正が 1段階ごとに+20%（1段 ×1.2 … 6段 ×2.2）
//   フォースチャージ: 属性ダメージに 1段階ごとに+30%（30〜180%）
//   フォースブラスト: 全属性ダメージ+125%（出典: https://9db.jp/dqwalk/data/8731 のスキル説明
//     「自分の全属性ダメージを125%上昇させた強力な一撃を放つ」。9459 の計算表のデイン補正 174%→299% とも一致）
// ゴッドハンド（出典: https://9db.jp/dqwalk/data/15199 「レイジ威力UP（通常40%）こころ道+75% こころ+25%」、
//                    https://9db.jp/dqwalk/data/9459）
//   ゴッドレイジ: 斬撃・体技ダメージに 40% ＋ こころ道・こころの上乗せ分 を足す
//   騎士道精神: 斬撃・体技ダメージに 1段 +40% / 2段 +50% / 3段 +60% / 4段 +70%
// 戦鬼解放（出典: https://9db.jp/dqwalk/data/5687 高位バトマスの戦鬼解放 ×1.35。
//          ゴッドハンドでも使える特性として https://9db.jp/dqwalk/data/9459 の比較表に載っている）
//   ゴッドハンドでも ×1.35 で合っていることをユーザーがゲーム内で確認済み（2026/12/12）。
// 大魔道士（出典: https://9db.jp/dqwalk/data/9461 、2026/3 の大魔道士強化後の値は
//          みんドラ質問掲示板 https://9db.jp/dqwalk/comment/2092019 の回答による）
//   フォースブレイク: 属性ダメージ（属性付きの攻撃）に 1段階 ×1.3 / 2段階 ×1.6（強化前は ×1.2 / ×1.4）
// 魔人（出典: https://9db.jp/dqwalk/data/8888 、https://9db.jp/dqwalk/data/15199）
//   痛恨の一撃: スキルの会心・超会心の倍率に +50% を足す（会心でも超会心でも同じ）。こころ道で最大+50%上乗せ
//               （合計で最大+100%）。比較表: 会心 1.6→2.1→2.6倍、超会心 2.5→3.0→3.5倍（超魔道で強化時）。
//               通常攻撃とブレスの会心は対象外
//   根絶やしマインド: 「系統ダメージ+」の効果値を 60% 上昇させる（こころ道・超魔道で最大+120%を加算）
//   根絶やし（固有スキル）: 「系統ダメージ+」の効果値を 300% 上昇させる
//     → 系統ダメージ+○% に「1 + 上昇分の合計」を掛ける（+○%そのものを足すのではない）。
//       テンションとは足し合わせる: 系統% × (テンション倍率 + 根絶やしの上昇分)
//       （出典: 8888 の解説「系統ダメージUP効果を60%上昇」、
//        https://github.com/AruDqw/dqw-damege-calc の式「系統合計 = 系統% × (T + 根絶やし%) + 100」）
// ドラゴン（出典: https://9db.jp/dqwalk/data/11150 、2025/7 の強化後）
//   竜の血: 攻撃力 2段 +10% / 3段 +20% / 4段 +40% / 5段 +60%（バイキルトなどの攻撃力アップと足し算）
//   飢餓: 斬撃・体技・ブレスダメージ 1〜3段 +25% / 4段 +35% / 5段 +50%
//         （斬撃・体技は他のダメージ増加と足し算、ブレスは掛け算）
//   ドラゴニックバースト: 斬撃・体技・ブレスダメージ +50% ＋ 自分以外の味方の残りHP(%)×3（最大+300%）
// 【未確認】飢餓の2〜3段階の値（1段階と同じ+25%と仮定）。
// 【未確認】ドラゴニックバーストの％が足し算か掛け算か（飢餓と同じく、斬撃・体技は足し算、ブレスは掛け算と仮定）。
// 【未確認】ゴッドレイジ・騎士道精神がブレスにも乗るか（乗せていない）。
// 【未確認】職業特性で足す％にテンション・ゾーンが掛かるか（掛からないと仮定）。
// 【未確認】ここにない特性（剣魔合一、魔響の詠唱、天地雷鳴士・時渡りの剣士・魔弾の剣士の特性など）。
//           画面の「そのほかの職業特性」欄に別枠の％として入れてもらう。
// -----------------------------------------------------------------------------
export const INGA_STAGE_MAX = 6
export const INGA_PER_STAGE = 0.2
export const FORCE_CHARGE_STAGE_MAX = 6
export const FORCE_CHARGE_ELEMENT_PCT_PER_STAGE = 30
export const FORCE_BLAST_ELEMENT_PCT = 125
export const GOD_RAGE_SLASH_MARTIAL_PCT = 40
/** 騎士道精神の段階ごとの斬撃ダメージ（％、添字＝段階） */
export const KISHIDOU_SLASH_MARTIAL_PCT = [0, 40, 50, 60, 70]
export const SENKI_KAIHO_FACTOR = 1.35
export const FORCE_BREAK_FACTORS = [1, 1.3, 1.6]
export const TSUKON_CRIT_PCT = 50
/** 根絶やしマインド：系統ダメージ+の効果値を何%上昇させるか */
export const NEDAYASHI_MIND_RATE_PCT = 60
/** 根絶やし（固有スキル）：系統ダメージ+の効果値を何%上昇させるか */
export const NEDAYASHI_SKILL_RATE_PCT = 300
/** 竜の血の段階ごとの攻撃力アップ（％、添字＝段階） */
export const RYU_NO_CHI_ATTACK_PCT = [0, 0, 10, 20, 40, 60]
/** 飢餓の竜の血の段階ごとのダメージアップ（％、添字＝段階。0段階でも飢餓なら1段階扱い） */
export const KIGA_PCT = [25, 25, 25, 25, 35, 50]
export const DRAGONIC_BURST_BASE_PCT = 50
export const DRAGONIC_BURST_PER_HP_PCT = 3

// -----------------------------------------------------------------------------
// 12. 会心の一撃・超会心・魔力の暴走・直撃
// 出典: https://9db.jp/dqwalk/data/17200 （会心ダメージの発生率・威力を上げるコツ）
//        https://9db.jp/dqwalk/data/6582 （超会心の倍率｜会心のダメージ計算式）
//        https://9db.jp/dqwalk/data/8232 （バトルの特殊効果「直撃」）
//   ・会心倍率: 単体1回 1.6倍 / 全体・多段 1.6〜2.0倍（平均1.8倍）/ 超会心 2.3〜2.7倍（平均2.5倍）
//   ・計算式: 基礎ダメージ（攻撃力/2 − 守備力/4）× スキル倍率 × 会心倍率 × 各種補正
//   ・装備・こころの「会心ダメージ+○%」は会心倍率に足し算（1.6 + 5% = 1.65倍）
//   ・補助効果「会心ダメージアップ」は総ダメージに掛け算（1段階 ×1.4 / 2段階 ×1.8）
//   ・直撃: 敵の守備力を無視（基礎ダメージの守備力の項が0）。別の倍率はない。会心と同時に起こる
// 【未確認】魔力の暴走（呪文）の倍率。会心と同じと仮定。
// 【未確認】超会心の倍率は平均値（2.5倍）を使う。超会心のときの会心ダメージ+%の扱いは会心と同じと仮定。
// -----------------------------------------------------------------------------
export const CRIT_MULTIPLIER_SINGLE = 1.6
export const CRIT_MULTIPLIER_MULTI = 1.8
export const SUPER_CRIT_MULTIPLIER = 2.5
export const CRIT_UP_FACTORS = [1, 1.4, 1.8]

/** テンション・ゾーン・特性・会心がすべて「なし」 */
export const NO_EFFECTS: BattleEffects = {
  tension: 'none',
  zone: false,
  allyZoneSkill: false,
  allyZoneElement: false,
  allyZoneCrit: false,
  job: 'none',
  direct: false,
  critKind: 'none',
  critTarget: 'single',
  critDamagePct: 0,
  critUpStage: 0,
  ingaStage: 0,
  forceChargeStage: 0,
  forceBlast: false,
  godRage: false,
  godRageBonusPct: 0,
  kishidouStage: 0,
  senkiKaiho: false,
  forceBreakStage: 0,
  tsukon: false,
  tsukonBonusPct: 0,
  nedayashiMind: false,
  nedayashiBonusPct: 0,
  nedayashiSkill: false,
  ryuNoChiStage: 0,
  kiga: false,
  dragonicBurst: false,
  burstAllyHpPct: 100,
  otherTraitPct: 0,
}
