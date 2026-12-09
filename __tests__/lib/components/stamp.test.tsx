import { render, screen } from "@testing-library/react-native";

import { Stamp, stampGeometry } from "../../../lib/components/Stamp";

describe("Stamp", () => {
  it("is one image that says the kind, the company and date, and the time", async () => {
    await render(<Stamp time="14:01" top="SALIDA A COMER" bottom="ALBA DEL BAJÍO · 9 DIC 2026" ink="#FFFFFF" />);

    expect(screen.getByRole("image", { name: "SALIDA A COMER, ALBA DEL BAJÍO · 9 DIC 2026, 14:01" })).toBeTruthy();
  });

  it("tilts its drawing, not its view: a turned view left a square of another green behind it on Android", async () => {
    await render(<Stamp time="14:01" top="SALIDA A COMER" bottom="ALBA DEL BAJÍO · 9 DIC 2026" ink="#FFFFFF" animated={false} />);

    expect(screen.getByRole("image")).not.toHaveStyle({ transform: [{ rotate: "-3deg" }] });
    expect(screen.getByTestId("stamp-time")).toHaveStyle({ transform: [{ rotate: "-3deg" }] });
  });

  it("draws a flagged mark with a dashed ring", async () => {
    await render(<Stamp time="15:01" top="REGRESO · SEÑALADO" bottom="LIMONAR · 9 DIC 2026" ink="#1F2A00" flagged />);

    expect(screen.getByTestId("stamp-ring").props.strokeDasharray).toEqual([7, 6]);
  });
});

describe("stampGeometry", () => {
  it("keeps the canvas proportions: two rings, the text between them and the time a quarter of the size", () => {
    expect(stampGeometry(236)).toEqual({ center: 118, outer: 114, inner: 88, top: 95, bottom: 105, label: 13, time: 55, baseline: 137 });
  });
});
