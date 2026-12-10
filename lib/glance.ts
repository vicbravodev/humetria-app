import AsyncStorage from "@react-native-async-storage/async-storage";
import { AndroidImportance, dismissNotificationAsync, scheduleNotificationAsync, setNotificationChannelAsync } from "expo-notifications";
import { Platform } from "react-native";

import { AndroidGlance } from "../modules/android-glance";
import DayActivity, { type DayActivityHandle } from "../widgets/day-activity";
import DayWidget from "../widgets/day-widget";
import type { HomeCompany, NextMark } from "../types/worker";
import { arcFill } from "./arc";
import { brandPalette, mix } from "./brand";
import { type Day, type DayMark, dayPlan, type DayState, dayWorked } from "./day";
import { liveDayChoice } from "./live-day";
import { syncQuickActions } from "./quick-actions";

/*
 * The day seen without opening the app: the widget, the Live Activity on the locked screen and the Dynamic Island (iOS) and the
 * ongoing notification (Android). Dressed in the company (its color and initials) with the time worked and the arc of Hoy, as
 * Victor approved them on the canvas (2026-12-08). A tap only opens Hoy.
 */

export interface GlanceStep {
  name: string;
  /** «9:02» once taken, "" before. */
  time: string;
  kind: "done" | "next" | "todo";
  /** How long the stretch before it lasted, «2 min» or «1 h 06»: the line from the mark before; "" until both are taken. */
  gap: string;
}

export interface DayGlance {
  state: DayState;
  title: string;
  detail: string;
  /** The next step's name, or "" when there is none: iOS keeps the widget's props only without nulls. */
  next: string;
  /** What a tap on a glance opens: always Hoy, so a tap by mistake never records a mark. */
  url: string;
  /** The next mark's screen, only for the long press that names it (quick actions); "" when there is none. */
  markUrl: string;
  company: string;
  initials: string;
  /** The company's color as picked, and the text that reads on it: the Live Activity and the widget are this band. */
  band: string;
  onBand: string;
  /** The h's track over the band, solid: dots that overlap with transparency look beaded. */
  bandTrack: string;
  /** The company's tone that reads on black: the Dynamic Island. */
  soft: string;
  /** The soft tone halfway into black: the stretch of the island that is still running. */
  softDim: string;
  /** «Trabajando», «En comida»…; "" without a day. */
  status: string;
  /** «desde las 9:02». */
  since: string;
  /** The time worked when the glance was made, «3:10»: a widget's snapshot. */
  worked: string;
  /** ISO time from which a running timer shows the time worked (or, in the lunch, the lunch); "" when nothing runs. */
  timerFrom: string;
  /** ISO time of the last mark, "" without one: each mark starts a fresh Live Activity, and the exit says when it leaves. */
  markedAt: string;
  /** The share of the agreed day worked, 0 to 1: the arc. */
  share: number;
  steps: GlanceStep[];
}

export const DAY_ONGOING_ID = "day-ongoing";

const HOY = "humetria://";

const STATUS: Record<DayState, string> = { not_started: "Sin entrada", working: "Trabajando", on_break: "En comida", finished: "Jornada terminada", none: "" };

const STEPS: { type: NextMark; name: string }[] = [
  { type: "start", name: "Entrada" },
  { type: "break_start", name: "Comida" },
  { type: "break_end", name: "Regreso" },
  { type: "end", name: "Salida" },
];

function clock(time: string): string {
  return time.replace(/^0(\d)/, "$1");
}

function hoursLabel(minutes: number): string {
  return `${String(Math.floor(minutes / 60))}:${String(minutes % 60).padStart(2, "0")}`;
}

function stretch(from: DayMark | undefined, to: DayMark | undefined): string {
  if (from === undefined || to === undefined) return "";
  const minutes = Math.round((Date.parse(to.at) - Date.parse(from.at)) / 60_000);
  if (minutes < 60) return `${String(minutes)} min`;
  return `${String(Math.floor(minutes / 60))} h ${String(minutes % 60).padStart(2, "0")}`;
}

function dress(company: HomeCompany | null): Pick<DayGlance, "company" | "initials" | "band" | "onBand" | "bandTrack" | "soft" | "softDim"> {
  const colors = company?.colors ?? null;
  const light = brandPalette("light", colors);
  const soft = brandPalette("dark", colors).primary;
  return {
    company: company?.name ?? "Humetría",
    initials: company?.initials ?? "H",
    band: light.band,
    onBand: light.onBand,
    bandTrack: mix(light.band, light.onBand, 0.28),
    soft,
    softDim: mix("#000000", soft, 0.5),
  };
}

/** When a timer that counts up must have started to show the time worked: the open stretch, earlier by what came before it. */
function workedTimerFrom(day: Day): string {
  const last = day.marks.at(-1);
  if (last === undefined) return "";
  // The counted part of the lunch (LFT 63 and 64) is time worked too.
  const before = dayWorked(day, new Date(Date.parse(last.at)));
  return new Date(Date.parse(last.at) - before * 60_000).toISOString();
}

function steps(day: Day, next: NextMark | null): GlanceStep[] {
  const taken = STEPS.map(({ type }) => day.marks.findLast((mark) => mark.type === type));
  return STEPS.map(({ type, name }, index) => {
    const mark = taken[index];
    if (mark !== undefined) return { name, time: clock(mark.time), kind: "done", gap: index === 0 ? "" : stretch(taken[index - 1], mark) };
    return { name, time: "", kind: type === next ? "next" : "todo", gap: "" };
  });
}

/** What a glance says of the day: a tap opens Hoy, where the big button is the next step. */
export function dayGlance(day: Day | null, now: Date, company: HomeCompany | null = null): DayGlance {
  const look = dress(company);
  if (day === null) {
    return { state: "none", title: "Hoy no tiene marcas por hacer", detail: "", next: "", url: HOY, markUrl: "", ...look, status: "", since: "", worked: "", timerFrom: "", markedAt: "", share: 0, steps: [] };
  }
  const plan = dayPlan(day, now);
  const last = day.marks.at(-1);
  const first = day.marks.find((mark) => mark.type === "start");
  const since = plan.state === "on_break" ? last : first;
  return {
    state: plan.state,
    title: plan.title,
    detail: plan.detail ?? "",
    next: plan.primary?.label ?? "",
    url: HOY,
    markUrl: plan.primary === null ? "" : `humetria://mark?type=${plan.primary.type}`,
    ...look,
    status: STATUS[plan.state],
    since: since === undefined ? "" : `desde las ${clock(since.time)}`,
    worked: hoursLabel(dayWorked(day, now)),
    timerFrom: plan.state === "working" ? workedTimerFrom(day) : plan.state === "on_break" && last !== undefined ? new Date(Date.parse(last.at)).toISOString() : "",
    markedAt: last === undefined ? "" : new Date(Date.parse(last.at)).toISOString(),
    share: arcFill(day, now).worked,
    steps: steps(day, plan.primary?.type ?? null),
  };
}

function isOpen(glance: DayGlance): boolean {
  return glance.state === "working" || glance.state === "on_break";
}

/**
 * The widget and the Live Activity read their props through the App Group, which a free signature (Personal Team) cannot
 * have: there they show black. Such a build says `EXPO_PUBLIC_IOS_EXTENSIONS=off`.
 */
export function extensionsOn(value: string | undefined): boolean {
  return value !== "off";
}

const EXTENSIONS = extensionsOn(process.env.EXPO_PUBLIC_IOS_EXTENSIONS);

/** The mark the Live Activity on screen follows: ActivityKit keeps no props the app can read back. */
const ACTIVITY_MARK = "humetria-live-day-activity";

const HOUR = 3_600_000;

/** iOS stops a Live Activity 8 hours after it starts and leaves it frozen on the locked screen; from then on it is stale. */
const ACTIVITY_LIFE = 8 * HOUR;

/** How long the ended day stays on the locked screen after the exit: long enough to see it closed, not the 4 hours of iOS. */
const CLOSED_SHOWN = 15 * 60_000;

async function endActivity(glance: DayGlance, current: DayActivityHandle[]): Promise<void> {
  await AsyncStorage.removeItem(ACTIVITY_MARK);
  if (glance.state !== "finished") {
    await Promise.all(current.map((activity) => activity.end("immediate")));
    return;
  }
  // It ends saying the day is over: an ended Live Activity keeps showing its last content, «Siguiente: marcar salida».
  const until = Date.parse(glance.markedAt) + CLOSED_SHOWN;
  const dismissal = until > Date.now() ? { after: new Date(until) } : "immediate";
  await Promise.all(current.map((activity) => activity.end(dismissal, glance)));
}

async function syncActivity(glance: DayGlance, extensions: boolean, live: boolean): Promise<void> {
  const current = DayActivity.getInstances();
  if (!extensions || !live) {
    await AsyncStorage.removeItem(ACTIVITY_MARK);
    await Promise.all(current.map((activity) => activity.end("immediate")));
    return;
  }
  if (!isOpen(glance)) {
    await endActivity(glance, current);
    return;
  }
  const stale = new Date(Date.parse(glance.markedAt) + ACTIVITY_LIFE);
  const [first, ...extra] = current;
  await Promise.all(extra.map((activity) => activity.end("immediate")));
  if (first !== undefined && (await AsyncStorage.getItem(ACTIVITY_MARK)) === glance.markedAt) {
    await first.update(glance, stale);
    return;
  }
  // A new mark starts a fresh Live Activity, so it lives 8 hours from there and not from the entry.
  if (first !== undefined) await first.end("immediate");
  DayActivity.start(glance, glance.url, stale);
  await AsyncStorage.setItem(ACTIVITY_MARK, glance.markedAt);
}

/** Android 16 and later: the day as a Live Update, drawn by the app's own module; before, the plain ongoing notification. */
function syncLiveUpdate(glance: DayGlance, live: boolean): boolean {
  if (AndroidGlance === null || !AndroidGlance.liveUpdates()) return false;
  if (live && isOpen(glance)) AndroidGlance.showLive(glance);
  else AndroidGlance.hideLive();
  return true;
}

async function syncOngoing(glance: DayGlance, live: boolean): Promise<void> {
  if (syncLiveUpdate(glance, live)) return;
  if (!live || !isOpen(glance)) {
    await dismissNotificationAsync(DAY_ONGOING_ID);
    return;
  }
  await setNotificationChannelAsync("day", { name: "Mi día", importance: AndroidImportance.LOW });
  await scheduleNotificationAsync({
    identifier: DAY_ONGOING_ID,
    content: { title: glance.title, body: glance.next === "" ? glance.detail : `${glance.detail} · Siguiente: ${glance.next}`, sticky: true, autoDismiss: false, data: { url: glance.url } },
    trigger: { channelId: "day" },
  });
}

async function attempt(step: () => Promise<void>): Promise<void> {
  try {
    await step();
  } catch {
    // Expo Go, an iPhone without Live Activities, a phone that turned notifications off: the app still shows the day.
  }
}

/** Puts the day on every glance of this phone; one that is not available never fails the screen. */
export async function syncGlances(glance: DayGlance, extensions: boolean = EXTENSIONS): Promise<void> {
  if (extensions || Platform.OS === "android") {
    await attempt(() => {
      DayWidget.show(glance);
      return Promise.resolve();
    });
  }
  await syncQuickActions(glance);
  const live = (await liveDayChoice().catch(() => null)) === "on";
  if (Platform.OS === "ios") await attempt(() => syncActivity(glance, extensions, live));
  if (Platform.OS === "android") await attempt(() => syncOngoing(glance, live));
}
