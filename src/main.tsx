import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { bootstrapNativeShell } from "./lib/capacitor-shell";
import { APP_SECURITY_SETTINGS_KEY } from "./lib/app-security";
import { DEVICE_UID_KEY } from "./lib/device";

async function start() {
  await bootstrapNativeShell([APP_SECURITY_SETTINGS_KEY, DEVICE_UID_KEY]);
  createRoot(document.getElementById("root")!).render(<App />);
}

void start();
