// 画面の入力状態（localStorage に保存される）
import { damageConstants, type AttackType, type BattleEffects, type BonusState, type BuffState, type SkillElement } from './lib/damage'

export interface AppState {
  megamonId: string
  battleId: string
  attackPower: number
  /** 呪文: 攻撃魔力 / ブレス: 攻撃力+きようさ */
  magicStat: number
  attackType: AttackType
  element: SkillElement
  skillMultiplierPct: number
  basePower: number
  statCap: number
  buffs: BuffState
  bonuses: BonusState
  /** テンション・ゾーン・職業特性・会心 */
  effects: BattleEffects
}

export const STORAGE_KEY = 'dqw-megamon-calc:v1'

export const INITIAL_STATE: AppState = {
  megamonId: '',
  battleId: '',
  attackPower: 1500,
  magicStat: 1200,
  attackType: 'slash',
  element: 'none',
  skillMultiplierPct: 300,
  basePower: 1360,
  statCap: 0,
  buffs: {
    attackStage: 0,
    spellStage: 0,
    breathStage: 0,
    defenseDownStage: 0,
    elementResistDownStage: 0,
    allElementResistDownStage: 0,
    skillPowerStage: 0,
    slashMartialPowerStage: 0,
    ouen: 'none',
    charge: 'none',
  },
  bonuses: { elementPct: 0, slashMartialPct: 0, spellPct: 0, breathPct: 0, familyPct: 0 },
  effects: damageConstants.NO_EFFECTS,
}
