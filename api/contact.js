const MAX_BODY_LENGTH = 12000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_ORIGINS = new Set([
  'https://notaiomontemiglio.it',
  'https://www.notaiomontemiglio.it',
  'https://notaiomontemiglio.vercel.app',
  // Vercel supplies this exact deployment hostname for Preview and Production.
  ...(process.env.VERCEL_URL && /^[a-z0-9.-]+\.vercel\.app$/i.test(process.env.VERCEL_URL)
    ? ['https://' + process.env.VERCEL_URL]
    : [])
]);
const clean = (value, limit = 1000) => String(value ?? '')
  .replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit);
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, c => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Contact-Handler', 'resend-v1');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }
  if (!req.headers.origin || !ALLOWED_ORIGINS.has(req.headers.origin)) {
    return res.status(403).json({ error: 'Origine della richiesta non autorizzata.' });
  }
  if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
    return res.status(415).json({ error: 'Formato della richiesta non supportato.' });
  }
  if (Number(req.headers['content-length'] || 0) > MAX_BODY_LENGTH) {
    return res.status(413).json({ error: 'La richiesta è troppo lunga.' });
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  const to = process.env.RESEND_TO;
  const cc = 'daria.montemiglio@gmail.com';
  if (!apiKey || !from || !to) {
    console.error('Contact configuration missing:', !apiKey ? 'RESEND_API_KEY' : (!from ? 'RESEND_FROM' : 'RESEND_TO'));
    return res.status(503).json({ error: 'Il servizio di invio è momentaneamente in configurazione. Riprova più tardi.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'Richiesta non valida.' });
    }
    if (JSON.stringify(body).length > MAX_BODY_LENGTH) {
      return res.status(413).json({ error: 'La richiesta è troppo lunga.' });
    }
    if (typeof body.website === 'string' && body.website.trim()) {
      return res.status(400).json({ error: 'La richiesta non è stata accettata. Ricarica la pagina e riprova.' });
    }

    const nome = clean(body.nome, 160);
    const email = clean(body.email, 254);
    const telefono = clean(body.telefono, 60);
    const sede = clean(body.sede, 80);
    const argomento = clean(body.argomento, 100);
    const messaggio = String(body.messaggio || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, 5000);
    const privacyValue = String(body.privacy ?? '').trim().toLowerCase();
    const privacy = body.privacy === true || ['on','true','1','yes','si','sì'].includes(privacyValue);
    const missing = [];
    if (!nome) missing.push('nome');
    if (!EMAIL_RE.test(email)) missing.push('email');
    if (!privacy) missing.push('privacy');
    if (missing.length) {
      return res.status(400).json({ error: 'Controlla i campi obbligatori del modulo.', code: 'CONTACT_VALIDATION_FAILED', fields: missing });
    }

    const text = [
      'NUOVA RICHIESTA DAL SITO DELLO STUDIO NOTARILE', '',
      'Nome e cognome: ' + nome,
      'Email: ' + email,
      'Telefono: ' + (telefono || 'Non indicato'),
      'Sede preferita: ' + (sede || 'Non indicata'),
      'Argomento: ' + (argomento || 'Non indicato'), '',
      'Messaggio:', messaggio || 'Nessun messaggio aggiuntivo', '',
      'Il richiedente ha confermato di aver letto l’informativa privacy.'
    ].join('\n');

    const html = '<!doctype html><html lang="it"><head><meta charset="utf-8"></head>' +
      '<body style="margin:0;padding:28px 12px;background:#f7f1e6;color:#171713;font-family:Georgia,serif">' +
      '<main style="max-width:600px;margin:auto;background:#fffaf1;border:1px solid #d9c49b">' +
      '<header style="padding:28px;text-align:center;background:#071e17;border-bottom:3px solid #c99a43;color:#fffaf1">' +
      '<div style="font:11px Arial,sans-serif;letter-spacing:3px;color:#e6bd68">STUDIO NOTARILE</div>' +
      '<div style="font-size:28px;margin-top:8px">Daria Montemiglio</div>' +
      '<div style="font:10px Arial,sans-serif;letter-spacing:2px;color:#e6bd68;margin-top:8px">ROMA · ALBANO LAZIALE</div></header>' +
      '<section style="padding:30px"><h1 style="font-size:25px;font-weight:normal;color:#071e17">Richiesta di appuntamento</h1>' +
      '<table role="presentation" style="width:100%;border-collapse:collapse;font:14px Arial,sans-serif">' +
      [['Nome e cognome',nome],['Email',email],['Telefono',telefono || 'Non indicato'],['Sede preferita',sede || 'Non indicata'],['Argomento',argomento || 'Non indicato']].map(([k,v]) =>
        '<tr><td style="padding:10px 0;border-bottom:1px solid #eadfc9;color:#98702d">' + escapeHtml(k) + '</td><td style="padding:10px 0;border-bottom:1px solid #eadfc9">' + escapeHtml(v) + '</td></tr>'
      ).join('') + '</table>' +
      '<div style="margin-top:24px;padding:18px;background:#f7f1e6;border-left:3px solid #c99a43">' +
      '<div style="font:10px Arial,sans-serif;letter-spacing:2px;color:#98702d;margin-bottom:10px">MESSAGGIO</div>' +
      '<div style="font-size:15px;line-height:1.7;white-space:pre-wrap">' + escapeHtml(messaggio || 'Nessun messaggio aggiuntivo') + '</div></div>' +
      '<p style="font:11px Arial,sans-serif;color:#777064;margin-top:22px">Privacy confermata. Per rispondere, utilizza Rispondi: l’indirizzo del richiedente è impostato come Reply-To.</p>' +
      '</section><footer style="padding:18px;text-align:center;background:#071e17;color:#e6bd68;font:11px Arial,sans-serif">notaiomontemiglio.it</footer></main></body></html>';

    const providerResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], cc: [cc], reply_to: email, subject: 'Richiesta appuntamento - ' + nome, text, html })
    });
    const providerResult = await providerResponse.json().catch(() => ({}));
    if (!providerResponse.ok) {
      console.error('Resend API rejected contact email:', {
        status: providerResponse.status,
        name: providerResult && providerResult.name ? String(providerResult.name).slice(0, 80) : 'RESEND_API_ERROR'
      });
      return res.status(502).json({ error: 'Il servizio email non ha accettato la richiesta. Riprova più tardi.', code: 'CONTACT_PROVIDER_REJECTED' });
    }
    return res.status(200).json({ ok: true, id: providerResult.id || null });
  } catch (error) {
    if (error instanceof SyntaxError) return res.status(400).json({ error: 'Il formato della richiesta non è valido.' });
    console.error('Contact email request failed:', error && error.name ? error.name : 'CONTACT_SEND_ERROR');
    return res.status(502).json({ error: 'Invio non riuscito. La richiesta non è stata inoltrata. Riprova tra qualche minuto.' });
  }
};
