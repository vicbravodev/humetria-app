import { deviceFiles } from "../../../lib/expenses-offline/files";

const mockMade: string[] = [];
const mockCopied: string[] = [];
const mockDeleted: string[] = [];
const mockPresent = new Set<string>();

jest.mock("expo-file-system", () => {
  function joined(parts: (string | { uri: string })[]): string {
    return parts.map((part) => (typeof part === "string" ? part : part.uri)).join("/");
  }
  return {
    Paths: { document: { uri: "file:///docs" } },
    Directory: class {
      uri: string;
      constructor(...parts: (string | { uri: string })[]) {
        this.uri = joined(parts);
      }
      get exists() {
        return mockPresent.has(this.uri);
      }
      create() {
        mockMade.push(this.uri);
      }
      delete() {
        mockDeleted.push(this.uri);
      }
    },
    File: class {
      uri: string;
      constructor(...parts: (string | { uri: string })[]) {
        this.uri = joined(parts);
      }
      get exists() {
        return mockPresent.has(this.uri);
      }
      copy(destination: { uri: string }) {
        mockCopied.push(`${this.uri} -> ${destination.uri}`);
        return Promise.resolve();
      }
    },
  };
});

beforeEach(() => {
  mockMade.length = 0;
  mockCopied.length = 0;
  mockDeleted.length = 0;
  mockPresent.clear();
});

describe("deviceFiles", () => {
  it("copies a picked file into the app's documents, by company and entry, never the cache", async () => {
    const files = deviceFiles("alba");

    await expect(files.copyIn("d-1", "file:///cache/ImagePicker/a.jpg", "receipt-ticket.jpg")).resolves.toBe("file:///docs/humetria-expenses/alba/d-1/receipt-ticket.jpg");

    expect(mockMade).toEqual(["file:///docs/humetria-expenses/alba/d-1"]);
    expect(mockCopied).toEqual(["file:///cache/ImagePicker/a.jpg -> file:///docs/humetria-expenses/alba/d-1/receipt-ticket.jpg"]);
  });

  it("leaves a file already there as it is", async () => {
    await deviceFiles("alba").copyIn("d-1", "file:///docs/humetria-expenses/alba/d-1/receipt-ticket.jpg", "receipt-ticket.jpg");

    expect(mockCopied).toEqual([]);
  });

  it("keeps a name that could not be a path inside its folder", async () => {
    await expect(deviceFiles("alba").copyIn("d-1", "file:///cache/x.pdf", "receipt-../../otro/x.pdf")).resolves.toBe("file:///docs/humetria-expenses/alba/d-1/receipt-..-..-otro-x.pdf");
  });

  it("drops the folder of an entry when it is there, and says whether a file is", async () => {
    const files = deviceFiles("alba");
    mockPresent.add("file:///docs/humetria-expenses/alba/d-1");
    mockPresent.add("file:///docs/humetria-expenses/alba/d-1/receipt-ticket.jpg");

    await files.remove("d-2");
    await files.remove("d-1");

    expect(mockDeleted).toEqual(["file:///docs/humetria-expenses/alba/d-1"]);
    await expect(files.exists("file:///docs/humetria-expenses/alba/d-1/receipt-ticket.jpg")).resolves.toBe(true);
    await expect(files.exists("file:///docs/humetria-expenses/alba/d-2/x.jpg")).resolves.toBe(false);
  });
});
