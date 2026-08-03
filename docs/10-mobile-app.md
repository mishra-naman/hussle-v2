# 10 — The Mobile App (Expo React Native)

The mobile app in `mobile/` is the first client that was wired to the
backend. It still works, and its architecture is nearly identical to the
web app — different primitives, same shape.

```
mobile/
├── App.js               # bootstrap + auth boundary + AsyncStorage session
├── app.json             # Expo config
└── src/
    ├── api/client.js    # fetch wrapper (Bearer token, JSON)
    ├── components/
    │   └── SaveCard.js
    ├── screens/
    │   ├── AuthScreen.js
    │   └── MainApp.js
    ├── theme.js
    └── utils/time.js
```

## `App.js` — auth boundary

React Native version of what `hussle/src/App.jsx` does. Three differences:

- **Persistence uses `AsyncStorage`** (not `localStorage`, which doesn't
  exist in RN). Same idea: read on mount, write on change.
- **API base URL differs per platform.** iOS simulator can reach the host
  via `127.0.0.1`; Android emulator maps `10.0.2.2` to the host machine.
  Physical devices need a LAN IP passed as `EXPO_PUBLIC_API_URL`.
- **`StatusBar` component** controls the phone's status bar tint.

```js
useEffect(() => {
  async function restore() {
    const token = await AsyncStorage.getItem(STORAGE_KEY);
    if (!token) return;
    setToken(token);
    setAppData(await api.bootstrap(token));
  }
  restore();
}, []);
```

## `src/api/client.js`

A minimum-viable wrapper around `fetch`. Same shape as the web
`api.js` — one method per endpoint. Kept separate on purpose so mobile and
web can evolve independently (React Native's `fetch` implementation has
different quirks than the browser's).

## `screens/MainApp.js`

One large component owning the entire authenticated experience — same
choice as the web `HussleApp`. Three tabs at the bottom: **home**,
**collections**, **connect**. Modals for compose / detail / new collection.

Notable RN-flavored details:

- **`useDeferredValue`** on the search input smooths list updates when the
  user types quickly.
- **`Share.share({ message, url, title })`** uses the OS share sheet —
  free integration with any installed app.
- **`Linking.openURL(url)`** opens a URL in the OS browser.
- **`KeyboardAvoidingView`** wraps the composer so the software keyboard
  doesn't cover the input.

## Where mobile and web differ intentionally

- **No PWA share-target on mobile app**: instead the phone's native share
  sheet targets Hussle via the OS. Same UX, different plumbing. (Wire it
  up with Expo's `intent-filter` in `app.json` when you're ready.)
- **No reader modal on mobile yet**: the endpoint exists (`/api/saves/:id/reader`);
  add a screen that fetches it and renders paragraphs in a `ScrollView`.
- **No import/export UI on mobile**: they're on the backend already
  (`/api/import`, `/api/export`) — add screens when you want them.

## Running

```bash
cd mobile
npm install
npm start
# → scan the QR with the Expo Go app, or press "i" / "a" for simulators
```

If the app can't reach the backend, set the API URL:

```bash
EXPO_PUBLIC_API_URL=http://192.168.1.20:4000 npm start
```

## v2 additions

The RN app now has parity with the web for the read/organize surface — the
following live in `mobile/src/components/`:

- **`ReaderSheet.js`** — bottom-sheet modal backed by
  `/api/saves/:id/reader`. Wired from the save detail sheet's **READ**
  button. Falls back to a "couldn't extract" message when the server
  returned no paragraphs.
- **`SettingsSheet.js`** — paste-JSON import (`/api/import`), share the
  export URL (`/api/export?format=json`), and log-out. Opened from the
  connect tab. File-based import would need `expo-document-picker`; the
  paste flow works dep-free and covers moving data between web ↔ mobile.
- **Archive filter** — the home tab's top chip row now toggles between
  `ALL / STARRED / ARCHIVE`. Archive/restore + delete buttons live in the
  save detail sheet.
- **Public collection sharing** — long-press any card in the collections
  tab to toggle a public slug and share the URL via the native share
  sheet.

## Extending further

- **Cache reader payloads** in AsyncStorage keyed by save id for offline
  reading (invalidate when the URL changes).
- **Share target**: `app.json` → `android.intentFilters` with `SEND` and
  `text/plain`, then `Linking.getInitialURL()` in App.js opens the composer.
- **iOS Safari extension** (bigger project): would give you a "Save to
  Hussle" action in the share sheet system-wide.
- **Widget**: iOS 17 / Android 13 support a home-screen widget that shows
  the most recent saves. Expo Modules API + native project.
