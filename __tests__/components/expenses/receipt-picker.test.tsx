import { getDocumentAsync } from "expo-document-picker";
import { launchImageLibraryAsync } from "expo-image-picker";

import { pickFile, pickFromPhotos } from "../../../components/expenses/receipt-picker";

jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Compatible: "compatible" },
}));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
});

describe("picking a receipt from Fotos", () => {
  it("asks iPhone for a JPEG and hands the photo with its weight and pixels", async () => {
    jest.mocked(launchImageLibraryAsync).mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///photos/ticket.jpg", width: 3000, height: 4000, fileSize: 2_000_000, mimeType: "image/jpeg", type: "image" }],
    });

    await expect(pickFromPhotos()).resolves.toEqual({
      uri: "file:///photos/ticket.jpg", name: "comprobante.jpg", kind: "photo", size: 2_000_000, pixels: 12_000_000, mimeType: "image/jpeg",
    });
    expect(launchImageLibraryAsync).toHaveBeenCalledWith({ mediaTypes: ["images"], quality: 0.7, preferredAssetRepresentationMode: "compatible" });
  });

  it("names a PNG as one, and hands nothing when the person closes Fotos", async () => {
    jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///p.png", width: 10, height: 10, mimeType: "image/png", type: "image" }] });
    await expect(pickFromPhotos()).resolves.toMatchObject({ name: "comprobante.png", size: null });

    jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce({ canceled: true, assets: null });
    await expect(pickFromPhotos()).resolves.toBeNull();
  });
});

describe("picking a receipt from the files", () => {
  it("hands the XML of an invoice or a PDF by its extension", async () => {
    jest.mocked(getDocumentAsync).mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///f.xml", name: "FAC-1.XML", size: 3000, mimeType: "text/xml", lastModified: 0 }] });
    await expect(pickFile()).resolves.toEqual({ uri: "file:///f.xml", name: "FAC-1.XML", kind: "xml", size: 3000, pixels: null, mimeType: "text/xml" });
    expect(getDocumentAsync).toHaveBeenCalledWith({ type: "*/*", copyToCacheDirectory: true });

    jest.mocked(getDocumentAsync).mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///f.pdf", name: "ticket.pdf", lastModified: 0 }] });
    await expect(pickFile()).resolves.toMatchObject({ kind: "pdf", size: null, mimeType: null });
  });

  it("says a file that is no receipt, and hands nothing when the person closes the files", async () => {
    jest.mocked(getDocumentAsync).mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///f.docx", name: "notas.docx", lastModified: 0 }] });
    await expect(pickFile()).resolves.toBe("unknown");

    jest.mocked(getDocumentAsync).mockResolvedValueOnce({ canceled: true, assets: null });
    await expect(pickFile()).resolves.toBeNull();
  });
});
