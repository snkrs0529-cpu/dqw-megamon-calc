import { damageConstants as C, type BuffState, type ChargeId } from '../lib/damage'
import type { AppState } from '../state'
import { Section, Segmented, SelectField } from './ui'

/** 0〜max の段階ボタン用の選択肢 */
function stages(min: number, max: number, perStage: number) {
  const out: { value: number; label: string; sub: string }[] = []
  for (let s = min; s <= max; s++) {
    const p = Math.round(perStage * s * 100)
    out.push({
      value: s,
      label: s === 0 ? 'なし' : s > 0 ? `+${s}` : `${s}`,
      sub: s === 0 ? '' : `${p > 0 ? '+' : ''}${p}%`,
    })
  }
  return out
}

export function BuffDebuffInput({ state, update }: { state: AppState; update: (p: Partial<AppState>) => void }) {
  const set = (p: Partial<BuffState>) => update({ buffs: { ...state.buffs, ...p } })
  const b = state.buffs
  const physical = state.attackType === 'slash' || state.attackType === 'martial'

  const debuffStage = (max: number, per: number) =>
    stages(0, max, -per).map((o) => ({ ...o, label: o.value === 0 ? 'なし' : `${o.value}段階` }))

  return (
    <>
      <Section step={4} title="バフ（自分）">
        {physical && (
          <Segmented
            label="攻撃力アップ（マイナスはダウン）"
            value={b.attackStage}
            onChange={(v) => set({ attackStage: v })}
            options={stages(-1, C.ATTACK_STAGE_MAX, C.ATTACK_PER_STAGE)}
          />
        )}
        {state.attackType === 'spell' && (
          <Segmented
            label="攻撃魔力アップ（攻撃呪文威力アップ）"
            value={b.spellStage}
            onChange={(v) => set({ spellStage: v })}
            options={stages(0, C.SPELL_STAGE_MAX, C.SPELL_POWER_PER_STAGE)}
          />
        )}
        {state.attackType === 'breath' && (
          <Segmented
            label="ブレス威力アップ"
            value={b.breathStage}
            onChange={(v) => set({ breathStage: v })}
            options={stages(0, C.BREATH_STAGE_MAX, C.BREATH_POWER_PER_STAGE)}
          />
        )}
        <Segmented
          label="スキル威力アップ（斬撃・体技・呪文・ブレス）"
          value={b.skillPowerStage ?? 0}
          onChange={(v) => set({ skillPowerStage: v })}
          options={stages(0, C.SKILL_POWER_STAGE_MAX, C.SKILL_POWER_PER_STAGE)}
        />
        {physical && (
          <Segmented
            label="斬撃・体技威力アップ"
            value={b.slashMartialPowerStage ?? 0}
            onChange={(v) => set({ slashMartialPowerStage: v })}
            options={stages(0, C.SLASH_MARTIAL_POWER_STAGE_MAX, C.SLASH_MARTIAL_POWER_PER_STAGE)}
          />
        )}
        <Segmented
          label="おうえん（守護天使・1ターン）"
          value={b.ouen ?? 'none'}
          onChange={(v) => set({ ouen: v })}
          options={[
            { value: 'none', label: 'なし' },
            { value: 'petit', label: 'プチおうえん', sub: `+${C.OUEN_PCT.petit}%` },
            { value: 'full', label: 'おうえん', sub: `+${C.OUEN_PCT.full}%` },
          ]}
        />
        <SelectField
          label="ためる系（次の1回）"
          value={b.charge}
          onChange={(v) => set({ charge: v as ChargeId })}
          options={C.CHARGE_OPTIONS.map((c) => ({ value: c.id, label: c.label }))}
        />
      </Section>

      <Section step={5} title="デバフ（敵）">
        {physical && (
          <Segmented
            label="守備力ダウン"
            value={b.defenseDownStage}
            onChange={(v) => set({ defenseDownStage: v })}
            options={debuffStage(C.DEFENSE_DOWN_STAGE_MAX, C.DEFENSE_DOWN_PER_STAGE)}
          />
        )}
        <Segmented
          label="属性耐性ダウン（スキルと同じ属性）"
          value={b.elementResistDownStage}
          onChange={(v) => set({ elementResistDownStage: v })}
          options={debuffStage(C.ELEMENT_RESIST_DOWN_STAGE_MAX, C.ELEMENT_RESIST_DOWN_PER_STAGE)}
        />
        <Segmented
          label="全属性耐性ダウン"
          value={b.allElementResistDownStage}
          onChange={(v) => set({ allElementResistDownStage: v })}
          options={debuffStage(C.ALL_ELEMENT_RESIST_DOWN_STAGE_MAX, C.ALL_ELEMENT_RESIST_DOWN_PER_STAGE)}
        />
      </Section>
    </>
  )
}
