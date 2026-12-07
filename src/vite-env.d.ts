/// <reference types="vite/client" />

import type { Diagnostics } from './game';
import type { CommandName, SaveData } from './sim/sim';

interface ScreenPoint {
  x: number;
  y: number;
  visible: boolean;
}

declare global {
  interface Window {
    __THREE_GAME_TEST_HOOKS__?: {
      seed(value: number): { seed: number };
      setState(name: string): { state: string; mode: string };
      setPausedForScreenshot(paused: boolean): void;
      setReducedMotion(enabled: boolean): void;
      hideDebugUi(hidden: boolean): void;
    };
    __THREE_GAME_DIAGNOSTICS__?: Diagnostics;
    __BTS__?: {
      states: readonly string[];
      hash(): string;
      state(): {
        seed: number;
        tick: number;
        time: number;
        yaw: number;
        carouselPos: number;
        mode: string;
        coins: number;
        hand: string[];
        activeCase: number;
        shelfRow: number;
        tutorial: number;
        catalog: number;
        completed: string[];
        unified: string[];
        tools: number[];
        combo: number;
        duplicates: number;
        stamps: number;
        donation: number;
        floorBooks: number;
        shelved: number[];
        multiplier: number;
        stats: { picked: number; placed: number; sold: number; blooms: number };
      };
      log(): Array<[number, CommandName, number]>;
      candidate(): number;
      floorBook(designId: string): number;
      wantedFloorBooks(): number[];
      screenOfBook(e: number): ScreenPoint;
      screenOfCase(index: number): ScreenPoint;
      save(): SaveData;
    };
    claude?: {
      hot?: {
        data?: unknown;
        snapshot?(fn: () => unknown): void;
        ready?(fn: (data: unknown) => void): void;
      };
    };
  }
}

export {};
