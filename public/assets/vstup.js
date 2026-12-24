// Staff entrance: checks the password, then the server opens the staff form at the same address.
const form = document.querySelector('[data-entry]');
const input = form.querySelector('input');
const error = form.querySelector('[role=alert]');
const show = form.querySelector('[data-show]');
const submit = form.querySelector('.button');

show.addEventListener('click', () => {
  const visible = input.type === 'password';
  input.type = visible ? 'text' : 'password';
  show.textContent = visible ? 'Skrýt' : 'Ukázat';
  show.setAttribute('aria-pressed', visible);
  input.focus();
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  error.textContent = '';
  submit.disabled = true;
  try {
    const res = await fetch(`/api/${form.dataset.entry}`, { method: 'POST', body: JSON.stringify({ password: input.value }) })
      .catch(() => { throw new Error('Web teď neodpovídá. Zkuste to za chvíli znovu.'); });
    if (!res.ok) throw new Error((await res.json()).error);
    location.reload();
  } catch (err) {
    error.textContent = err.message;
    submit.disabled = false;
    input.select();
  }
});
