import type { CapacitorConfig } from "@capacitor/cli";

// The release app bundles the static export from `out/` (npm run build:mobile).
// CAP_LIVE_RELOAD=http://<your-PC-IP>:3000 points a development build at `next dev`
// instead; it must never be set for a release build.
const liveReload = process.env.CAP_LIVE_RELOAD;

const config: CapacitorConfig = {
  appId: "com.evconnect.app",
  appName: "EVConnect",
  webDir: "out",
  server: {
    // Android serves the app from https://localhost and iOS from capacitor://localhost;
    // the backend's CORS_ORIGINS allows both.
    androidScheme: "https",
    ...(liveReload && { url: liveReload, cleartext: liveReload.startsWith("http://") }),
  },
  plugins: {
    SplashScreen: {
      // MobileRuntime hides it as soon as the page starts; auto-hide is the safety net.
      launchAutoHide: true,
      launchShowDuration: 3000,
      backgroundColor: "#1E2C26",
      showSpinner: false,
    },
  },
};

export default config;
