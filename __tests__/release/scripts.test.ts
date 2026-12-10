import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// The release scripts run in GitHub Actions against EAS; here `npx` is a stand-in that logs what it was asked and answers
// with the builds each test gives it.
const ROOT = join(__dirname, "..", "..");
const FAKE_NPX = `#!/usr/bin/env bash
echo "$* | url=\${EXPO_PUBLIC_API_URL:-}" >> "$FAKE_LOG"
case "$1 $2" in
  "expo-updates runtimeversion:resolve") echo "resolving"; echo '{"runtimeVersion":"rv-123","fingerprintSources":null}' ;;
  "eas build:list") echo "$FAKE_BUILDS" ;;
esac
`;

interface Run {
  output: string;
  calls: string[];
}

function run(script: string, args: string[], builds: object[] = []): Run {
  const dir = mkdtempSync(join(tmpdir(), "release-"));
  writeFileSync(join(dir, "npx"), FAKE_NPX);
  chmodSync(join(dir, "npx"), 0o755);
  const log = join(dir, "calls.log");
  writeFileSync(log, "");
  const output = execFileSync("bash", [join(ROOT, "scripts", "release", script), ...args], {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PATH: [dir, process.env.PATH].join(":"), FAKE_LOG: log, FAKE_BUILDS: JSON.stringify(builds) },
  });
  return { output: output.trim(), calls: readFileSync(log, "utf8").trim().split("\n") };
}

describe("build-for-fingerprint.sh", () => {
  it("looks for builds of the profile and platform whose runtime version is this checkout's native fingerprint", () => {
    const { calls } = run("build-for-fingerprint.sh", ["preview", "ios"]);

    expect(calls[0]).toContain("expo-updates runtimeversion:resolve --platform ios");
    expect(calls[1]).toContain("eas build:list --platform ios --build-profile preview --runtime-version rv-123");
  });

  it("names the build that runs this native code", () => {
    const { output } = run("build-for-fingerprint.sh", ["preview", "android"], [
      { id: "b-errored", status: "ERRORED" },
      { id: "b-done", status: "FINISHED" },
    ]);

    expect(output).toBe("b-done");
  });

  // A build still running will take the update once it is installed: a second merge does not start another one.
  it("counts a build still on its way", () => {
    const { output } = run("build-for-fingerprint.sh", ["preview", "android"], [{ id: "b-queued", status: "IN_QUEUE" }]);

    expect(output).toBe("b-queued");
  });

  it("counts only finished builds when asked (production: what is already in the stores' hands)", () => {
    const { output } = run("build-for-fingerprint.sh", ["production", "ios", "finished"], [
      { id: "b-running", status: "IN_PROGRESS" },
      { id: "b-old", status: "CANCELED" },
    ]);

    expect(output).toBe("");
  });

  it("names nothing when no build has this native code", () => {
    expect(run("build-for-fingerprint.sh", ["production", "ios"]).output).toBe("");
  });
});

describe("publish-update.sh", () => {
  // eas update does not read the build profiles' env: without this the update would talk to localhost.
  it("publishes to production against Humetría's production site, at the rollout asked", () => {
    const { calls } = run("publish-update.sh", ["production", "ios", "Arregla la semana", "10"]);

    expect(calls).toEqual([
      "eas update --channel production --environment production --platform ios --message Arregla la semana --non-interactive --rollout-percentage 10 | url=https://humetria.com.mx",
    ]);
  });

  it("publishes to preview against staging, to everyone", () => {
    const { calls } = run("publish-update.sh", ["preview", "all", "Merge 12"]);

    expect(calls).toEqual(["eas update --channel preview --environment preview --platform all --message Merge 12 --non-interactive | url=https://staging.humetria.com.mx"]);
  });

  it("refuses a channel whose build has no address for the API", () => {
    expect(() => run("publish-update.sh", ["development", "ios", "x"])).toThrow();
  });
});
