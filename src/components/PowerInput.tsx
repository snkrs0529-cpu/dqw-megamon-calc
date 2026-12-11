import type { AppState } from '../state'
import { NumberField, Section } from './ui'

export function PowerInput({ state, update }: { state: AppState; update: (p: Partial<AppState>) => void }) {
  const physical = state.attackType === 'slash' || state.attackType === 'martial'
  return (
    <Section step={2} title="自分の火力">
      {physical ? (
        <NumberField
          label="攻撃力"
          value={state.attackPower}
          onChange={(v) => update({ attackPower: v })}
          help="ステータス画面の「攻撃力」を入力（バフ前の値）"
        />
      ) : (
        <NumberField
          label={state.attackType === 'spell' ? '攻撃魔力' : '攻撃力＋きようさ'}
          value={state.magicStat}
          onChange={(v) => update({ magicStat: v })}
          help={
            state.attackType === 'spell'
              ? '呪文は「基礎威力」で計算します。ここはスキルの上限に届いているかの確認だけに使います。'
              : 'ブレスは「基礎威力」で計算します。ここはスキルの上限に届いているかの確認だけに使います。'
          }
        />
      )}
    </Section>
  )
}
