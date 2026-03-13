# Nebula Strike

Nebula Strike is a complete full-stack 3D space shooter web game with:

- Three.js frontend gameplay
- Node.js + Express backend APIs
- MongoDB + Mongoose database
- JWT authentication with bcrypt password hashing
- Global leaderboard

## Project Structure

```text
space-shooter/
  frontend/
    welcome.html
    index.html
    login.html
    signup.html
    terms.html
    style.css
    main.js
    player.js
    enemy.js
    bullet.js
    ui.js
    api.js
  backend/
    server.js
    routes/
      auth.js
      score.js
    models/
      User.js
      Score.js
    middleware/
      authMiddleware.js
  config/
    db.js
  .env
  package.json
  README.md
```

## Features

- Account signup and login
- Intro/start screen before authentication (`/`)
- Unified Home screen for guests and signed-in users
- Terms & Conditions page linked from game HUD
- JWT token-based session on frontend (`localStorage`)
- Persistent session behavior: users stay signed in until account deletion
- Password policy: 6-64 characters
- 3D ship movement (WASD or Arrow keys)
- Space to shoot glowing laser bullets
- Enemy waves with increasing speed/spawn pressure
- Collision detection:
  - Bullet vs enemy
  - Enemy vs player
- Health system and game over flow
- Score submission on game over (protected API)
- Live leaderboard panel (top 10)
- In-game graphics quality button (Ultra/High/Medium/Low)
- In-game account settings (profile update, password change, sign out, delete account)
- 100-wave campaign mode with boss fights every 6th wave
- Final villain battle on wave 100 with campaign-complete ending
- Units currency earned during boss wars and collectible drops
- Ship hangar unlock system (Starter, 10,000-unit ship, 15,000-unit ship)
- Visual effects:
  - Starfield backdrop
  - Engine glow
  - Explosion particles

## Prerequisites

- Node.js 18+ recommended
- MongoDB local instance or MongoDB Atlas URI

## Environment Variables

Edit `.env`:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/nebula_strike
JWT_SECRET=replace_with_a_strong_secret
CORS_ORIGIN=*
```

## Installation

```bash
npm install
```

## Run Locally

### Development

```bash
npm run dev
```

### Production-style local run

```bash
npm start
```

Server runs at:

- `http://localhost:5000`
- Home + Auth Screen: `http://localhost:5000/`
- Game: `http://localhost:5000/game`
- Note: `/login` and `/signup` redirect to the merged start/auth screen.

## API Endpoints

### Auth

- `POST /api/auth/signup`
  - body: `{ "username": "pilot", "email": "pilot@mail.com", "password": "secret123" }`
- `POST /api/auth/login`
  - body: `{ "email": "pilot@mail.com", "password": "secret123" }`
- `DELETE /api/auth/delete-account` (protected)
  - headers: `Authorization: Bearer <token>`
  - body: `{ "password": "secret123" }`
  - permanently deletes user and all associated scores

### Score

- `POST /api/score` (protected)
  - headers: `Authorization: Bearer <token>`
  - body: `{ "score": 220 }`
- `GET /api/score/leaderboard`
  - returns top 10 scores

## Deployment Guide

## Frontend (Vercel or Netlify)

1. Deploy `/frontend` as static site.
2. Set global `window.API_BASE_URL` in your host settings or inline script to your backend URL + `/api`.
   - Example backend URL: `https://nebula-strike-api.onrender.com/api`

## Backend (Render)

1. Create a Render Web Service from repo root.
2. Build command: `npm install`
3. Start command: `npm start`
4. Add environment variables:
   - `PORT=5000`
   - `MONGO_URI=<Atlas URI>`
   - `JWT_SECRET=<strong secret>`
   - `CORS_ORIGIN=<your frontend URL>`

## Database (MongoDB Atlas)

1. Create cluster.
2. Create DB user.
3. Allow network access for Render IPs or `0.0.0.0/0` for testing.
4. Copy connection string into `MONGO_URI`.

## Gameplay Controls

- Move: `WASD` or Arrow keys
- Shoot: `Space`
- Pause/Resume: HUD button
- Logout: HUD button
- Delete Account: HUD button (double confirmation + password)
- Mobile/Tablet: On-screen touch D-pad + FIRE button
- Legal/Contact: Terms link + contact email on bottom game bar
- Graphics Adjust: `Graphics` button cycles Ultra/High/Medium/Low

## Mobile and Android Readiness

- Touch controls are built-in for coarse pointers (phones/tablets).
- HUD is responsive for portrait and landscape tablet layouts.
- `touch-action: none` and safe-area spacing are enabled for app-webview behavior.
- For Android app publishing, wrap this web app with a WebView shell (Capacitor/Cordova/TWA) pointing to your hosted URL or bundled frontend.

## Security Notes

- Passwords are hashed with `bcryptjs`.
- JWT tokens are validated in middleware for protected score submission.
- Sensitive values are pulled from `.env`.
