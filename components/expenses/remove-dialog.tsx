import { Dialog } from "../../lib/components/Dialog";
import { money } from "../../lib/expense-words";

/** What happens to an expense taken off, by where it was. */
export const REMOVE_WORDS = {
  pending: "Se borra de «Por enviar» con su comprobante. No se puede deshacer.",
  phone: "Se borra de este teléfono con su comprobante. No se puede deshacer.",
  line: "Sale de esta solicitud con su comprobante. No se puede deshacer.",
};

/** «¿Quitar Alimentos de $350.00?»: the red question before an expense goes; «No» keeps it. */
export function RemoveDialog({ category, amount, body, onRemove, onKeep }: { category: string; amount: string; body: string; onRemove: () => void; onKeep: () => void }) {
  return (
    <Dialog
      title={`¿Quitar ${category} de ${money(amount)}?`}
      body={body}
      buttons={[
        { label: "No", onPress: onKeep },
        { label: "Sí, quitar", primary: true, danger: true, onPress: onRemove },
      ]}
    />
  );
}
