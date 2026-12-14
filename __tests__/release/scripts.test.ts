import { execFileSync, spawnSync } from "node:child_process";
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

// wait-for-build.sh runs inside preview-branch.yml until EAS says how each build ended. Each call of the fake `npx eas
// build:view` answers the next line of FAKE_STATUSES ("fail" makes the call fail, like a network error), and it refuses
// --non-interactive the way the real eas-cli does: that flag made the old loop poll until the job's timeout.
const FAKE_EAS_VIEW = `#!/usr/bin/env bash
echo "$*" >> "$FAKE_LOG"
if [[ " $* " == *" --non-interactive "* ]]; then
  echo "Nonexistent flag: --non-interactive" >&2
  exit 2
fi
count=$(( $(cat "$FAKE_COUNTER") + 1 ))
echo "$count" > "$FAKE_COUNTER"
status="$(sed -n "\${count}p" "$FAKE_STATUSES")"
if [[ "$status" == fail ]]; then
  echo "Request failed" >&2
  exit 1
fi
echo "{\\"id\\":\\"$3\\",\\"status\\":\\"$status\\"}"
`;

interface Wait {
  code: number | null;
  output: string;
  errors: string;
  calls: string[];
}

function waitFor(statuses: string[], deadline = Math.floor(Date.now() / 1000) + 600): Wait {
  const dir = mkdtempSync(join(tmpdir(), "wait-"));
  writeFileSync(join(dir, "npx"), FAKE_EAS_VIEW);
  chmodSync(join(dir, "npx"), 0o755);
  const log = join(dir, "calls.log");
  writeFileSync(log, "");
  writeFileSync(join(dir, "counter"), "0");
  writeFileSync(join(dir, "statuses"), statuses.join("\n"));
  const result = spawnSync("bash", [join(ROOT, "scripts", "release", "wait-for-build.sh"), "b-1"], {
    cwd: ROOT,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: [dir, process.env.PATH].join(":"),
      FAKE_LOG: log,
      FAKE_COUNTER: join(dir, "counter"),
      FAKE_STATUSES: join(dir, "statuses"),
      WAIT_POLL_SECONDS: "0",
      WAIT_DEADLINE: String(deadline),
    },
  });
  return {
    code: result.status,
    output: result.stdout.trim(),
    errors: result.stderr,
    calls: readFileSync(log, "utf8").trim().split("\n").filter((line) => line !== ""),
  };
}

describe("wait-for-build.sh", () => {
  it("waits while the build is queued or building and names how it ended", () => {
    const { code, output, calls } = waitFor(["NEW", "IN_QUEUE", "IN_PROGRESS", "FINISHED"]);

    expect(code).toBe(0);
    expect(output).toBe("FINISHED");
    expect(calls).toHaveLength(4);
  });

  it("asks eas only with flags build:view takes", () => {
    const { calls } = waitFor(["FINISHED"]);

    expect(calls).toEqual(["eas build:view b-1 --json"]);
  });

  it("fails when the build errored or was canceled", () => {
    expect(waitFor(["IN_PROGRESS", "ERRORED"])).toMatchObject({ code: 1, output: "ERRORED" });
    expect(waitFor(["CANCELED"])).toMatchObject({ code: 1, output: "CANCELED" });
  });

  it("rides out a failed look in between", () => {
    expect(waitFor(["IN_QUEUE", "fail", "FINISHED"])).toMatchObject({ code: 0, output: "FINISHED" });
  });

  // Polling blind until the job's timeout is what hid the finished builds; three failed looks in a row end the wait.
  it("stops after three failed looks in a row and says which build", () => {
    const { code, output, errors, calls } = waitFor(["fail", "fail", "fail", "FINISHED"]);

    expect(code).toBe(1);
    expect(output).toBe("");
    expect(calls).toHaveLength(3);
    expect(errors).toContain("b-1");
  });

  it("counts an answer without a status as a failed look", () => {
    expect(waitFor(["", "", ""])).toMatchObject({ code: 1, output: "" });
  });

  it("gives up at the deadline the run shares between its builds", () => {
    const { code, output, calls } = waitFor(["IN_QUEUE"], Math.floor(Date.now() / 1000) - 1);

    expect(code).toBe(1);
    expect(output).toBe("TIMEOUT");
    expect(calls).toHaveLength(1);
  });
});
