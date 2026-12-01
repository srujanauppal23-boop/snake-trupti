# Snake Trupti — Multiplayer Snake Arena

A real-time multiplayer Snake game designed for **one-click import & deploy on Vercel** (zero environment variables or backend setup required).

## Features
- **Distinct Snake Colors:** Every player and AI bot receives a unique high-contrast color.
- **Fatal Body Collisions:** If your snake's head hits another snake's body, your snake dies immediately and the other player scores an elimination.
- **Body Food Drops:** When any snake dies, glowing bonus food orbs drop along every segment of its fallen body.
- **Multiplayer + Solo + Local 2P:**
  - **Online Rooms:** Peer-to-peer WebRTC DataChannels (`trystero/mqtt`) with 6-character room codes and shareable `?room=CODE` invite links.
  - **AI Bots:** Toggleable bots for instant multiplayer action.
  - **Local 2-Player:** Play side-by-side (`WASD` vs `Arrow` keys).

## One-Click Deploy to Vercel
1. Push this repository to GitHub (`https://github.com/srujanauppal23-boop/snake-trupti`).
2. Open [Vercel](https://vercel.com/new) → **Import Git Repository** → select `snake-trupti`.
3. Click **Deploy** (Vercel auto-detects Vite + `vercel.json` with zero configuration or env vars).

## Local Development
```bash
npm install
npm test
npm run build
npm run dev
```
