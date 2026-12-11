// 画面で共通に使う小さな部品
import { useId, useState, type ReactNode } from 'react'

export function Section({ step, title, children }: { step: number; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-800">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs text-white">{step}</span>
        {title}
      </h2>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

/** 数値入力欄。入力途中の「12.」などを壊さないよう、文字列で持ってから数値に直す */
export function NumberField({
  label,
  value,
  onChange,
  suffix,
  help,
  step = 1,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  suffix?: string
  help?: ReactNode
  step?: number
}) {
  const id = useId()
  const [text, setText] = useState(String(value))
  const [prevValue, setPrevValue] = useState(value)
  // 外から値が変わったとき（リセットなど）だけ表示を合わせる
  if (value !== prevValue) {
    setPrevValue(value)
    if (Number(text) !== value) setText(String(value))
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          step={step}
          min={0}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            const n = Number(e.target.value)
            onChange(Number.isFinite(n) ? n : 0)
          }}
          onFocus={(e) => e.target.select()}
          className="h-12 w-full rounded-xl border border-slate-300 px-3 text-right text-lg tabular-nums focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
        />
        {suffix && <span className="w-8 shrink-0 text-sm text-slate-500">{suffix}</span>}
      </div>
      {help && <p className="mt-1 text-xs text-slate-500">{help}</p>}
    </div>
  )
}

/** ボタンを横に並べた選択（段階や種類の選択用） */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  columns,
}: {
  label?: string
  options: { value: T; label: ReactNode; sub?: ReactNode; disabled?: boolean }[]
  value: T
  onChange: (v: T) => void
  columns?: number
}) {
  return (
    <div>
      {label && <div className="mb-1 text-sm font-medium text-slate-700">{label}</div>}
      <div
        role="radiogroup"
        aria-label={label}
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${columns ?? options.length}, minmax(0, 1fr))` }}
      >
        {options.map((o) => {
          const active = o.value === value
          return (
            <button
              key={String(o.value)}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={o.disabled}
              onClick={() => onChange(o.value)}
              className={
                'flex min-h-12 flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-sm font-medium transition-colors disabled:opacity-40 ' +
                (active
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 active:bg-slate-100')
              }
            >
              <span>{o.label}</span>
              {o.sub !== undefined && <span className={'text-[11px] ' + (active ? 'text-indigo-100' : 'text-slate-500')}>{o.sub}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}
