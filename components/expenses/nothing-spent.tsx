import { useState } from "react";

import { useSession } from "../../hooks/use-session";
import { ApiError } from "../../lib/api";
import { Button } from "../../lib/components/Button";
import { Dialog } from "../../lib/components/Dialog";
import { Note } from "../../lib/components/Note";
import { errorMessage } from "../../lib/error-messages";
import { nothingSpent } from "../../lib/expense-advances";
import { money } from "../../lib/expense-words";
import type { WorkerSession } from "../../types/worker";

interface NothingSpentProps {
  session: WorkerSession;
  requestId: string;
  /** What was handed (not what was asked): all of it goes back. */
  amount: string;
  onChanged: () => Promise<unknown>;
}

/**
 * «No gasté nada» of an advance handed without expenses (§4): asked first, then the server takes a recent proof, so the face
 * every time (`withFreshProof`). What the server refuses is said as it says it.
 */
export function NothingSpent({ session, requestId, amount, onChanged }: NothingSpentProps) {
  const setSession = useSession((state) => state.setSession);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function declare() {
    setAsking(false);
    setBusy(true);
    setNotice(null);
    try {
      const result = await nothingSpent(session, requestId, setSession);
      if (result.kind === "refused") {
        setNotice(result.fields["request"] ?? Object.values(result.fields)[0] ?? "No se pudo avisar que no gastó nada.");
        return;
      }
      await onChanged();
    } catch (error) {
      if (!(error instanceof ApiError && error.code === "cancelled")) setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {notice === null ? null : <Note kind="warn">{notice}</Note>}
      <Button kind="secondary" title="No gasté nada" disabled={busy} onPress={() => {
        setAsking(true);
      }} />
      {asking ? (
        <Dialog
          title="¿No gastó nada del anticipo?"
          body={`Devolverá los ${money(amount)} completos y ya no podrá agregar gastos a este anticipo.`}
          buttons={[
            { label: "No", onPress: () => { setAsking(false); } },
            { label: "Sí, no gasté nada", primary: true, onPress: () => void declare() },
          ]}
        />
      ) : null}
    </>
  );
}
