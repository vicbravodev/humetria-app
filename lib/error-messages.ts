import { ApiError } from "./api";
import { CryptoUnavailableError } from "./crypto";

const BY_CODE: Partial<Record<string, string>> = {
  session_expired: "Su sesión terminó.",
  key_unusable: "Abra su invitación para registrar este teléfono.",
  invitation_unusable: "Esta invitación ya no sirve.",
  network_error: "Revise su conexión e intente de nuevo.",
};

const BY_STATUS: Partial<Record<number, string>> = {
  422: "Intente de nuevo.",
  426: "Actualice la app.",
  429: "Espere un momento.",
};

export function errorMessage(error: unknown): string {
  if (error instanceof CryptoUnavailableError) {
    return "Esta versión de la app todavía no puede registrar su teléfono.";
  }
  const known =
    error instanceof ApiError ? (BY_CODE[error.code] ?? BY_STATUS[error.status]) : undefined;
  return known ?? "Algo salió mal. Intente de nuevo.";
}
