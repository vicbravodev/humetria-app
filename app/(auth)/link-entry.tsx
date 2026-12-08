import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";

import { ActivateKey } from "../../components/entry/activate-key";
import { CodeStep } from "../../components/entry/code-step";
import { StepsIntro } from "../../components/entry/steps-intro";
import { useSession } from "../../hooks/use-session";
import { ApiError } from "../../lib/api";
import { type OpenedInvitation, previewInvitation, registerDevice } from "../../lib/auth";
import { errorMessage } from "../../lib/error-messages";
import { type InvitationInput, readInvitation } from "../../lib/invitation-token";

type Stage = { name: "code" } | { name: "steps"; invitation: OpenedInvitation } | { name: "key"; invitation: OpenedInvitation };

/** What opened this page: the link of the invitation, or the code read from its QR. */
function openedWith(params: { token?: string; code?: string }): InvitationInput | null {
  if (params.token !== undefined && params.token !== "") return { token: params.token };
  if (params.code !== undefined && params.code !== "") return { code: params.code };
  return null;
}

/** Entering for the first time: the code (or the link), the three steps, and the key. */
export default function LinkEntry() {
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string; code?: string }>();
  const setSession = useSession((state) => state.setSession);

  const [input, setInput] = useState("");
  const [stage, setStage] = useState<Stage>({ name: "code" });
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setLoading(true);
    setProblem(null);
    try {
      await action();
    } catch (caught) {
      setProblem(errorMessage(caught));
      // A 422 means the challenge is no longer good: preview again.
      if (caught instanceof ApiError && caught.status === 422) setStage({ name: "code" });
    } finally {
      setLoading(false);
    }
  }

  // A link or a scanned invitation brings what opens it: the three steps come at once.
  const { token: linked, code: scanned } = params;
  useEffect(() => {
    const invitation = openedWith({ ...(linked === undefined ? {} : { token: linked }), ...(scanned === undefined ? {} : { code: scanned }) });
    if (invitation === null) return undefined;
    let current = true;
    setLoading(true);
    previewInvitation(invitation)
      .then(
        (found) => {
          if (current) setStage({ name: "steps", invitation: found });
        },
        (caught: unknown) => {
          if (current) setProblem(errorMessage(caught));
        },
      )
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [linked, scanned]);

  async function register({ token, challenge }: OpenedInvitation) {
    const { company, person, session } = await registerDevice(token, challenge);
    await setSession({ slug: company.slug, name: person.fullName, token: session.token });
    router.replace("/(worker)");
  }

  if (stage.name === "steps") return <StepsIntro invitation={stage.invitation} onStart={() => { setStage({ name: "key", invitation: stage.invitation }); }} />;
  if (stage.name === "key") {
    const { invitation } = stage;
    return <ActivateKey invitation={invitation} loading={loading} problem={problem} onActivate={() => void run(() => register(invitation))} />;
  }
  return (
    <CodeStep
      value={input}
      loading={loading}
      problem={problem}
      onChange={setInput}
      onBack={() => { router.back(); }}
      onContinue={() => void run(async () => {
        setStage({ name: "steps", invitation: await previewInvitation(readInvitation(input)) });
      })}
    />
  );
}
