document.getElementById('request')?.addEventListener('submit', async function (event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const button = form.querySelector('button[type="submit"]');
  const status = document.getElementById('form-status');
  if (!button || !status || button.disabled) return;

  button.disabled = true;
  button.textContent = 'Invio in corso…';
  status.textContent = 'Stiamo inviando la tua richiesta allo Studio.';
  status.dataset.state = 'pending';

  try {
    const response = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form).entries()))
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok !== true) {
      throw new Error(result.error || 'Non è stato possibile inoltrare la richiesta.');
    }

    status.textContent = 'Richiesta inviata correttamente. Il messaggio è stato inoltrato allo Studio.';
    status.dataset.state = 'success';
    const toast = document.getElementById('success-toast');
    if (toast) {
      toast.classList.add('is-visible');
      toast.setAttribute('aria-hidden', 'false');
      window.setTimeout(() => {
        toast.classList.remove('is-visible');
        toast.setAttribute('aria-hidden', 'true');
      }, 5000);
    }
    form.reset();
  } catch (error) {
    status.textContent = error.message || 'Invio non riuscito. La richiesta non è stata inoltrata.';
    status.dataset.state = 'error';
  } finally {
    button.disabled = false;
    button.textContent = 'Invia richiesta ⟶';
  }
});
