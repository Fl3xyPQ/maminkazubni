// Door notice: the print button, and smaller lettering when a long text would not fit the sheet.
document.querySelector('[data-print]')?.addEventListener('click', () => print());
const sheet = document.querySelector('.sheet');
const face = document.querySelector('.face');
if (sheet) document.fonts.ready.then(() => {
  const tooBig = () => face.scrollHeight > face.clientHeight + 1 || [...face.querySelectorAll('h1,.number')].some((x) => x.scrollWidth > x.parentElement.clientWidth + 1);
  for (let s = 0.97; tooBig() && s > 0.5; s -= 0.03) sheet.style.setProperty('--s', s);
});
