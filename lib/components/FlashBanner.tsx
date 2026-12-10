import { useEffect } from "react";

import { useFlash } from "../flash";
import { Note } from "./Note";

const SHOWN_MS = 4_000;

/** The notice a finished step left (`useFlash`), on top of the page for 4 seconds. */
export function FlashBanner() {
  const message = useFlash((state) => state.message);
  const dismiss = useFlash((state) => state.dismiss);

  useEffect(() => {
    if (message === null) return undefined;
    const timer = setTimeout(dismiss, SHOWN_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [message, dismiss]);

  if (message === null) return null;
  return (
    <Note kind="warn" lead={message.title}>
      {message.body}
    </Note>
  );
}
