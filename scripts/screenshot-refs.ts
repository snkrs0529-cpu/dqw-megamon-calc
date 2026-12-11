// アイコンの色の見本（src/lib/screenshot/iconRefs.ts の ELEMENT_ICON_REFS / ATTACK_ICON_REFS）を、
// 何枚かのスクショの平均で作り直す。
//
//   npm run screenshot:refs -- <スクショ>:<右の列の並び>:<左の列の並び> [<スクショ>:… をいくつでも]
//   例: npm run screenshot:refs -- \
//         duran.png:gira,bagi,hyado,doruma,zaba,io,dein,mera,jibaria:slash,martial,spell,breath \
//         jamirus.png:bagi,zaba,gira,jibaria,hyado,mera,io,doruma,dein:spell,slash,martial,breath
//
// 並びは％の高い順に変わるので、スクショを見て上から順に書く。
// （属性: mera gira io hyado bagi dein doruma jibaria zaba / 攻撃の種類: slash 斬撃 martial 体技 spell 呪文 breath ブレス）
// 出力をそのまま iconRefs.ts の該当部分と置き換える。見本ごとのばらつきと、ほかの見本との近さも表示する。
import { createNodeOcr, loadPng } from './nodeOcr'
import { readBossScreenshot } from '../src/lib/screenshot/readBossScreenshot'
import { featureDistance } from '../src/lib/screenshot/image'

const specs = process.argv.slice(2)
if (specs.length === 0) {
  console.error('使い方: npm run screenshot:refs -- <スクショ>:<右の列の並び>:<左の列の並び> …')
  process.exit(1)
}
const samples: Record<'element' | 'attack', Record<string, number[][]>> = { element: {}, attack: {} }
const ocr = await createNodeOcr()
try {
  for (const spec of specs) {
    const [path, elementOrder, attackOrder] = spec.split(':')
    const { icons } = await readBossScreenshot(loadPng(path), ocr)
    for (const [column, order] of [['element', elementOrder], ['attack', attackOrder]] as const) {
      const keys = order.split(',')
      const list = icons.filter((i) => i.column === column)
      if (list.length !== keys.length) throw new Error(`${path}: ${column} のアイコンが ${list.length} 個見つかりました（指定は ${keys.length} 個）`)
      keys.forEach((k, n) => (samples[column][k] ??= []).push(list[n].feature))
    }
  }
} finally {
  await ocr.terminate()
}

const fmt = (v: number[]) => '[' + v.map((x) => +x.toFixed(3)).join(', ') + ']'
for (const column of ['element', 'attack'] as const) {
  const means = Object.fromEntries(
    Object.entries(samples[column]).map(([k, list]) => [k, list[0].map((_, i) => list.reduce((s, f) => s + f[i], 0) / list.length)]),
  )
  console.log(`// ${column}`)
  for (const [k, m] of Object.entries(means)) console.log(`  ${k}: ${fmt(m)},`)
  for (const [k, list] of Object.entries(samples[column])) {
    const within = Math.max(...list.map((f) => featureDistance(f, means[k])))
    const between = Math.min(...list.flatMap((f) => Object.entries(means).filter(([o]) => o !== k).map(([, m]) => featureDistance(f, m))))
    console.error(`${k}: ばらつき ${within.toFixed(2)} / ほかとの近さ ${between.toFixed(2)}`)
  }
}
