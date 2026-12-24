// Runs before the first paint: decides whether the hours sign should move on arrival.
// It does for people coming to the site or reloading it, not when they move between its pages.
(() => {
  const arrival = window.navigation?.activation;
  const inside = arrival?.navigationType !== 'reload' && arrival?.from?.url?.startsWith(location.origin);
  if (!inside && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.dataset.intro = '';
})();
