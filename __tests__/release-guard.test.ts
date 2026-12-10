import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { isRecord } from "../lib/guards";

const ROOT = join(__dirname, "..");
const SCRIPT = join(ROOT, "scripts/release/check-release-build.sh");

function check(env: Record<string, string>) {
  // Empty is unset for the script: whatever the machine running the tests has in these never leaks in.
  const clean = { EAS_BUILD: "", EAS_BUILD_PROFILE: "", EXPO_PUBLIC_API_URL: "", HUMETRIA_LOCAL_ARCHIVE: "" };
  const result = spawnSync("bash", [SCRIPT], { env: { ...process.env, ...clean, ...env }, encoding: "utf8" });
  return { code: result.status, output: `${result.stdout}${result.stderr}` };
}

function at(value: unknown, ...path: string[]): unknown {
  return path.reduce<unknown>((current, key) => (isRecord(current) ? current[key] : undefined), value);
}

// iOS 1.1.1 (build 2) was archived in Xcode, outside EAS, and shipped pointing at localhost (2026-12-10).
describe("the release guard", () => {
  it("stops an archive made outside EAS", () => {
    const { code, output } = check({});
    expect(code).toBe(1);
    expect(output).toContain("no se hizo en EAS");
  });

  it("stops a production build of EAS without the production URL", () => {
    expect(check({ EAS_BUILD: "true", EAS_BUILD_PROFILE: "production" }).code).toBe(1);
    expect(check({ EAS_BUILD: "true", EAS_BUILD_PROFILE: "production", EXPO_PUBLIC_API_URL: "http://localhost" }).code).toBe(1);
    expect(check({ EAS_BUILD: "true", EAS_BUILD_PROFILE: "production", EXPO_PUBLIC_API_URL: "https://staging.humetria.com.mx" }).code).toBe(1);
  });

  it("lets a production build of EAS with the production URL through", () => {
    const { code, output } = check({ EAS_BUILD: "true", EAS_BUILD_PROFILE: "production", EXPO_PUBLIC_API_URL: "https://humetria.com.mx" });
    expect(code).toBe(0);
    expect(output).toContain("https://humetria.com.mx");
  });

  it("lets a build made by hand for the Mac through only when it says so", () => {
    expect(check({ HUMETRIA_LOCAL_ARCHIVE: "1" }).code).toBe(0);
  });

  it("runs before every iOS archive and before EAS installs", () => {
    const app: unknown = JSON.parse(readFileSync(join(ROOT, "app.json"), "utf8"));
    const plugins = at(app, "expo", "plugins");
    expect(Array.isArray(plugins) && plugins.includes("./plugins/with-release-guard")).toBe(true);
    const phase = readFileSync(join(ROOT, "plugins/with-release-guard.js"), "utf8");
    expect(phase).toContain('if [ "$ACTION" = "install" ]; then bash');
    expect(phase).toContain("scripts/release/check-release-build.sh");

    const pkg: unknown = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
    expect(at(pkg, "scripts", "eas-build-pre-install")).toBe("bash scripts/release/check-release-build.sh");
  });

  it("gives EAS's production profile the production URL", () => {
    const eas: unknown = JSON.parse(readFileSync(join(ROOT, "eas.json"), "utf8"));
    expect(at(eas, "build", "production", "env", "EXPO_PUBLIC_API_URL")).toBe("https://humetria.com.mx");
  });
});
