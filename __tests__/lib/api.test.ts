import { apiUrl, DEFAULT_API_BASE_URL, resolveApiBaseUrl } from "../../lib/api";

describe("api", () => {
  it("defaults to the local Sail backend", () => {
    expect(DEFAULT_API_BASE_URL).toBe("http://localhost");
    expect(resolveApiBaseUrl(undefined)).toBe("http://localhost");
    expect(resolveApiBaseUrl("")).toBe("http://localhost");
  });

  it("uses the configured base URL without trailing slashes", () => {
    expect(resolveApiBaseUrl("https://api.humetria.test/")).toBe("https://api.humetria.test");
  });

  it("builds worker API URLs", () => {
    expect(apiUrl("/api/worker/v1/me", "http://localhost")).toBe(
      "http://localhost/api/worker/v1/me",
    );
  });
});
