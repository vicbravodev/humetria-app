import { Platform } from "react-native";

import type {
  ApiSession,
  Company,
  InvitationPreview,
  Person,
  Registration,
  SignInResult,
} from "../types/worker";
import { ApiError, apiFetch } from "./api";
import { HardwareKey } from "../modules/hardware-key";
import { newDeviceKey, type PhoneKey, signAsPhone } from "./device-key";
import { isRecord } from "./guards";
import type { InvitationInput } from "./invitation-token";
import { getItem, removeItem, setItem } from "./storage";

const DEVICE_KEY = "worker_device";
export const PENDING_KEY = "worker_pending_registration";

export interface StoredDevice extends PhoneKey {
  slug: string;
}

interface PendingRegistration extends PhoneKey {
  token: string;
}

interface Challenge {
  challenge: string;
  challengeExpiresAt: string;
}

function isCompany(value: unknown): value is Company {
  return isRecord(value) && typeof value["slug"] === "string" && typeof value["name"] === "string";
}

function isPerson(value: unknown): value is Person {
  return (
    isRecord(value) &&
    typeof value["firstName"] === "string" &&
    typeof value["fullName"] === "string"
  );
}

function isApiSession(value: unknown): value is ApiSession {
  return (
    isRecord(value) &&
    typeof value["token"] === "string" &&
    typeof value["idleMinutes"] === "number" &&
    typeof value["expiresAt"] === "string"
  );
}

function isChallenge(value: unknown): value is Challenge {
  return (
    isRecord(value) &&
    typeof value["challenge"] === "string" &&
    typeof value["challengeExpiresAt"] === "string"
  );
}

function isGreeted(value: unknown): value is InvitationPreview["person"] {
  return isRecord(value) && typeof value["firstName"] === "string";
}

function isPreview(value: unknown): value is InvitationPreview {
  return (
    isRecord(value) &&
    isCompany(value["company"]) &&
    isGreeted(value["person"]) &&
    (value["center"] === null || typeof value["center"] === "string") &&
    isChallenge(value)
  );
}

function isRegistration(value: unknown): value is Registration {
  return (
    isRecord(value) &&
    isCompany(value["company"]) &&
    isPerson(value["person"]) &&
    typeof value["deviceKeyId"] === "string" &&
    isApiSession(value["session"])
  );
}

function isSignInResult(value: unknown): value is SignInResult {
  return isRecord(value) && isApiSession(value["session"]) && isPerson(value["person"]);
}

function isDeviceKey(value: unknown): value is PhoneKey {
  return (
    isRecord(value) &&
    typeof value["deviceKeyId"] === "string" &&
    typeof value["publicKey"] === "string" &&
    typeof value["privateKey"] === "string" &&
    (value["hardware"] === undefined || typeof value["hardware"] === "boolean")
  );
}

function isStoredDevice(value: unknown): value is StoredDevice {
  return isDeviceKey(value) && "slug" in value && typeof value.slug === "string";
}

function isPendingRegistration(value: unknown): value is PendingRegistration {
  return isDeviceKey(value) && "token" in value && typeof value.token === "string";
}

function expectShape<T>(value: unknown, guard: (candidate: unknown) => candidate is T): T {
  if (!guard(value)) throw new ApiError("invalid_response", 200);
  return value;
}

async function readJson<T>(
  key: string,
  guard: (candidate: unknown) => candidate is T,
): Promise<T | null> {
  const raw = await getItem(key);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return guard(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function readDevice(): Promise<StoredDevice | null> {
  return readJson(DEVICE_KEY, isStoredDevice);
}

/** Forgets the phone's key: the stored record and, when it lives in the hardware, the key itself. */
export async function forgetDevice(): Promise<void> {
  const device = await readDevice();
  if (device?.hardware === true) await HardwareKey?.deleteKey(device.deviceKeyId).catch(() => undefined);
  await removeItem(DEVICE_KEY);
}

/** The invitation as the app goes on with it: always by its token, even when the person typed its code. */
export interface OpenedInvitation extends InvitationPreview {
  token: string;
}

function isPreviewWithToken(value: unknown): value is InvitationPreview & { token: string } {
  return isPreview(value) && "token" in value && typeof value.token === "string";
}

export async function previewInvitation(invitation: InvitationInput): Promise<OpenedInvitation> {
  const response = await apiFetch("/invitations/preview", { method: "POST", body: invitation });
  if ("code" in invitation) return expectShape(response, isPreviewWithToken);
  const { company, person, center, challenge, challengeExpiresAt } = expectShape(response, isPreview);
  return { company, person, center, challenge, challengeExpiresAt, token: invitation.token };
}

// The key is persisted before sending so that a retry after a lost response
// presents the same deviceKeyId.
async function pendingRegistration(token: string): Promise<PendingRegistration> {
  const pending = await readJson(PENDING_KEY, isPendingRegistration);
  if (pending?.token === token) return pending;

  const created = { token, ...(await newDeviceKey()) };
  await setItem(PENDING_KEY, JSON.stringify(created));
  return created;
}

function deviceDescription(): { platform: "ios" | "android"; label: string } {
  return Platform.OS === "ios"
    ? { platform: "ios", label: "iPhone" }
    : { platform: "android", label: "Teléfono Android" };
}

export async function registerDevice(token: string, challenge: string): Promise<Registration> {
  const pending = await pendingRegistration(token);
  const { deviceKeyId, publicKey, privateKey } = pending;
  const signature = await signAsPhone(pending, challenge, "register:", null);
  const response = await apiFetch("/registrations", {
    method: "POST",
    body: { token, challenge, deviceKeyId, publicKey, signature, device: deviceDescription() },
  });
  const registration = expectShape(response, isRegistration);

  const device: StoredDevice = {
    deviceKeyId,
    publicKey,
    privateKey,
    ...(pending.hardware === undefined ? {} : { hardware: pending.hardware }),
    slug: registration.company.slug,
  };
  await setItem(DEVICE_KEY, JSON.stringify(device));
  await removeItem(PENDING_KEY);
  return registration;
}

/** Opens a session by signing; `prompt` asks for the face or the finger, null where the step already asked. */
export async function signIn(slug: string, deviceKeyId: string, prompt: string | null = null): Promise<SignInResult> {
  const device = await readDevice();
  if (device?.deviceKeyId !== deviceKeyId) throw new ApiError("key_unusable", 401);

  const path = `/companies/${encodeURIComponent(slug)}/sessions`;
  const { challenge } = expectShape(
    await apiFetch(`${path}/challenge`, { method: "POST", body: { deviceKeyId } }),
    isChallenge,
  );
  const signature = await signAsPhone(device, challenge, "session:", prompt);
  const response = await apiFetch(path, {
    method: "POST",
    body: { deviceKeyId, challenge, signature },
  });
  return expectShape(response, isSignInResult);
}
