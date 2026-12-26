import Peer, { type DataConnection, type MediaConnection } from 'peerjs'
import { useEffect, useRef, useState } from 'react'

const MAX_PEOPLE = 6
export type Person = { id: string; name: string; mic: boolean; cam: boolean; stream?: MediaStream }
export type Message = { id: string; sender: string; text: string }

// Optional TURN server for strict networks (see README).
const env = import.meta.env
const options = env.VITE_TURN_URL
  ? { config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: env.VITE_TURN_URL.split(','), username: env.VITE_TURN_USERNAME, credential: env.VITE_TURN_CREDENTIAL }] } }
  : {}

/** Silent/black stand-ins so people without a mic or camera can still see and hear others. */
function blankTrack(kind: 'audio' | 'video') {
  if (kind === 'audio') return new AudioContext().createMediaStreamDestination().stream.getAudioTracks()[0]
  const canvas = Object.assign(document.createElement('canvas'), { width: 320, height: 240 })
  canvas.getContext('2d')!.fillRect(0, 0, 320, 240)
  return canvas.captureStream(1).getVideoTracks()[0]
}

const video = (facingMode = 'user') => ({ facingMode, width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { max: 24 } })

function explain(e: any) {
  if (!navigator.mediaDevices) return 'This browser blocks the camera. Open the https link in Chrome or Safari.'
  if (e?.name === 'NotAllowedError') return 'Camera or mic is blocked. Allow it in your browser settings, then tap Retry.'
  if (e?.name === 'NotReadableError') return 'Camera is busy. Close other apps that use it, then tap Retry.'
  return 'No working camera or mic was found.'
}

async function getMedia() {
  let error = ''
  for (const wanted of [{ video: video(), audio: true }, { audio: true }, { video: video() }]) {
    try {
      return { stream: await navigator.mediaDevices.getUserMedia(wanted), error }
    } catch (e) { error ||= explain(e) }
  }
  return { stream: new MediaStream(), error }
}

/** Per-tab ID, so the host does not have to approve the same person again after a reconnect. */
const token = () => sessionStorage.getItem('token') || (sessionStorage.setItem('token', crypto.randomUUID()), sessionStorage.getItem('token')!)

function beep() {
  try {
    const ctx = new AudioContext(), osc = ctx.createOscillator(), gain = ctx.createGain()
    gain.gain.value = 0.05
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.15)
    osc.onended = () => ctx.close()
  } catch { /* sound is optional */ }
}

export function useRoom(roomId: string, name: string) {
  const [local, setLocal] = useState<MediaStream | null>(null)
  const [people, setPeople] = useState<Record<string, Person>>({})
  const [messages, setMessages] = useState<Message[]>([])
  const [status, setStatus] = useState('Starting camera…')
  const [mic, setMic] = useState(true)
  const [cam, setCam] = useState(true)
  const [sharing, setSharing] = useState(false)
  const [session, setSession] = useState(0)
  const media = useRef<{ mic?: MediaStreamTrack; cam?: MediaStreamTrack; screen?: MediaStreamTrack; out?: MediaStream }>({})
  const links = useRef(new Map<string, { data?: DataConnection; call?: MediaConnection }>())
  const me = useRef({ name, mic: true, cam: true })
  const isHost = localStorage.getItem(`host:${roomId}`) === '1'
  const [waiting, setWaiting] = useState<{ id: string; name: string }[]>([])
  const [error, setError] = useState('')
  const [ended, setEnded] = useState('')
  const actions = useRef({ admit: (_id: string, _ok: boolean) => {}, remove: (_id: string) => {} })
  const facing = useRef('user')

  const broadcast = (payload: object) => links.current.forEach((l) => l.data?.open && l.data.send(payload))
  const announce = () => broadcast({ type: 'info', ...me.current, cam: me.current.cam || !!media.current.screen })

  // Camera and microphone: opened once per visit.
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let dead = false
    let tracks: MediaStreamTrack[] = []
    getMedia().then(({ stream, error }) => {
      if (dead) return stream.getTracks().forEach((t) => t.stop())
      const a = stream.getAudioTracks()[0]
      const v = stream.getVideoTracks()[0]
      tracks = [a || blankTrack('audio'), v || blankTrack('video')]
      media.current = { mic: tracks[0], cam: tracks[1], out: new MediaStream(tracks) }
      me.current = { name, mic: !!a, cam: !!v }
      setMic(!!a)
      setCam(!!v)
      setLocal(media.current.out!)
      setError(error)
      setReady(true)
    })
    return () => {
      dead = true
      tracks.forEach((t) => t.stop())
      media.current.cam?.stop()
      media.current.mic?.stop()
      media.current.screen?.stop()
    }
  }, [name])

  // Signalling and connections. The first person owns the room ID; others ask them who is present.
  useEffect(() => {
    if (!ready || ended) return
    const hostId = `qvc-room-${roomId}`
    const map = links.current
    let peer: Peer
    let dead = false
    let timer = 0

    const allowed = new Set([hostId])
    const pending = new Map<string, (() => void)[]>()
    const knocks = new Map<string, { data: DataConnection; token: string }>()
    const approved = new Set<string>(JSON.parse(sessionStorage.getItem(`ok:${roomId}`) || '[]'))
    const tokens = new Map<string, string>()
    const rejoin = (text: string) => {
      if (dead) return
      dead = true
      setStatus(text)
      timer = window.setTimeout(() => setSession((n) => n + 1), 2000 + Math.random() * 2000)
    }
    const stop = (reason: string) => { dead = true; setEnded(reason) }
    const whenAllowed = (id: string, run: () => void) => {
      if (allowed.has(id)) run()
      else pending.set(id, [...(pending.get(id) || []), run])
    }
    const allow = (id: string) => {
      allowed.add(id)
      pending.get(id)?.forEach((run) => run())
      pending.delete(id)
    }
    const update = (id: string, patch: Partial<Person>) =>
      setPeople((all) => ({ ...all, [id]: { ...(all[id] || { id, name: 'Guest', mic: true, cam: true }), ...patch } }))
    const link = (id: string) => map.get(id) || map.set(id, {}).get(id)!
    const drop = (id: string) => {
      const l = map.get(id)
      if (!l) return
      map.delete(id)
      l.call?.close()
      l.data?.close()
      setPeople(({ [id]: _, ...rest }) => rest)
      if (id === hostId) rejoin('Host left. Waiting…')
      else beep()
    }
    const useCall = (call: MediaConnection) => {
      link(call.peer).call = call
      call.on('stream', (stream) => update(call.peer, { stream }))
      call.on('close', () => drop(call.peer))
      call.peerConnection?.addEventListener('connectionstatechange', () => {
        if (call.peerConnection?.connectionState === 'failed') drop(call.peer)
      })
    }
    const register = (data: DataConnection) => {
      if (link(data.peer).data === data) return
      link(data.peer).data = data
      update(data.peer, {})
      announce()
      beep()
    }
    const connect = (id: string) => {
      if (id !== hostId) { allow(id); useData(peer.connect(id, { reliable: true })) }
      useCall(peer.call(id, media.current.out!))
    }
    const receive = (data: DataConnection, raw: any) => {
      const fromHost = data.peer === hostId
      if (raw?.type === 'info') update(data.peer, { name: String(raw.name).slice(0, 32) || 'Guest', mic: !!raw.mic, cam: !!raw.cam })
      if (raw?.type === 'chat') setMessages((m) => [...m.slice(-99), { id: crypto.randomUUID(), sender: String(raw.sender).slice(0, 32), text: String(raw.text).slice(0, 500) }])
      if (!fromHost) return
      if (raw?.type === 'allow') allow(raw.id)
      if (raw?.type === 'kick') { allowed.delete(raw.id); drop(raw.id) }
      if (raw?.type === 'peers') { setStatus('Connected'); register(data); [hostId, ...(raw.ids as string[])].forEach(connect) }
      if (raw?.type === 'bye') stop(String(raw.reason))
    }
    const useData = (data: DataConnection) => {
      const hosting = peer.id === hostId
      data.on('open', () => {
        if (data.peer === hostId) {
          link(hostId).data = data
          data.send({ type: 'knock', name: me.current.name, token: token() })
          setStatus('Waiting for the host to let you in')
        } else if (!hosting) whenAllowed(data.peer, () => register(data))
      })
      data.on('data', (raw: any) => {
        if (hosting && raw?.type === 'knock') {
          knocks.set(data.peer, { data, token: String(raw.token) })
          if (approved.has(String(raw.token))) actions.current.admit(data.peer, true)
          else { setWaiting((w) => [...w, { id: data.peer, name: String(raw.name).slice(0, 32) }]); beep() }
        } else whenAllowed(data.peer, () => receive(data, raw))
      })
      data.on('close', () => {
        knocks.delete(data.peer)
        setWaiting((w) => w.filter((p) => p.id !== data.peer))
        drop(data.peer)
      })
    }
    const reject = (data: DataConnection, reason: string) => {
      data.send({ type: 'bye', reason })
      window.setTimeout(() => data.close(), 800)
    }
    actions.current = {
      admit: (id, ok) => {
        const knock = knocks.get(id)
        if (!knock) return
        knocks.delete(id)
        setWaiting((w) => w.filter((p) => p.id !== id))
        const ids = [...allowed].filter((x) => x !== hostId && map.has(x))
        if (!ok) return reject(knock.data, 'The host did not let you in.')
        if (ids.length >= MAX_PEOPLE - 1) return reject(knock.data, `Room is full (${MAX_PEOPLE} people maximum).`)
        approved.add(knock.token)
        sessionStorage.setItem(`ok:${roomId}`, JSON.stringify([...approved]))
        tokens.set(id, knock.token)
        broadcast({ type: 'allow', id })
        allow(id)
        register(knock.data)
        knock.data.send({ type: 'peers', ids })
        setStatus('Connected')
      },
      remove: (id) => {
        const data = map.get(id)?.data
        approved.delete(tokens.get(id) || '')
        sessionStorage.setItem(`ok:${roomId}`, JSON.stringify([...approved]))
        allowed.delete(id)
        if (data) reject(data, 'The host removed you from the call.')
        broadcast({ type: 'kick', id })
        window.setTimeout(() => drop(id), 900)
      },
    }
    const start = () => {
      peer = isHost ? new Peer(hostId, options) : new Peer(options)
      peer.on('open', () => {
        if (isHost) setStatus('Waiting for others')
        else useData(peer.connect(hostId, { reliable: true }))
      })
      peer.on('connection', useData)
      peer.on('call', (call) => whenAllowed(call.peer, () => { call.answer(media.current.out); useCall(call) }))
      const current = peer
      current.on('disconnected', () => window.setTimeout(() => { if (!dead && current === peer && !current.destroyed && current.disconnected) current.reconnect() }, 1000))
      peer.on('error', (e) => {
        if (dead) return
        if (e.type === 'unavailable-id') rejoin('Room is open in another tab. Retrying…')
        else if (e.type === 'peer-unavailable') { if (!map.get(hostId)?.call) rejoin('Waiting for the host to start…') }
        else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type) && !map.size) rejoin('Connection problem. Retrying…')
      })
    }
    setStatus('Connecting…')
    start()
    const leave = () => peer.destroy()
    window.addEventListener('pagehide', leave)
    return () => {
      dead = true
      clearTimeout(timer)
      window.removeEventListener('pagehide', leave)
      map.clear()
      setWaiting([])
      setPeople({})
      peer.destroy()
    }
  }, [roomId, ready, session, ended])

  const toggle = (kind: 'mic' | 'cam') => {
    const track = media.current[kind]
    if (!track) return
    const on = !me.current[kind]
    track.enabled = on
    me.current[kind] = on
    ;(kind === 'mic' ? setMic : setCam)(on)
    announce()
  }

  // Keeps the screen on during the call, where the browser supports it.
  useEffect(() => {
    const lock = () => { if (!document.hidden) (navigator as any).wakeLock?.request('screen').then((l: any) => (held = l)).catch(() => {}) }
    let held: any
    lock()
    document.addEventListener('visibilitychange', lock)
    return () => { document.removeEventListener('visibilitychange', lock); held?.release() }
  }, [])

  const setTrack = (track: MediaStreamTrack) => {
    const out = media.current.out!
    out.getTracks().filter((t) => t.kind === track.kind).forEach((t) => out.removeTrack(t))
    out.addTrack(track)
    links.current.forEach((l) => l.call?.peerConnection?.getSenders().find((s) => s.track?.kind === track.kind)?.replaceTrack(track))
    setLocal(new MediaStream(out.getTracks()))
  }
  /** Opens the camera (and mic on retry) again: used by Retry and Flip. */
  const reopen = async (withMic: boolean) => {
    if (media.current.screen) return
    media.current.cam?.stop()
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: video(facing.current), audio: withMic })
      for (const track of stream.getTracks()) {
        const kind = track.kind === 'audio' ? 'mic' : 'cam'
        media.current[kind]?.stop()
        media.current[kind] = track
        track.enabled = true
        me.current[kind] = true
        ;(kind === 'mic' ? setMic : setCam)(true)
        setTrack(track)
      }
      setError('')
    } catch (e) {
      media.current.cam = blankTrack('video')
      setTrack(media.current.cam)
      me.current.cam = false
      setCam(false)
      setError(explain(e))
    }
    announce()
  }
  const retry = () => reopen(true)
  const flip = () => { facing.current = facing.current === 'user' ? 'environment' : 'user'; return reopen(false) }
  const end = () => {
    broadcast({ type: 'bye', reason: 'The host ended the meeting.' })
    localStorage.removeItem(`host:${roomId}`)
  }

  const setVideo = setTrack
  const stopShare = () => {
    media.current.screen?.stop()
    media.current.screen = undefined
    setVideo(media.current.cam!)
    setSharing(false)
    announce()
  }
  const share = async () => {
    if (media.current.screen) return stopShare()
    try {
      const track = (await navigator.mediaDevices.getDisplayMedia({ video: true })).getVideoTracks()[0]
      media.current.screen = track
      track.onended = stopShare
      setVideo(track)
      setSharing(true)
      announce()
    } catch { /* cancelled */ }
  }

  const send = (text: string) => {
    broadcast({ type: 'chat', sender: name, text })
    setMessages((m) => [...m.slice(-99), { id: crypto.randomUUID(), sender: 'You', text }])
  }

  return { local, people: Object.values(people), messages, status, mic, cam, sharing, toggle, share, send, isHost, waiting, error, ended, actions, retry, flip, end }
}
