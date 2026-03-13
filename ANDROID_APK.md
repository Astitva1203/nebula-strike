# Android APK Deployment Plan (Next Step)

## 1. Prepare web build
- Run the server and verify game works from root path (`/` and `/game`).
- For APK wrapping, keep frontend assets static and API reachable over HTTPS.

## 2. Add Capacitor
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android --save-dev
npx cap init "Nebula Strike" "com.nebulastrike.game" --web-dir=frontend
npx cap add android
```

## 3. Point API to production
- Set `window.API_BASE_URL` in app bootstrap OR set `localStorage.setItem("api_base_url","https://your-domain/api")` before login.
- Android production must use HTTPS API endpoint.
- `frontend/api.js` now defaults to `https://YOUR_BACKEND_DOMAIN/api` in native runtime.

## 4. Sync and open Android project
```bash
npx cap sync android
npx cap open android
```

## 5. Build APK in Android Studio
- Build > Build Bundle(s) / APK(s) > Build APK(s)
- For release signing: Build > Generate Signed Bundle / APK
- Ensure release keystore is backed up safely.

## 7. Production-safe Android settings (already configured)
- `android:usesCleartextTraffic="false"` in `AndroidManifest.xml`
- `android:networkSecurityConfig="@xml/network_security_config"` in `AndroidManifest.xml`
- `network_security_config.xml` enforces HTTPS-only transport

## 6. Device checks before release
- 60/50/40/30 FPS tier behavior verified
- Touch joystick + left-handed mode verified
- Offline score queue and sync verified
- Login/signup/delete-account flows verified
