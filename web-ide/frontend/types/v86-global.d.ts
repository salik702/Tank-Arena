import type { V86 } from "v86";

declare global {
  interface Window {
    /**
     * `libv86.js` is loaded as a classic script (see EmulatorPanel), so the
     * constructor is exposed globally rather than imported as an ES module.
     */
    V86: new (options: import("v86").V86Options) => V86;
  }
}

export {};
