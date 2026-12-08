import { create } from "zustand";

export interface Flash {
  title: string;
  body: string;
}

interface FlashState {
  message: Flash | null;
  show: (message: Flash) => void;
  dismiss: () => void;
}

/** A short notice that outlives the screen that raised it: Inicio shows it for a few seconds («Canceló la verificación»). */
export const useFlash = create<FlashState>((set) => ({
  message: null,
  show: (message) => {
    set({ message });
  },
  dismiss: () => {
    set({ message: null });
  },
}));
