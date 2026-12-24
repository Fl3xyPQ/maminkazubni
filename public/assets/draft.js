// Draft only: previews the open/closed state, the arrival and the sample photos. Not used on the finished site.
// Runs before the page is drawn, so nothing flashes while moving between pages.
(() => {
  const root = document.documentElement;
  const store = sessionStorage;
  window.previewShift = Number(store.getItem('previewShift')) || 0;
  if (store.getItem('photos') === 'off') root.dataset.photos = 'off';
  if (store.getItem('playIntro')) { root.dataset.intro = ''; store.removeItem('playIntro'); }

  document.addEventListener('DOMContentLoaded', () => {
    const panel = document.getElementById('try-out');
    const photos = panel.querySelector('[data-toggle-photos]');
    const label = () => { photos.textContent = root.dataset.photos === 'off' ? 'Ukázat zkušební fotky' : 'Skrýt zkušební fotky'; };
    label();
    photos.addEventListener('click', () => {
      if (root.dataset.photos === 'off') delete root.dataset.photos; else root.dataset.photos = 'off';
      store.setItem('photos', root.dataset.photos || 'on');
      label();
    });
  });
})();
