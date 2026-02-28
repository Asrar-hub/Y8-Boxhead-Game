# Y8 Boxhead Game (Mobile Multiplayer)

A browser-based recreation inspired by Y8 Boxhead with:

- real-time multiplayer via Socket.IO (open the same URL on multiple devices)
- touch controls optimized for iOS and Android
- keyboard + pointer support on desktop
- waves, zombies, score, and shared game-over/restart

## Run locally

```bash
npm install
npm start
```

Then open:

- `http://localhost:3000` on your machine
- `http://<your-local-ip>:3000` on other devices on the same network

## Deploy for a shareable URL

Any Node.js host works (Render, Railway, Fly.io, etc.).

Set start command to:

```bash
npm start
```

The app serves static files and websocket traffic from the same server.
