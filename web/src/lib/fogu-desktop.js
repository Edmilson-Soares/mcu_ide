// @ts-nocheck — the types are in fogu-desktop.d.ts
// fogu-desktop.js — an ES module over `window.fogu` for bundled UIs (Vite,
// React, Vue, Svelte…). The host injects window.fogu (client/fogu.js) into
// every page before its scripts, so this module only forwards to it; outside
// the app (a plain browser tab) calls reject with a clear error and listeners
// are no-ops. Types: fogu-desktop.d.ts next to this file.
//
//   import { call, on } from "./fogu-desktop.js"
//   const n = await call("increment", 1)
//   const off = on("count", (n) => render(n))

const NOT_IN_APP = "fogu: not running inside a fogu-desktop window (open the app, not the browser tab)";

function host() {
  return typeof window !== "undefined" && window.fogu && window.fogu.__host ? window.fogu : null;
}

/** Whether the page runs inside a fogu-desktop window. */
export function isDesktop() {
  return host() !== null;
}

/** Runs the Fogu command registered with desktop.command(name, fn). */
export function call(name, payload) {
  const f = host();
  return f ? f.call(name, payload) : Promise.reject(new Error(NOT_IN_APP));
}

/** Fires desktop.on(name, fn) in the Fogu program. */
export function emit(name, data) {
  const f = host();
  return f ? f.emit(name, data) : Promise.reject(new Error(NOT_IN_APP));
}

/** Listens to desktop.emit(name, data) ("*" receives (name, data)); returns an unsubscribe function. */
export function on(name, fn) {
  const f = host();
  return f ? f.on(name, fn) : function () {};
}

/** Removes a listener, or all the listeners of `name`. */
export function off(name, fn) {
  const f = host();
  if (f) {
    f.off(name, fn);
  }
}

/** The next desktop.emit(name, data). */
export function once(name) {
  const f = host();
  return f ? f.once(name) : new Promise(function () {});
}

/** Resolves when the host delivered the queued events (immediately outside the app). */
export function ready() {
  return new Promise(function (resolve) {
    if (!host() || host().__ready) {
      resolve();
      return;
    }
    window.addEventListener("fogu:ready", function () { resolve(); }, { once: true });
  });
}

export const fogu = { call, emit, on, off, once, ready, isDesktop };
export default fogu;
