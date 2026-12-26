const ROOM_PATTERN = /^[a-z0-9]{4,16}(?:-[a-z0-9]{4,16})?$/

/** Random ID such as "k7pm-x2qd-style", without look-alike characters. */
export function makeRoomId() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789'
  const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => chars[n % chars.length]).join('')
  return `${id.slice(0, 6)}-${id.slice(6)}`
}

/** Accepts a room ID or a full invite link. Returns '' if invalid. */
export function parseRoomId(input: string) {
  const id = input.trim().toLowerCase().split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop() || ''
  return ROOM_PATTERN.test(id) ? id : ''
}

export const roomUrl = (id: string) => `${window.location.origin}/call/${id}`

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    window.prompt('Copy this link', text)
  }
}
