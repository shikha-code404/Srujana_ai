// Mobile app tasks: `node scripts/mobile.mjs build|open|run`.
//   build  static export for the app (NEXT_PUBLIC_BUILD_TARGET=mobile) + `cap sync android`
//   open   open the Android project in Android Studio
//   run    build, then install and start the debug app on a connected phone or emulator
// NEXT_PUBLIC_API_URL / NEXT_PUBLIC_WS_URL default to the Render pilot backend.
import { spawnSync } from "node:child_process";

const task = process.argv[2];
const apiUrl = (process.env.NEXT_PUBLIC_API_URL || "https://evconnect-api.onrender.com").replace(
  /\/+$/,
  "",
);
const env = {
  ...process.env,
  NEXT_PUBLIC_BUILD_TARGET: "mobile",
  NEXT_PUBLIC_API_URL: apiUrl,
  NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL || apiUrl.replace(/^http/, "ws"),
};
if (env.CAP_LIVE_RELOAD) {
  console.warn(
    `CAP_LIVE_RELOAD=${env.CAP_LIVE_RELOAD}: development live reload, not a release build.`,
  );
}

function run(command, args) {
  // One command string: Windows needs a shell for npx.cmd. The arguments are fixed here.
  const result = spawnSync([command, ...args].join(" "), { stdio: "inherit", env, shell: true });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function cap(...args) {
  // The Capacitor 9 CLI needs Node 24 or newer; the web build itself runs on Node 22.
  if (Number(process.versions.node.split(".")[0]) < 24) {
    console.error(`Capacitor commands need Node 24 LTS or newer (this is ${process.version}).`);
    console.error(
      "Install Node 24, or run: npx -y -p node@24 -- npm run " + process.env.npm_lifecycle_event,
    );
    process.exit(1);
  }
  run("npx", ["cap", ...args]);
}

if (task === "build" || task === "run") {
  console.log(`Building the app against ${env.NEXT_PUBLIC_API_URL}`);
  run("npx", ["next", "build"]);
  cap("sync", "android");
}
if (task === "open") cap("open", "android");
if (task === "run") cap("run", "android");
if (!["build", "open", "run"].includes(task)) {
  console.error("Usage: node scripts/mobile.mjs build|open|run");
  process.exit(1);
}
