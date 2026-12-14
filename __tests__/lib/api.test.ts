import {
  API_BASE,
  APP_VERSION,
  ApiError,
  apiFetch,
  apiFetchText,
  apiSend,
  apiUpload,
  apiUrl,
  onSessionRejected,
  DEFAULT_API_BASE_URL,
  PRODUCTION_API_BASE_URL,
  resolveApiBaseUrl,
} from "../../lib/api";

describe("api", () => {
  it("defaults to the local Sail backend while developing", () => {
    expect(DEFAULT_API_BASE_URL).toBe("http://localhost");
    expect(resolveApiBaseUrl(undefined, true)).toBe("http://localhost");
    expect(resolveApiBaseUrl("", true)).toBe("http://localhost");
  });

  // iOS 1.1.1 (build 2) was archived in Xcode, which never reads eas.json: it shipped pointing at localhost (2026-12-10).
  it("defaults to production in a release build that came without the URL", () => {
    expect(PRODUCTION_API_BASE_URL).toBe("https://humetria.com.mx");
    expect(resolveApiBaseUrl(undefined, false)).toBe("https://humetria.com.mx");
    expect(resolveApiBaseUrl("", false)).toBe("https://humetria.com.mx");
  });

  it("never lets a release build talk to the phone, the local network or plain http", () => {
    for (const local of ["http://localhost", "http://127.0.0.1:8080", "http://192.168.68.59:8080", "http://10.0.2.2", "http://172.20.1.4", "http://mac.local:8080", "http://humetria.com.mx"]) {
      expect(resolveApiBaseUrl(local, false)).toBe("https://humetria.com.mx");
    }
    expect(resolveApiBaseUrl("https://staging.humetria.com.mx", false)).toBe("https://staging.humetria.com.mx");
  });

  it("lets a release build reach the Mac only when it says so", () => {
    expect(resolveApiBaseUrl("http://192.168.68.59:8080", false, true)).toBe("http://192.168.68.59:8080");
  });

  it("uses the configured base URL without trailing slashes", () => {
    expect(resolveApiBaseUrl("https://api.humetria.test/", false)).toBe("https://api.humetria.test");
    expect(resolveApiBaseUrl("http://192.168.68.59:8080", true)).toBe("http://192.168.68.59:8080");
  });

  it("builds worker API URLs", () => {
    expect(apiUrl("/api/worker/v1/me", "http://localhost")).toBe(
      "http://localhost/api/worker/v1/me",
    );
  });
});

describe("apiFetch", () => {
  let fetchSpy: jest.SpiedFunction<typeof fetch>;

  function respond(status: number, body: string) {
    fetchSpy.mockResolvedValue(new Response(body, { status }));
  }

  beforeEach(() => {
    fetchSpy = jest.spyOn(globalThis, "fetch");
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it("targets the worker API", () => {
    expect(API_BASE).toBe("http://localhost/api/worker/v1");
  });

  it("sends Accept and X-App-Version and returns the parsed body", async () => {
    respond(200, JSON.stringify({ ok: true }));

    await expect(apiFetch("/ping")).resolves.toEqual({ ok: true });

    expect(fetchSpy).toHaveBeenCalledWith("http://localhost/api/worker/v1/ping", {
      method: "GET",
      headers: { Accept: "application/json", "X-App-Version": APP_VERSION },
      credentials: "omit",
    });
  });

  it("sends a JSON body and a bearer token", async () => {
    respond(201, "{}");

    await apiFetch("/things", { method: "POST", body: { token: "abc" }, sessionToken: "s-1" });

    expect(fetchSpy).toHaveBeenCalledWith("http://localhost/api/worker/v1/things", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "X-App-Version": APP_VERSION,
        "Content-Type": "application/json",
        Authorization: "Bearer s-1",
      },
      credentials: "omit",
      body: JSON.stringify({ token: "abc" }),
    });
  });

  it("throws ApiError with the code and status from the response", async () => {
    respond(410, JSON.stringify({ code: "invitation_unusable" }));

    const error: unknown = await apiFetch("/x").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: "invitation_unusable", status: 410 });
  });

  it("keeps the error body for the caller to read what the contract puts there", async () => {
    respond(422, JSON.stringify({ code: "mark_rejected", reason: "outside_zone", next: ["start"] }));

    await expect(apiFetch("/x")).rejects.toMatchObject({
      code: "mark_rejected",
      body: { code: "mark_rejected", reason: "outside_zone", next: ["start"] },
    });
  });

  it("throws ApiError even when the error body is not JSON", async () => {
    respond(500, "<html>");

    await expect(apiFetch("/x")).rejects.toMatchObject({ code: "unknown", status: 500 });
  });

  it("throws ApiError network_error when the request never arrives", async () => {
    fetchSpy.mockRejectedValue(new TypeError("Network request failed"));

    await expect(apiFetch("/x")).rejects.toMatchObject({ code: "network_error", status: 0 });
  });
});

describe("apiFetchText", () => {
  let fetchSpy: jest.SpiedFunction<typeof fetch>;

  beforeEach(() => {
    fetchSpy = jest.spyOn(globalThis, "fetch");
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it("reads a page the server renders, with the session", async () => {
    fetchSpy.mockResolvedValue(new Response("<html>Acta</html>", { status: 200 }));

    await expect(apiFetchText("/companies/acme/signatures/a-1/print", "s-1")).resolves.toBe("<html>Acta</html>");
    const call = fetchSpy.mock.calls.at(-1);
    expect(call?.[0]).toBe(`${API_BASE}/companies/acme/signatures/a-1/print`);
    expect(call?.[1]).toMatchObject({ method: "GET", credentials: "omit", headers: { Accept: "text/html", Authorization: "Bearer s-1", "X-App-Version": APP_VERSION } });
  });

  it("throws the contract's error, or network_error", async () => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ code: "proof_required" }), { status: 403 }));
    await expect(apiFetchText("/x", "s-1")).rejects.toMatchObject({ code: "proof_required", status: 403 });

    fetchSpy.mockResolvedValue(new Response("<html>404</html>", { status: 404 }));
    await expect(apiFetchText("/x", "s-1")).rejects.toMatchObject({ code: "unknown", status: 404 });

    fetchSpy.mockRejectedValue(new TypeError("offline"));
    await expect(apiFetchText("/x", "s-1")).rejects.toMatchObject({ code: "network_error", status: 0 });
  });
});

describe("apiUpload", () => {
  let fetchSpy: jest.SpiedFunction<typeof fetch>;

  beforeEach(() => {
    fetchSpy = jest.spyOn(globalThis, "fetch");
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  function form(): Promise<FormData> {
    const built = new FormData();
    built.append("file", new Blob(["jpg"], { type: "image/jpeg" }), "foto.jpg");
    return Promise.resolve(built);
  }

  it("posts the form as multipart, with the session, and returns the body", async () => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ id: "r-1" }), { status: 201 }));

    await expect(apiUpload("/companies/acme/expenses/requests", form, "s-1")).resolves.toEqual({ id: "r-1" });
    const [url, init] = fetchSpy.mock.calls.at(-1) ?? ["", undefined];
    expect(url).toBe(`${API_BASE}/companies/acme/expenses/requests`);
    expect(init).toMatchObject({ method: "POST", credentials: "omit", headers: { Accept: "application/json", "X-App-Version": APP_VERSION, Authorization: "Bearer s-1" } });
    // The boundary is the form's own: a Content-Type set by hand would lose it.
    expect(init?.headers).not.toHaveProperty("Content-Type");
    expect(init?.body instanceof FormData ? init.body.get("file") : null).toBeInstanceOf(Blob);
  });

  it("throws the contract's error with its body, or network_error when the form or the request never arrive", async () => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ code: "expense_refused", fields: { reason: "Corto" } }), { status: 422 }));
    await expect(apiUpload("/x", form, "s-1")).rejects.toMatchObject({ code: "expense_refused", status: 422, body: { fields: { reason: "Corto" } } });

    fetchSpy.mockRejectedValue(new TypeError("offline"));
    await expect(apiUpload("/x", form, "s-1")).rejects.toMatchObject({ code: "network_error", status: 0 });

    await expect(apiUpload("/x", () => Promise.reject(new Error("unreadable")), "s-1")).rejects.toMatchObject({ code: "network_error", status: 0 });
  });
});

describe("apiSend", () => {
  let fetchSpy: jest.SpiedFunction<typeof fetch>;
  const heard = jest.fn();
  let stop: () => void;

  beforeEach(() => {
    fetchSpy = jest.spyOn(globalThis, "fetch");
    heard.mockClear();
    stop = onSessionRejected(heard);
  });

  afterEach(() => {
    stop();
    fetchSpy.mockRestore();
  });

  function form(): Promise<FormData> {
    const built = new FormData();
    built.append("id", "0b6f9c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f");
    return Promise.resolve(built);
  }

  it("posts the form built inside the call, with the session, and says the status, the body and Retry-After", async () => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ code: "too_many_requests" }), { status: 429, headers: { "Retry-After": "30" } }));
    const build = jest.fn(form);

    await expect(apiSend("/companies/acme/expenses/pending", build, "s-1", 120_000)).resolves.toEqual({ status: 429, json: { code: "too_many_requests" }, retryAfter: 30 });

    expect(build).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls.at(-1) ?? ["", undefined];
    expect(url).toBe(`${API_BASE}/companies/acme/expenses/pending`);
    expect(init).toMatchObject({ method: "POST", credentials: "omit", headers: { Accept: "application/json", "X-App-Version": APP_VERSION, Authorization: "Bearer s-1" } });
    expect(init?.headers).not.toHaveProperty("Content-Type");
    expect(init?.body instanceof FormData ? init.body.get("id") : null).toBe("0b6f9c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("answers every status as it came, never throwing, and a body that is not JSON as null", async () => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ pending: { id: "d-1" } }), { status: 201 }));
    await expect(apiSend("/x", form, "s-1", 1000)).resolves.toEqual({ status: 201, json: { pending: { id: "d-1" } }, retryAfter: null });

    fetchSpy.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(apiSend("/x", form, "s-1", 1000)).resolves.toEqual({ status: 204, json: null, retryAfter: null });

    fetchSpy.mockResolvedValue(new Response("<html>", { status: 502, headers: { "Retry-After": "Wed, 21 Oct 2026 07:28:00 GMT" } }));
    await expect(apiSend("/x", form, "s-1", 1000)).resolves.toEqual({ status: 502, json: null, retryAfter: null });
  });

  it("has no status when there was no answer: no network, a form it could not build, or a wait past its time", async () => {
    fetchSpy.mockRejectedValue(new TypeError("offline"));
    await expect(apiSend("/x", form, "s-1", 1000)).resolves.toEqual({ status: null, json: null, retryAfter: null });

    await expect(apiSend("/x", () => Promise.reject(new Error("unreadable")), "s-1", 1000)).resolves.toEqual({ status: null, json: null, retryAfter: null });

    fetchSpy.mockImplementation((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(new DOMException("aborted", "AbortError"));
      });
    }));
    await expect(apiSend("/x", form, "s-1", 10)).resolves.toEqual({ status: null, json: null, retryAfter: null });
  });

  it("tells the listeners when the server ended the session, like any other call", async () => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ code: "session_expired" }), { status: 401 }));

    await expect(apiSend("/x", form, "tok-4", 1000)).resolves.toMatchObject({ status: 401 });

    expect(heard).toHaveBeenCalledWith("tok-4");
  });
});

describe("onSessionRejected", () => {
  let fetchSpy: jest.SpiedFunction<typeof fetch>;
  const heard = jest.fn();
  let stop: () => void;

  beforeEach(() => {
    fetchSpy = jest.spyOn(globalThis, "fetch");
    heard.mockClear();
    stop = onSessionRejected(heard);
  });

  afterEach(() => {
    stop();
    fetchSpy.mockRestore();
  });

  it("says which session the server ended, so the app can ask to enter again at once (Victor, 2026-12-09)", async () => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ code: "session_expired" }), { status: 401 }));

    await expect(apiFetch("/home", { sessionToken: "tok-1" })).rejects.toMatchObject({ code: "session_expired" });

    expect(heard).toHaveBeenCalledWith("tok-1");
  });

  it("hears it from a printed page too", async () => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ code: "session_expired" }), { status: 401 }));

    await expect(apiFetchText("/actas/1/print", "tok-2")).rejects.toMatchObject({ status: 401 });

    expect(heard).toHaveBeenCalledWith("tok-2");
  });

  it("hears it from an upload too, like any other call", async () => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ code: "session_expired" }), { status: 401 }));

    await expect(apiUpload("/x", () => Promise.resolve(new FormData()), "tok-3")).rejects.toMatchObject({ status: 401 });

    expect(heard).toHaveBeenCalledWith("tok-3");
  });

  it.each([
    ["a refusal that is not about the session", 403, "proof_required", "tok-1"],
    ["a key the server no longer knows (the device is forgotten instead)", 401, "key_unusable", "tok-1"],
    ["a 401 without a session (entering)", 401, "signature_invalid", undefined],
  ])("stays quiet for %s", async (_case, status, code, sessionToken) => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ code }), { status }));

    await expect(apiFetch("/x", sessionToken === undefined ? {} : { sessionToken })).rejects.toBeInstanceOf(ApiError);

    expect(heard).not.toHaveBeenCalled();
  });

  it("stops telling a listener that left", async () => {
    stop();
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ code: "session_expired" }), { status: 401 }));

    await expect(apiFetch("/home", { sessionToken: "tok-1" })).rejects.toBeInstanceOf(ApiError);

    expect(heard).not.toHaveBeenCalled();
  });
});
