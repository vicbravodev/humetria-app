import { codeSlots, isCompleteInvitation } from "../../lib/invitation-code";

describe("codeSlots", () => {
  it("shows eight empty boxes before anything is typed", () => {
    expect(codeSlots("")).toEqual(["", "", "", "", "", "", "", ""]);
  });

  it("puts each letter in its box in capitals, without the dash or spaces the person typed", () => {
    expect(codeSlots("k7q4-mp")).toEqual(["K", "7", "Q", "4", "M", "P", "", ""]);
    expect(codeSlots(" k7q4 mp2x ")).toEqual(["K", "7", "Q", "4", "M", "P", "2", "X"]);
  });

  it("keeps only the first eight", () => {
    expect(codeSlots("K7Q4MP2XZZ")).toEqual(["K", "7", "Q", "4", "M", "P", "2", "X"]);
  });

  it("leaves the boxes empty when a link was pasted", () => {
    expect(codeSlots("https://humetria.com.mx/access/abc")).toEqual(["", "", "", "", "", "", "", ""]);
  });
});

describe("isCompleteInvitation", () => {
  it("waits for the eight letters of a code", () => {
    expect(isCompleteInvitation("K7Q4-MP2")).toBe(false);
    expect(isCompleteInvitation("K7Q4-MP2X")).toBe(true);
  });

  it("takes a pasted link at once", () => {
    expect(isCompleteInvitation("https://humetria.com.mx/access/abc")).toBe(true);
  });

  it("takes nothing when the field is empty", () => {
    expect(isCompleteInvitation("   ")).toBe(false);
  });
});
