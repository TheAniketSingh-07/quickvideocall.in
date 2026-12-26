# Quick Video Call
No-login group video calls (up to 6 people) with chat and screen share.

## Run
    npm install
    npm run dev

## Deploy (free)
- **Vercel:** push to GitHub, import the repo, press Deploy.
- **Netlify:** run `npm run build`, then drag the `dist` folder to app.netlify.com/drop.

HTTPS is required for camera access (both hosts provide it).

## Limits
- Signalling uses the free public PeerJS server, which has no uptime guarantee.
- Some mobile or office networks need a TURN server. Set `VITE_TURN_URL` (comma separated),
  `VITE_TURN_USERNAME` and `VITE_TURN_CREDENTIAL`, then redeploy.
- The creator (same browser) is the host and admits each person. Guests wait until the host is there.

## Structure
    src/main.tsx      routing
    src/Home.tsx      home page
    src/CallRoom.tsx  call screen
    src/useRoom.ts    connections, media, chat
    src/room.ts       room IDs and links
