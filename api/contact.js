const MAX_BODY_BYTES = 12000;
const EMAIL_RE = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;

function clean(value, max = 1000) {
  return String(value ?? '')
    .replace(/[\\u0000-\\u001f\\u007f]/g, ' ')
    .replace(/\\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

module.exports = async function contactHandler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED', message: 'Metodo non consentito.' });
  }

  // Accept only same-origin browser submissions; this works on the custom domain and Vercel previews.
  const origin = req.headers.origin;
  const host = String(req.headers.host || '').toLowerCase();
  try {
    if (!origin || new URL(origin).host.toLowerCase() !== host) {
      return res.status(403).json({ ok: false, code: 'ORIGIN_NOT_ALLOWED', message: 'Ricarica la pagina e riprova.' });
    }
  } catch {
    return res.status(403).json({ ok: false, code: 'INVALID_ORIGIN', message: 'Ricarica la pagina e riprova.' });
  }

  if (!String(req.headers['content-type'] || '').toLowerCase().includes('application/json')) {
    return res.status(415).json({ ok: false, code: 'UNSUPPORTED_CONTENT_TYPE', message: 'Formato della richiesta non valido.' });
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  const to = process.env.RESEND_TO;
  const missing = [
    !apiKey && 'RESEND_API_KEY',
    !from && 'RESEND_FROM',
    !to && 'RESEND_TO'
  ].filter(Boolean);

  if (missing.length) {
    console.error('[contact] Missing environment variables:', missing.join(', '));
    return res.status(503).json({
      ok: false,
      code: 'CONTACT_CONFIGURATION_MISSING',
      message: 'Il servizio di invio non è ancora disponibile. Contatta lo Studio via email o telefono.'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ ok: false, code: 'INVALID_BODY', message: 'Controlla i dati inseriti.' });
    }
    if (JSON.stringify(body).length > MAX_BODY_BYTES) {
      return res.status(413).json({ ok: false, code: 'MESSAGE_TOO_LARGE', message: 'Il messaggio è troppo lungo.' });
    }
    if (clean(body.website, 200)) {
      // Honeypot: silently acknowledge automated submissions without sending email.
      return res.status(200).json({ ok: true });
    }

    const nome = clean(body.nome, 160);
    const email = clean(body.email, 254).toLowerCase();
    const telefono = clean(body.telefono, 60);
    const sede = clean(body.sede, 80);
    const argomento = clean(body.argomento, 100);
    const messaggio = String(body.messaggio || '')
      .replace(/[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f]/g, '')
      .trim()
      .slice(0, 5000);
    const privacy = body.privacy === true || ['on', 'true', '1'].includes(String(body.privacy || '').toLowerCase());

    const fields = [];
    if (!nome) fields.push('nome');
    if (!EMAIL_RE.test(email)) fields.push('email');
    if (!privacy) fields.push('privacy');
    if (fields.length) {
      return res.status(400).json({ ok: false, code: 'VALIDATION_ERROR', fields, message: 'Controlla i campi obbligatori.' });
    }

    const text = [
      'NUOVA RICHIESTA DAL SITO DELLO STUDIO NOTARILE',
      '',
      'Nome e cognome: ' + nome,
      'Email: ' + email,
      'Telefono: ' + (telefono || 'Non indicato'),
      'Sede preferita: ' + (sede || 'Non indicata'),
      'Argomento: ' + (argomento || 'Non indicato'),
      '',
      'Messaggio:',
      messaggio || 'Nessun messaggio aggiuntivo',
      '',
      'L’utente ha confermato di aver letto l’informativa privacy.'
    ].join('\\n');

    const rows = [
      ['Nome e cognome', nome],
      ['Email', email],
      ['Telefono', telefono || 'Non indicato'],
      ['Sede preferita', sede || 'Non indicata'],
      ['Argomento', argomento || 'Non indicato']
    ].map(([label, value]) =>
      '<tr><td style="padding:10px 0;border-bottom:1px solid #eadfc9;color:#98702d">' +
      escapeHtml(label) +
      '</td><td style="padding:10px 0;border-bottom:1px solid #eadfc9">' +
      escapeHtml(value) + '</td></tr>'
    ).join('');

    const html = '<!doctype html><html lang="it"><head><meta charset="utf-8"></head>' +
      '<body style="margin:0;padding:28px 12px;background:#f7f1e6;color:#171713;font-family:Georgia,serif">' +
      '<main style="max-width:600px;margin:auto;background:#fffaf1;border:1px solid #d9c49b">' +
      '<header style="padding:28px;text-align:center;background:#071e17;border-bottom:3px solid #c99a43;color:#fffaf1">' +
      '<div style="font:11px Arial,sans-serif;letter-spacing:3px;color:#e6bd68">STUDIO NOTARILE</div>' +
      '<div style="font-size:28px;margin-top:8px">Daria Montemiglio</div>' +
      '<div style="font:10px Arial,sans-serif;letter-spacing:2px;color:#e6bd68;margin-top:8px">ROMA · ALBANO LAZIALE</div>' +
      '</header><section style="padding:30px"><h1 style="font-size:25px;font-weight:normal;color:#071e17">Richiesta di appuntamento</h1>' +
      '<table role="presentation" style="width:100%;border-collapse:collapse;font:14px Arial,sans-serif">' + rows + '</table>' +
      '<div style="margin-top:24px;padding:18px;background:#f7f1e6;border-left:3px solid #c99a43">' +
      '<div style="font:10px Arial,sans-serif;letter-spacing:2px;color:#98702d;margin-bottom:10px">MESSAGGIO</div>' +
      '<div style="font-size:15px;line-height:1.7;white-space:pre-wrap">' + escapeHtml(messaggio || 'Nessun messaggio aggiuntivo') + '</div>' +
      '</div><p style="font:11px Arial,sans-serif;color:#777064;margin-top:22px">Per rispondere al richiedente, utilizza Rispondi: l’indirizzo è impostato come Reply-To.</p>' +
      '</section><footer style="padding:18px;text-align:center;background:#071e17;color:#e6bd68;font:11px Arial,sans-serif">notaiomontemiglio.it</footer>' +
      '</main></body></html>';

    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from,
        to: [to],
        cc: ['daria.montemiglio@gmail.com'],
        reply_to: email,
        subject: 'Richiesta appuntamento - ' + nome,
        text,
        html
      })
    });

    const resendData = await resendResponse.json().catch(() => ({}));
    if (!resendResponse.ok) {
      console.error('[contact] Resend rejected email:', {
        status: resendResponse.status,
        name: clean(resendData.name || 'RESEND_ERROR', 100),
        message: clean(resendData.message || 'No provider detail', 300)
      });
      return res.status(502).json({
        ok: false,
        code: 'EMAIL_PROVIDER_ERROR',
        message: 'Non è stato possibile inviare la richiesta. Puoi contattare lo Studio via email o telefono.'
      });
    }

    return res.status(200).json({ ok: true, message: 'Richiesta inviata.', id: resendData.id || null });
  } catch (error) {
    console.error('[contact] Handler error:', error && error.name ? error.name : 'UNKNOWN_ERROR');
    return res.status(500).json({
      ok: false,
      code: 'CONTACT_INTERNAL_ERROR',
      message: 'Si è verificato un problema durante l’invio. Riprova oppure contatta lo Studio.'
    });
  }
};
