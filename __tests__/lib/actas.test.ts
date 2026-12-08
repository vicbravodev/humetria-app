import { printToFileAsync } from "expo-print";
import { shareAsync } from "expo-sharing";

import { openActa } from "../../lib/actas";
import { ApiError, apiFetchText } from "../../lib/api";
import { withProof } from "../../lib/proof";

jest.mock("expo-print", () => ({ printToFileAsync: jest.fn(() => Promise.resolve({ uri: "file:///tmp/acta.pdf", numberOfPages: 1 })) }));
const moved: string[] = [];
jest.mock("expo-file-system", () => ({
  Paths: { cache: "file:///cache" },
  File: class {
    uri: string;
    exists = false;
    constructor(...parts: string[]) {
      this.uri = parts.join("/");
    }
    delete() {}
    move(destination: { uri: string }) {
      moved.push(`${this.uri} -> ${destination.uri}`);
      return Promise.resolve();
    }
  },
}));
jest.mock("expo-sharing", () => ({ shareAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("../../lib/api", () => ({ ...jest.requireActual<typeof import("../../lib/api")>("../../lib/api"), apiFetchText: jest.fn(() => Promise.resolve("<html>Acta de firma</html>")) }));
jest.mock("../../lib/proof", () => ({
  withProof: jest.fn((session: { token: string }, run: (token: string) => Promise<unknown>) => run(session.token)),
}));

const SESSION = { slug: "alba", name: "Ximena", token: "s-1" };

describe("openActa", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("reads the printed acta behind a recent proof, turns it into a PDF named by its folio and opens the share sheet", async () => {
    const renewed = jest.fn(() => Promise.resolve());

    await openActa(SESSION, { id: "a-1", folio: "ACT-2026-7F3K92QD" }, renewed);

    expect(withProof).toHaveBeenCalledWith(SESSION, expect.any(Function), renewed);
    expect(apiFetchText).toHaveBeenCalledWith("/companies/alba/signatures/a-1/print", "s-1");
    expect(printToFileAsync).toHaveBeenCalledWith({ html: "<html>Acta de firma</html>" });
    expect(moved).toEqual(["file:///tmp/acta.pdf -> file:///cache/ACT-2026-7F3K92QD.pdf"]);
    expect(shareAsync).toHaveBeenCalledWith("file:///cache/ACT-2026-7F3K92QD.pdf", { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "Acta de firma" });
  });

  it("makes no PDF when the acta cannot be read", async () => {
    jest.mocked(apiFetchText).mockRejectedValueOnce(new ApiError("not_found", 404));

    await expect(openActa(SESSION, { id: "a-1", folio: "ACT-2026-7F3K92QD" }, jest.fn())).rejects.toMatchObject({ code: "not_found" });
    expect(printToFileAsync).not.toHaveBeenCalled();
  });
});
