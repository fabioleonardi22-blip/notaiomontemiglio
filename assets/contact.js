(() => {
  const form = document.getElementById('contact-form');
  if (!form) return;

  const button = form.querySelector('[type="submit"]');
  const status = document.getElementById('contact-status');
  const originalButtonText = button ? button.textContent : 'Invia richiesta';

  function showStatus(message, state) {
    status.textContent = message;
    status.dataset.state = state;
    status.setAttribute('role', state === 'error' ? 'alert' : 'status');
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity() || !button || button.disabled) return;

    button.disabled = true;
    button.textContent = 'Invio in corso…';
    showStatus('Stiamo inviando la richiesta allo Studio.', 'pending');

    try {
      const data = Object.fromEntries(new FormData(form).entries());
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(data)
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok || result.ok !== true) {
        throw new Error(result.message || 'Invio non riuscito. Riprova più tardi.');
      }

      form.reset();
      showStatus('Grazie. La richiesta è stata inviata correttamente allo Studio.', 'success');
    } catch (error) {
      showStatus(error.message || 'Non è stato possibile inviare la richiesta. Puoi contattare lo Studio via email o telefono.', 'error');
    } finally {
      button.disabled = false;
      button.textContent = originalButtonText;
    }
  });
})();
