import { useEffect, useState } from 'react'

/**
 * useState と同じ使い方で、値をブラウザの localStorage に保存する。
 * 保存済みの値に足りない項目があれば、初期値で埋める（アプリ更新で項目が増えても壊れない）。
 */
export function useLocalStorage<T extends object>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key)
      if (!saved) return initial
      return deepMerge(initial, JSON.parse(saved))
    } catch {
      return initial
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // 保存できない環境（プライベートモード等）では何もしない
    }
  }, [key, value])

  return [value, setValue] as const
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** initial の形を正として、saved の値で上書きする（型が違う値は捨てる） */
export function deepMerge<T>(initial: T, saved: unknown): T {
  if (!isPlainObject(initial) || !isPlainObject(saved)) {
    return typeof saved === typeof initial ? (saved as T) : initial
  }
  const out: Record<string, unknown> = { ...initial }
  for (const k of Object.keys(initial)) {
    if (k in saved) out[k] = deepMerge((initial as Record<string, unknown>)[k], saved[k])
  }
  return out as T
}
