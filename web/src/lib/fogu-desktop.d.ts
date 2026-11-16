// Types of the fogu-desktop page API: `window.fogu` (injected by the host,
// client/fogu.js) and the ES module fogu-desktop.js. Copy both files next to
// your sources (create.fg does it) and import from "./fogu-desktop.js", or
// reference this file for the global (`/// <reference path="./fogu-desktop.d.ts" />`).

/** An event listener; `"*"` listeners receive (name, data). */
export type FoguListener<T = unknown> = (data: T) => void;

export interface FoguDesktop {
  /** Runs desktop.command(name, fn) in Fogu; resolves to its return value (JSON), rejects with its error message. */
  call<T = unknown>(name: string, payload?: unknown): Promise<T>;
  /** Fires desktop.on(name, fn) in Fogu. */
  emit(name: string, data?: unknown): Promise<void>;
  /** Every event: (name, data). Returns an unsubscribe function. */
  on(name: "*", fn: (name: string, data: unknown) => void): () => void;
  /** desktop.emit(name, data) from Fogu. Returns an unsubscribe function. */
  on<T = unknown>(name: string, fn: FoguListener<T>): () => void;
  /** Removes a listener, or all the listeners of `name`. */
  off(name: string, fn?: (...args: any[]) => void): void;
  /** The next desktop.emit(name, data). */
  once<T = unknown>(name: string): Promise<T>;
}

/** The module's object: window.fogu plus `ready` and `isDesktop`. */
export interface FoguModule extends FoguDesktop {
  /** Resolves when the host delivered the events queued before the page loaded. */
  ready(): Promise<void>;
  /** Whether the page runs inside a fogu-desktop window. */
  isDesktop(): boolean;
}

export declare function isDesktop(): boolean;
export declare function call<T = unknown>(name: string, payload?: unknown): Promise<T>;
export declare function emit(name: string, data?: unknown): Promise<void>;
export declare function on(name: "*", fn: (name: string, data: unknown) => void): () => void;
export declare function on<T = unknown>(name: string, fn: FoguListener<T>): () => void;
export declare function off(name: string, fn?: (...args: any[]) => void): void;
export declare function once<T = unknown>(name: string): Promise<T>;
export declare function ready(): Promise<void>;
export declare const fogu: FoguModule;
export default fogu;

declare global {
  interface Window {
    /** The fogu-desktop page API (injected by the host; missing in a plain browser). */
    readonly fogu: FoguDesktop;
  }
  interface WindowEventMap {
    "fogu:ready": CustomEvent;
  }
}
