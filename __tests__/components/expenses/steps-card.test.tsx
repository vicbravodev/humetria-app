import { render, screen } from "@testing-library/react-native";

import { StepsCard } from "../../../components/expenses/steps-card";
import { reimbursementSteps } from "../../../lib/expense-steps";

describe("StepsCard", () => {
  it("draws the three boxes, and says which ones are done and where it is now", async () => {
    await render(<StepsCard steps={reimbursementSteps({ status: "awaiting_accounting", statusLabel: "Con contabilidad", approver: "Jorge Treviño" }, [])} />);

    expect(screen.getByLabelText("Su jefe: Jorge, listo")).toBeTruthy();
    expect(screen.getByLabelText("Contabilidad: lo tiene ahora")).toBeTruthy();
    expect(screen.getByLabelText("Pagado: falta")).toBeTruthy();
    expect(screen.getByTestId("steps-frame")).toBeTruthy();
  });

  it("has no frame once paid", async () => {
    await render(<StepsCard steps={reimbursementSteps({ status: "settled", statusLabel: "Liquidada", approver: "Jorge Treviño" }, [])} />);

    expect(screen.getByLabelText("Pagado: listo")).toBeTruthy();
    expect(screen.queryByTestId("steps-frame")).toBeNull();
  });

  it("trades the boxes for a note with the reasons when it was rejected", async () => {
    await render(<StepsCard steps={reimbursementSteps({ status: "rejected", statusLabel: "Rechazada", approver: null }, [{ rejectionReason: "La factura no es de la empresa." }, { rejectionReason: null }])} />);

    expect(screen.getByText("Se rechazó este reembolso.")).toBeTruthy();
    expect(screen.getByText("La factura no es de la empresa.")).toBeTruthy();
    expect(screen.queryByLabelText(/^Su jefe/)).toBeNull();
  });
});
