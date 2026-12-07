import { ApiError } from "../../lib/api";
import { CryptoUnavailableError } from "../../lib/crypto";
import { errorMessage } from "../../lib/error-messages";

describe("errorMessage", () => {
  it.each<[Error, string]>([
    [new ApiError("session_expired", 401), "Su sesión terminó."],
    [new ApiError("key_unusable", 401), "Abra su invitación para registrar este teléfono."],
    [new ApiError("invitation_unusable", 410), "Esta invitación ya no sirve."],
    [new ApiError("validation_failed", 422), "Intente de nuevo."],
    [new ApiError("upgrade_required", 426), "Actualice la app."],
    [new ApiError("too_many_requests", 429), "Espere un momento."],
    [new ApiError("network_error", 0), "Revise su conexión e intente de nuevo."],
    [new CryptoUnavailableError(), "Esta versión de la app todavía no puede registrar su teléfono."],
    [new Error("boom"), "Algo salió mal. Intente de nuevo."],
  ])("describes %s", (error, message) => {
    expect(errorMessage(error)).toBe(message);
  });
});
