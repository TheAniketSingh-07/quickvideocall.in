import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import CallRoom from './CallRoom'
import Home from './Home'
import { parseRoomId } from './room'
import './index.css'

function App() {
  const [path, setPath] = useState(window.location.pathname)
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const go = (to: string) => { window.history.pushState(null, '', to); setPath(to); window.scrollTo(0, 0) }
  const roomId = path.startsWith('/call/') ? parseRoomId(path) : ''
  return roomId ? <CallRoom key={roomId} roomId={roomId} go={go} /> : <Home go={go} />
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
