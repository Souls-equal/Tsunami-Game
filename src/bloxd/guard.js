/* Une déconnexion, un quota de mobs ou une API d'interface indisponible ne
 * doivent pas interrompre le tick des autres joueurs. Les clés sont fixes. */
export function makeGuard(api) {
  const reported = new Set();
  function report(label, error) {
    if (reported.has(label)) return;
    reported.add(label);
    try {
      api.log("[Tsunami] " + label + " : " + (error?.message || error));
    } catch {
      /* lobby fermé */
    }
  }
  function safe(label, fn, fallback) {
    try {
      return fn();
    } catch (error) {
      report(label, error);
      return fallback;
    }
  }
  return { safe, report };
}
