import { useState } from "react";

import { useSession } from "./use-session";
import { openActa } from "../lib/actas";
import { errorMessage } from "../lib/error-messages";

/** «Ver el acta»: making the PDF takes a few seconds, so the button says so meanwhile, and says why when it fails. */
export function useActa() {
  const session = useSession((state) => state.session);
  const setSession = useSession((state) => state.setSession);
  const [opening, setOpening] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  function open(acta: { id: string; folio: string }) {
    if (session === null || opening) return;
    setOpening(true);
    setFailure(null);
    openActa(session, acta, setSession)
      .catch((error: unknown) => {
        setFailure(errorMessage(error));
      })
      .finally(() => {
        setOpening(false);
      });
  }

  return { opening, failure, open, title: opening ? "Preparando el acta…" : "Ver el acta" };
}
