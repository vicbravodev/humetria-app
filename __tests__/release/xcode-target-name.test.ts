import { execFileSync } from "node:child_process";
import { join } from "node:path";

// EAS assigns each provisioning profile to an Xcode target by name. eas-cli works the name out from app.json with its own
// copy of @expo/config-plugins, while the build server names the target with the project's copy when it runs prebuild. If
// the two copies sanitize "Humetría" differently ("Humetra" against "Humetria"), the iOS build fails with
// «Could not find target». The override in package.json keeps a single copy.
const ROOT = join(__dirname, "..", "..");

function sanitizedNameFrom(resolvedFrom: string): string {
  const script = `
    const path = require.resolve("@expo/config-plugins", { paths: [require.resolve(${JSON.stringify(resolvedFrom)})] });
    const { IOSConfig } = require(path);
    process.stdout.write(IOSConfig.XcodeUtils.sanitizedName(require("./app.json").expo.name));
  `;
  return execFileSync("node", ["-e", script], { cwd: ROOT, encoding: "utf8" });
}

describe("the Xcode target name", () => {
  it("is the same for eas-cli and for prebuild", () => {
    expect(sanitizedNameFrom("eas-cli/package.json")).toBe(sanitizedNameFrom("expo/package.json"));
  });

  it("keeps every letter of the app name", () => {
    expect(sanitizedNameFrom("eas-cli/package.json")).toBe("Humetria");
  });
});
