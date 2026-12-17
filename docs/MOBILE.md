# EVConnect driver app (Android)

The driver app is the Next.js frontend built as a static export and bundled into a Capacitor Android project in `frontend/android`. It talks to the same FastAPI backend as the website. Operators and planners keep using the website.

## How the two builds differ

`NEXT_PUBLIC_BUILD_TARGET` selects the build. The website (`web`, the default) is unchanged: an httpOnly cookie, the `/api/backend` proxy and `proxy.ts` role redirects. The app (`mobile`) is a static export with no server:

- Files ending in `.web.ts` / `.web.tsx` are only part of the web build: the auth route handlers, the backend proxy, `proxy.web.ts` and the dynamic `/owner/stations/[id]` route. The app opens stations at `/owner/station/?id=<id>`.
- The app calls `NEXT_PUBLIC_API_URL` directly with `Authorization: Bearer <token>`. The token is kept in the Android Keystore through `capacitor-secure-storage-plugin`, never in `localStorage`. A 401 clears it and returns to login.
- A client-side guard replaces `proxy.ts` and keeps operators and planners out of the app. FastAPI still checks the token and role on every request.
- Capacitor answers every extension-less path with the root `index.html`, so the app moves between screens with the Next.js router instead of full page loads (`lib/navigate.ts`).

## Prerequisites on Windows

- Node.js 22 for the web build. The Capacitor 9 CLI needs **Node.js 24 LTS**; install it, or prefix the commands below with `npx -y -p node@24 --`.
- [Android Studio](https://developer.android.com/studio) with the Android SDK platform 37 (the project's `compileSdkVersion`) and its bundled JDK. Open **SDK Manager** once so the SDK is installed, then set `ANDROID_HOME` to it (usually `%LOCALAPPDATA%\Android\Sdk`).
- A phone with Google Play services (QR scanning uses Google's code scanner) and **Developer options → USB debugging** turned on.

## Build a debug APK

From `frontend/`:

```powershell
npm ci
npm run build:mobile      # static export against the Render backend, then cap sync android
npm run android:open      # opens Android Studio
```

In Android Studio choose **Build → Build App Bundle(s) / APK(s) → Build APK(s)**. The APK is written to `frontend/android/app/build/outputs/apk/debug/app-debug.apk`. Install it with `adb install -r app-debug.apk`, or copy it to the phone and allow installs from that source.

With the phone connected over USB, `npm run android:run` builds, installs and starts the app in one step.

`build:mobile` uses `https://evconnect-api.onrender.com` and its `wss://` origin unless `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_WS_URL` are set. The backend's `CORS_ORIGINS` must include `https://localhost` (Android) and `capacitor://localhost` (iOS); the Render API already does.

The native launcher icons and splash screen use the compact green plug in `frontend/assets/logo.png`. After changing it, run `npm run mobile:assets`. The in-app connection screen and header use the full wordmark from `frontend/public/evconnect-wordmark.webp`.

### Live reload while developing

Run the app against `next dev` on your PC instead of the bundled files. This is for development only; never ship a build made this way.

```powershell
$env:NEXT_PUBLIC_BUILD_TARGET = "mobile"; $env:NEXT_PUBLIC_API_URL = "https://evconnect-api.onrender.com"
npm run dev -- -H 0.0.0.0
# in a second terminal, with your PC's LAN address:
$env:CAP_LIVE_RELOAD = "http://192.168.1.20:3000"; npx cap run android
```

A local backend must also allow `http://192.168.1.20:3000` in `CORS_ORIGINS`.

## Test on a phone

The Render free instance sleeps. The app opens on a **Waking up the server** screen and continues once the backend answers, which can take up to a minute.

1. Sign in as a demo driver, for example `rahul@demo`.
2. **Map → Use my location**. Android asks for location permission only now. The position is used for the search and is not stored.
3. **Trips**: plan a Pune trip or the Panvel intercity example.
4. Open a station and book a slot.
5. For QR check-in, print the bay codes first: on the website, sign in as the station's operator (for example `meera@demo`) and open `/operator/bay-qr?station=<id>`. Check-in opens 15 minutes before the slot. In **Bookings**, tap **Scan charger QR** and scan the code of the booked bay. **Check in without scanning** remains as a fallback.

## Release signing

Release builds need an upload keystore. Keep it, its passwords and any `google-services.json` out of git (they are listed in `frontend/.gitignore`); store them in a password manager or CI secrets.

## iOS later

`capacitor://localhost` is already allowed by the backend. Adding iOS needs a Mac with Xcode: `npx cap add ios`, then the location usage text in `Info.plist`. The barcode plugin supports iOS through CocoaPods only.
