// Every iOS archive (Product > Archive, xcodebuild archive) runs scripts/release/check-release-build.sh first, which fails it
// unless it comes from EAS with the production URL. Running on a phone in Release (build, not archive) is not touched.
const { withXcodeProject } = require("expo/config-plugins");

const PHASE = "Require EAS for store archives";

// One line: the project file keeps the script inside quotes.
const SCRIPT = 'if [ "$ACTION" = "install" ]; then bash "${PROJECT_DIR}/../scripts/release/check-release-build.sh"; fi';

function withReleaseGuard(config) {
  return withXcodeProject(config, (mod) => {
    const project = mod.modResults;
    const target = project.getFirstTarget().uuid;
    const phases = project.hash.project.objects.PBXShellScriptBuildPhase ?? {};
    const present = Object.values(phases).some((phase) => typeof phase === "object" && phase.name === `"${PHASE}"`);
    if (!present) project.addBuildPhase([], "PBXShellScriptBuildPhase", PHASE, target, { shellPath: "/bin/sh", shellScript: SCRIPT });
    return mod;
  });
}

module.exports = withReleaseGuard;
module.exports.SCRIPT = SCRIPT;
