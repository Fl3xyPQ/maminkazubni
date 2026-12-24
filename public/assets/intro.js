// Runs before the first paint: decides whether the hours sign should move on arrival.
// It does for people coming to the site or reloading it, not when they move between its pages.
(() => {
  const how = performance.getEntriesByType('navigation')[0]?.type;
  const from = window.navigation?.activation?.from?.url || document.referrer; // older Safari knows only the second one
  const inside = how === 'back_forward' || (how !== 'reload' && from.startsWith(new URL('.', location.href).href));
  if (!inside && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.dataset.intro = '';
})();
