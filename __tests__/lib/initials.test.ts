import { initials } from "../../lib/initials";

describe("initials", () => {
  it("takes the first letter of the first two words", () => {
    expect(initials("Ximena Chávez")).toBe("XC");
    expect(initials("ximena chávez lópez")).toBe("XC");
  });

  it("skips the small words of a name, as a person reads it", () => {
    expect(initials("Alba del Bajío")).toBe("AB");
    expect(initials("María de la Luz")).toBe("ML");
  });

  it("gives one letter for a single word, and nothing for nothing", () => {
    expect(initials("Constructora")).toBe("C");
    expect(initials("   ")).toBe("");
  });
});
