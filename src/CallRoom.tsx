import { Camera, CameraOff, Copy, MessageSquare, Mic, MicOff, PhoneOff, SwitchCamera, ScreenShare, Send, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { copyText, roomUrl } from './room'
import { useRoom } from './useRoom'

type Props = { roomId: string; go: (path: string) => void }
const primary = 'rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground hover:brightness-110'

export default function CallRoom({ roomId, go }: Props) {
  const [name, setName] = useState(() => localStorage.getItem('name') || '')
  const [joined, setJoined] = useState(false)
  if (joined) return <Meeting roomId={roomId} go={go} name={name.trim() || 'Guest'} />
  const join = () => { localStorage.setItem('name', name.trim()); setJoined(true) }
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-5 text-foreground">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-7 shadow-2xl">
        <h1 className="text-2xl font-bold">Ready to join?</h1>
        <p className="mt-2 text-sm text-muted-foreground">Room <span className="font-mono text-foreground">{roomId}</span>. Allow camera and microphone when your browser asks.</p>
        <input value={name} maxLength={32} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && join()} placeholder="Your name (optional)" aria-label="Your name" className="mt-5 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none focus:border-primary" />
        <button onClick={join} className={`mt-3 w-full ${primary}`}>Join meeting</button>
        <button onClick={() => go('/')} className="mt-4 w-full text-xs text-muted-foreground underline">Back to home</button>
      </div>
    </main>
  )
}

function Meeting({ roomId, go, name }: Props & { name: string }) {
  const room = useRoom(roomId, name)
  const [chat, setChat] = useState(false)
  const [draft, setDraft] = useState('')
  const [copied, setCopied] = useState(false)
  const [seen, setSeen] = useState(0)
  useEffect(() => { if (chat) setSeen(room.messages.length) }, [chat, room.messages.length])

  const invite = async () => {
    const url = roomUrl(roomId)
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return navigator.share({ title: 'Join my video call', url }).catch(() => {})
    await copyText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }
  const send = () => { if (draft.trim()) { room.send(draft.trim()); setDraft('') } }
  const count = room.people.length + 1
  const leave = () => go('/')
  const endAll = () => {
    if (!window.confirm('End the meeting for everyone?')) return
    room.end()
    setTimeout(leave, 500)
  }
  if (room.ended) return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-5 text-center text-foreground">
      <h1 className="text-xl font-bold">{room.ended}</h1>
      <button onClick={leave} className={primary}>Back to home</button>
    </main>
  )

  return (
    <main className="flex h-dvh flex-col bg-background text-foreground">
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <h1 className="truncate font-mono text-sm font-bold">{roomId}</h1>
          <p className="text-xs text-muted-foreground" role="status">{room.status} · {count} {count === 1 ? 'person' : 'people'}</p>
        </div>
        <a href={`https://wa.me/?text=${encodeURIComponent(`Join my video call: ${roomUrl(roomId)}`)}`} target="_blank" rel="noreferrer" className="ml-auto text-xs font-bold text-primary">WhatsApp</a>
        <button onClick={invite} className={`flex shrink-0 items-center gap-2 ${primary}`}><Copy className="h-4 w-4" />{copied ? 'Link copied' : 'Invite friends'}</button>
      </header>

      {room.error && <div role="alert" className="flex items-center justify-between gap-3 bg-destructive/15 px-4 py-2 text-xs">{room.error}<button onClick={room.retry} className="font-bold underline">Retry</button></div>}
      {room.waiting.map((p) => (
        <div key={p.id} className="flex items-center gap-3 border-b border-border bg-card px-4 py-2 text-sm">
          <span className="min-w-0 flex-1 truncate"><b>{p.name}</b> wants to join</span>
          <button onClick={() => room.actions.current.admit(p.id, true)} className="rounded-lg bg-primary px-3 py-1.5 font-bold text-primary-foreground">Admit</button>
          <button onClick={() => room.actions.current.admit(p.id, false)} className="rounded-lg border border-border px-3 py-1.5">Reject</button>
        </div>
      ))}

      <div className="flex min-h-0 flex-1">
        <div className={`grid min-h-0 flex-1 auto-rows-fr gap-2 p-2 ${count === 1 ? '' : count <= 4 ? 'sm:grid-cols-2' : 'grid-cols-2 lg:grid-cols-3'}`}>
          <Tile stream={room.local} name={`${name} (you)`} mic={room.mic} cam={room.cam || room.sharing} self mirror={!room.sharing} />
          {room.people.map((p) => <Tile key={p.id} {...p} onRemove={room.isHost ? () => room.actions.current.remove(p.id) : undefined} />)}
        </div>
        {chat && (
          <aside className="fixed inset-x-0 bottom-20 top-16 z-10 flex flex-col border-l border-border bg-card p-3 sm:static sm:w-80">
            <div className="flex justify-between text-sm font-bold">Chat<button onClick={() => setChat(false)} aria-label="Close chat"><X className="h-4 w-4" /></button></div>
            <div className="my-3 flex-1 space-y-2 overflow-y-auto">
              {room.messages.map((m) => <p key={m.id} className="break-words rounded-xl bg-secondary px-3 py-2 text-sm"><b className="block text-xs">{m.sender}</b>{m.text}</p>)}
            </div>
            <div className="flex gap-2">
              <input value={draft} maxLength={500} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="Message" aria-label="Message" className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm" />
              <button onClick={send} aria-label="Send" className={primary}><Send className="h-4 w-4" /></button>
            </div>
          </aside>
        )}
      </div>

      <footer className="flex flex-wrap justify-center gap-2 p-3">
        <Control label={room.mic ? 'Mute' : 'Unmute'} off={!room.mic} onClick={() => room.toggle('mic')}>{room.mic ? <Mic /> : <MicOff />}</Control>
        <Control label="Camera" off={!room.cam} onClick={() => room.toggle('cam')}>{room.cam ? <Camera /> : <CameraOff />}</Control>
        {'getDisplayMedia' in (navigator.mediaDevices || {}) && <Control label="Share screen" off={false} onClick={room.share}><ScreenShare className={room.sharing ? 'text-primary' : ''} /></Control>}
        <Control label="Switch camera" off={false} onClick={room.flip}><SwitchCamera /></Control>
        <Control label="Chat" off={false} onClick={() => setChat(!chat)}><MessageSquare className={!chat && room.messages.length > seen ? 'text-primary' : ''} /></Control>
        {room.isHost && <button onClick={endAll} className="rounded-xl border border-destructive px-3 text-xs font-bold text-destructive">End all</button>}
        <button onClick={leave} aria-label="Leave call" className="flex h-12 w-16 items-center justify-center rounded-xl bg-destructive text-white"><PhoneOff /></button>
      </footer>
    </main>
  )
}

type TileProps = { stream?: MediaStream | null; name: string; mic: boolean; cam: boolean; self?: boolean; mirror?: boolean; onRemove?: () => void }

function Tile({ stream, name, mic, cam, self, mirror, onRemove }: TileProps) {
  const ref = useRef<HTMLVideoElement>(null)
  const [blocked, setBlocked] = useState(false)
  useEffect(() => {
    if (!ref.current || !stream) return
    ref.current.srcObject = stream
    ref.current.play().catch((e) => e.name === 'NotAllowedError' && setBlocked(true))
  }, [stream])
  return (
    <div className="relative min-h-0 overflow-hidden rounded-2xl border border-border bg-card">
      <video ref={ref} autoPlay playsInline muted={self} className={`absolute inset-0 h-full w-full object-contain ${mirror ? '-scale-x-100' : ''} ${cam ? '' : 'opacity-0'}`} />
      {!cam && <div className="absolute inset-0 flex items-center justify-center text-4xl font-bold text-primary">{name[0]?.toUpperCase()}</div>}
      {blocked && <button onClick={() => { ref.current?.play(); setBlocked(false) }} className={`absolute inset-0 m-auto h-fit w-fit ${primary}`}>Tap to hear</button>}
      {onRemove && <button onClick={onRemove} className="absolute right-2 top-2 rounded-lg bg-black/60 px-2 py-1 text-xs text-white">Remove</button>}
      <span className="absolute bottom-2 left-2 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 text-xs text-white">{name}{!mic && <MicOff className="h-3 w-3" />}</span>
    </div>
  )
}

function Control({ label, off, onClick, children }: { label: string; off: boolean; onClick: () => void; children: ReactNode }) {
  return <button title={label} aria-label={label} onClick={onClick} className={`flex h-12 w-12 items-center justify-center rounded-xl border ${off ? 'border-destructive bg-destructive/15 text-destructive' : 'border-border bg-secondary'}`}>{children}</button>
}
