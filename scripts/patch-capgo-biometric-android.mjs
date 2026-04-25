import fs from "node:fs";
import path from "node:path";

const projectRoot = process.cwd();
const settingsGradlePath = path.join(projectRoot, "android", "capacitor.settings.gradle");

if (!fs.existsSync(settingsGradlePath)) {
  process.exit(0);
}

const current = fs.readFileSync(settingsGradlePath, "utf8");
const next = current.replace(
  "project(':capacitor-native-biometric').projectDir = new File('../node_modules/capacitor-native-biometric/android')",
  "project(':capacitor-native-biometric').projectDir = new File('../node_modules/@capgo/capacitor-native-biometric/android')"
);

if (next !== current) {
  fs.writeFileSync(settingsGradlePath, next, "utf8");
}
