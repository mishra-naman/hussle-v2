# Hussle Workspace

This repo now contains three parts:

- `hussle/`: the original React + Vite prototype.
- `backend/`: a local API server with file-based persistence, auth, collections, saves, platform connections, and URL analysis.
- `mobile/`: a React Native Expo app wired to the backend.

## What works

- Email/password registration and login.
- Persistent demo account seeded with starter collections and saves.
- Browse, search, filter, and favorite saves.
- Create collections.
- Paste a URL, analyze it, and save it into a collection.
- Move saves between collections.
- Toggle platform connection state.

## Demo account

- Email: `demo@hussle.app`
- Password: `Password123!`

## Run the backend

```bash
npm run dev:api
```

The API starts at `http://localhost:4000`.

## Run the mobile app

1. Install mobile dependencies:

```bash
cd mobile
npm install
```

2. Start Expo:

```bash
npm start
```

By default the app talks to:

- iOS simulator: `http://127.0.0.1:4000`
- Android emulator: `http://10.0.2.2:4000`

If you use a physical device, set `EXPO_PUBLIC_API_URL` to your machine's LAN IP, for example:

```bash
set EXPO_PUBLIC_API_URL=http://192.168.1.20:4000
npm start
```

## Prototype web app

The original Vite prototype is still available:

```bash
npm run dev:web
```
