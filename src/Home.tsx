import { ArrowRight, Check, Copy, Link2, LockKeyhole, Moon, Sun, Users, Zap } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { makeRoomId, parseRoomId, roomUrl, copyText } from './room'

export default function Home({ go }: { go: (path: string) => void }) {
  const [roomId, setRoomId] = useState('')
  const [displayName, setDisplayName] = useState(() => localStorage.getItem('name') || '')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'))

  const toggleTheme = () => {
    const next = !isDark
    setIsDark(next)
    localStorage.setItem('theme', next ? 'dark' : 'light')
    document.documentElement.classList.toggle('dark', next)
  }

  const enter = (id: string) => {
    localStorage.setItem('name', displayName.trim())
    go(`/call/${id}`)
  }

  const joinRoom = () => {
    const id = parseRoomId(roomId)
    if (!id) return setError('Enter a valid room ID or paste the invite link.')
    enter(id)
  }

  const newRoom = () => {
    const id = makeRoomId()
    localStorage.setItem(`host:${id}`, '1')
    return id
  }
  const createRoom = () => enter(newRoom())

  const copyDemoLink = async () => {
    await copyText(roomUrl(newRoom()))
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <main className="min-h-dvh overflow-hidden bg-background text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_78%_28%,color-mix(in_oklch,var(--primary)_19%,transparent),transparent_28%),radial-gradient(circle_at_16%_85%,color-mix(in_oklch,var(--accent)_12%,transparent),transparent_30%)]" />
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
        <a href="/" className="flex items-center gap-3" aria-label="Quick Video Call home">
          <img src="/quick-video-call-logo.png" alt="Quick Video Call logo" className="h-10 w-10 rounded-xl object-cover shadow-[0_0_28px_color-mix(in_oklch,var(--accent)_35%,transparent)]" />
          <span className="text-base font-bold tracking-tight sm:text-lg">Quick Video Call</span>
        </a>
        <div className="flex items-center gap-3 text-xs text-muted-foreground sm:gap-5 sm:text-sm">
          <span className="hidden items-center gap-2 sm:flex"><span className="h-2 w-2 rounded-full bg-emerald-400" /> No downloads</span>
          <button onClick={toggleTheme} className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-card/70 text-foreground transition hover:border-primary/70" aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}>{isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</button>
          <button onClick={createRoom} className="rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground transition hover:scale-[1.03] hover:brightness-110 active:scale-[.98]">Start a call</button>
        </div>
      </header>

      <section className="relative z-10 mx-auto grid min-h-[calc(100dvh-78px)] max-w-7xl items-center gap-14 px-5 pb-16 pt-12 sm:px-8 lg:grid-cols-[.95fr_1.05fr] lg:gap-20 lg:px-12 lg:pb-24 lg:pt-8">
        <div className="max-w-xl animate-fade-in">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-border bg-card/70 px-3.5 py-2 text-xs font-medium text-muted-foreground backdrop-blur"><Zap className="h-3.5 w-3.5 text-primary" /> The simple way to meet online</div>
          <h1 className="max-w-[620px] text-5xl font-bold leading-[.98] tracking-[-.055em] sm:text-6xl lg:text-[clamp(4rem,6vw,6.2rem)]">Connect with<br /><span className="text-primary">your people,</span><br />instantly.</h1>
          <p className="mt-7 max-w-md text-base leading-7 text-muted-foreground sm:text-lg">No accounts to remember. No software to install. Create a private room and share the link with anyone.</p>

          <div className="mt-9 flex max-w-[520px] flex-col gap-3">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="flex min-w-0 flex-1 items-center rounded-xl border border-border bg-card/90 px-4 shadow-lg shadow-black/10 focus-within:border-primary/70 focus-within:ring-2 focus-within:ring-primary/20">
                <Link2 className="mr-3 h-4 w-4 shrink-0 text-muted-foreground" />
                <input value={roomId} onChange={(e) => setRoomId(e.target.value.slice(0, 200))} onKeyDown={(e) => e.key === 'Enter' && joinRoom()} placeholder="Enter a room ID" className="min-w-0 flex-1 bg-transparent py-4 text-sm outline-none placeholder:text-muted-foreground" aria-label="Room ID" maxLength={200} />
              </div>
              <button onClick={joinRoom} disabled={!roomId.trim()} className="flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-4 text-sm font-bold text-primary-foreground transition hover:scale-[1.02] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"><ArrowRight className="h-4 w-4" /> Join room</button>
            </div>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value.slice(0, 32))} placeholder="Your name (optional)" className="rounded-xl border border-border bg-card/90 px-4 py-3 text-sm outline-none placeholder:text-muted-foreground focus:border-primary/70 focus:ring-2 focus:ring-primary/20" aria-label="Your display name" maxLength={32} />
            {error && <p role="alert" className="text-xs font-medium text-destructive">{error}</p>}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground"><button onClick={createRoom} className="font-semibold text-foreground underline decoration-primary/70 underline-offset-4 hover:text-primary">Create a new room</button><span className="flex items-center gap-1.5"><LockKeyhole className="h-3.5 w-3.5" /> Private by default</span><button onClick={copyDemoLink} className="flex items-center gap-1.5 hover:text-foreground">{copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}{copied ? 'Link copied' : 'Copy a sample link'}</button></div>
        </div>

        <div className="relative mx-auto w-full max-w-[600px] lg:mx-0 lg:ml-auto">
          <div className="absolute -inset-10 rounded-full bg-accent/15 blur-3xl" />
          <div className="relative overflow-hidden rounded-[2rem] border border-primary/25 bg-card/70 p-3 shadow-2xl shadow-black/40 backdrop-blur sm:p-5">
            <div className="relative overflow-hidden rounded-[1.35rem] bg-[#060609]">
              <img src="/quick-video-call-phones.png" alt="Two people connected through Quick Video Call" className="block h-auto w-full object-contain drop-shadow-[0_20px_45px_rgba(0,0,0,.45)]" />
            </div>
            <div className="flex items-center justify-between px-2 pb-1 pt-4 text-xs text-muted-foreground"><span>Private, browser-based calls</span><span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-accent" /> Ready</span></div>
          </div>
        </div>
      </section>

      <section className="relative z-10 mx-auto grid max-w-7xl gap-4 border-t border-border/70 px-5 py-10 sm:grid-cols-3 sm:px-8 lg:px-12"><Feature icon={<Users />} title="Made for humans" text="A calm, familiar call screen that anyone can use." /><Feature icon={<Link2 />} title="One link is enough" text="Share a room ID or copy a private invite in seconds." /><Feature icon={<LockKeyhole />} title="Private by default" text="Rooms are temporary and only people with the link can join." /></section>
    </main>
  )
}

function Feature({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return <div className="flex gap-4 rounded-2xl p-3 transition hover:bg-card/60"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">{icon}</span><div><h2 className="text-sm font-bold">{title}</h2><p className="mt-1 text-xs leading-5 text-muted-foreground">{text}</p></div></div>
}
