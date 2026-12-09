// plugins/remove-age-gate/js/index.ts
// Valenced JS-only plugin. APIs verified against valenced.app llms-full.txt:
//   lifecycles (preInit/init/start/stop), cleanup(), @valenced/modules/finders,
//   @valenced/patcher (instead), @valenced/discord/flux (Stores, getStore).
// Discord-side identifiers are // FILL: — confirm against your Discord build.

import { plugin } from "@valenced/plugins";
import { lookupModule, waitForModules } from "@valenced/modules/finders";
import { withProps } from "@valenced/modules/finders/filters";
import { instead } from "@valenced/patcher";
import { Stores, getStore } from "@valenced/discord/flux";

export default plugin({
  // preInit: finders + patcher are available here (availability table).
  // The age-gate store is usually Flux, so from init on we neutralize the flag.
  init({ cleanup, logger }) {
    logger?.log("remove-age-gate init");

    // 1) Flux store: force the "visible" getter to false.
    //    // FILL: confirm the store name + getter on your Discord build
    //    // (search the Metro bundle / use DevTools modules lookup for "ageGate").
    const unsub = getStore<{ getAgeGateVisible?: () => boolean }>(
      "AgeGateStore", // // FILL: exact Flux store name
      (store) => {
        if (typeof store.getAgeGateVisible === "function") {
          cleanup(instead(store, "getAgeGateVisible", () => false));
        }
      },
    );
    cleanup(unsub);

    // 2) Modal component: if the gate renders from a component gated by a prop,
    //    patch its visibility predicate. // FILL: prop/component names.
    //    const [Gate] = lookupModule(withProps("AgeGateModal"));
    //    if (Gate) cleanup(instead(Gate, "shouldRender", () => false));

    // 3) Route guard: neutralize an AGE_GATE redirect if the shell routes on it.
    //    // FILL: constant/module name.
    //    const [Routes] = lookupModule(withProps("AGE_GATE_REQUIRED"));
    //    if (Routes) cleanup(instead(Routes, "isBlocked", () => false));
  },

  // start: belt-and-suspenders — clear any store flag each tick, re-registered on cleanup.
  start({ cleanup, logger }) {
    logger?.log("remove-age-gate started");
    const id = setInterval(() => {
      try {
        const s = Stores.AgeGateStore as any; // // FILL: store name
        if (s?.getAgeGateVisible?.()) s?.dismiss?.();
      } catch { /* store not ready */ }
    }, 1000);
    cleanup(() => clearInterval(id));
  },
});
