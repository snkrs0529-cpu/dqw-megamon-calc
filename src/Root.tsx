import { useEffect, useState } from 'react'
import App from './App.tsx'
import { AdminPage } from './admin/AdminPage.tsx'

/** URLの末尾が #admin なら管理用の入力画面、それ以外は計算画面 */
export function Root() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const onChange = () => {
      setHash(location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return hash === '#admin' ? <AdminPage /> : <App />
}
