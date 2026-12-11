// アイコンの色の見本（src/lib/screenshot/iconRefs.ts の中身）をスクショから作り直す
//   npm run screenshot:refs -- <スクショのパス> <右の列のアイコン（上から）> <左の列のアイコン（上から）>
//   例: npm run screenshot:refs -- duran.png gira,bagi,hyado,doruma,zaba,io,dein,mera,jibaria slash,martial,spell,breath
// アイコンの並びは％の高い順なので、スクショを見て上から順に書くこと。出力を iconRefs.ts の該当部分と置き換える。
import { createNodeOcr, loadPng } from './nodeOcr'
import { readBossScreenshot } from '../src/lib/screenshot/readBossScreenshot'

const [path, elementOrder, attackOrder] = process.argv.slice(2)
if (!path || !elementOrder || !attackOrder) {
  console.error('使い方: npm run screenshot:refs -- <スクショのパス> <右の列の並び> <左の列の並び>')
  process.exit(1)
}
const ocr = await createNodeOcr()
try {
  const { icons } = await readBossScreenshot(loadPng(path), ocr)
  const fmt = (v: number[]) => '[' + v.map((x) => +x.toFixed(3)).join(', ') + ']'
  for (const [column, order] of [['element', elementOrder], ['attack', attackOrder]] as const) {
    const keys = order.split(',')
    const list = icons.filter((i) => i.column === column)
    if (list.length !== keys.length) throw new Error(`${column} のアイコンが ${list.length} 個見つかりました（指定は ${keys.length} 個）`)
    console.log(`// ${column}`)
    keys.forEach((k, n) => console.log(`  ${k}: ${fmt(list[n].feature)},`))
  }
} finally {
  await ocr.terminate()
}
