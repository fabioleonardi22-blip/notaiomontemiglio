const MAX = 12000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // Diagnostic marker: confirms which handler version is serving production.
  res.setHeader('X-Contact-Handler', 'contact-v2');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }

  // Accept requests only from the public site origins. This is a CSRF
  // safeguard for browsers, not a substitute for rate limiting.
  const allowedOrigins = new Set([
    'https://notaiomontemiglio.it',
    'https://www.notaiomontemiglio.it',
    'https://notaiomontemiglio.vercel.app'
  ]);
  const origin = req.headers.origin;
  if (!origin || !allowedOrigins.has(origin)) {
    return res.status(403).json({ error: 'Origine della richiesta non autorizzata.' });
  }

  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.startsWith('application/json')) {
    return res.status(415).json({ error: 'Formato della richiesta non supportato.' });
  }

  const declaredLength = Number(req.headers['content-length'] || 0);
  if (declaredLength > MAX) {
    return res.status(413).json({ error: 'La richiesta è troppo lunga.' });
  }

  const { RESEND_API_KEY, RESEND_FROM, RESEND_TO, VERCEL_ENV } = process.env;
  const from = String(RESEND_FROM || 'sito@notaiomontemiglio.it').trim();
  // Gmail is permitted only for an explicitly configured Preview test.
  // Production always delivers to the Studio's official Notariato mailbox.
  const to = VERCEL_ENV === 'preview'
    ? String(RESEND_TO || 'daria.montemiglio@gmail.com').trim()
    : 'dmontemiglio@notariato.it';

  if (!RESEND_API_KEY || !from) {
    console.error('Contact mail configuration missing:', !RESEND_API_KEY ? 'RESEND_API_KEY' : 'RESEND_FROM');
    return res.status(503).json({ error: 'Il servizio di invio non è ancora configurato. Riprova più tardi.' });
  }
  // The sender must belong to the domain verified in Resend. Never silently
  // fall back to Resend's restricted onboarding sender in production.
  if (!/^[^\\s@]+@notaiomontemiglio\\.it$/i.test(from)) {
    console.error('Contact mail configuration invalid: RESEND_FROM must use the verified notaiomontemiglio.it domain');
    return res.status(503).json({ error: 'Il servizio di invio non è configurato correttamente. Riprova più tardi.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'Richiesta non valida.' });
    }
    if (JSON.stringify(body).length > MAX) {
      return res.status(413).json({ error: 'La richiesta è troppo lunga.' });
    }
    // Campo-esca antispam: i visitatori reali lo lasciano vuoto.
    if (body.website) return res.status(200).json({ ok: true });

    const clean = (value, limit) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit);
    const nome = clean(body.nome, 160);
    const email = clean(body.email, 254);
    const telefono = clean(body.telefono, 60);
    const sede = clean(body.sede, 80);
    const argomento = clean(body.argomento, 100);
    const messaggio = String(body.messaggio || '').replace(/\\u0000/g, '').trim().slice(0, 5000);
    // HTML checkboxes commonly arrive as the string "on". Normalize
    // accepted affirmative values instead of relying on one exact encoding.
    const privacyValue = String(body.privacy ?? '').trim().toLowerCase();
    const privacy = body.privacy === true || ['on', 'true', '1', 'yes', 'si', 'sì'].includes(privacyValue);

    const missing = [];
    if (!nome) missing.push('nome');
    if (!EMAIL_RE.test(email)) missing.push('email');
    if (!privacy) missing.push('privacy');
    if (missing.length) {
      return res.status(400).json({
        error: 'Controlla i campi obbligatori del modulo.',
        code: 'CONTACT_VALIDATION_FAILED',
        fields: missing
      });
    }
    if ([nome, email, telefono, sede, argomento, messaggio].some(v => v.length > MAX)) {
      return res.status(400).json({ error: 'La richiesta è troppo lunga.' });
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
      'La persona ha confermato di aver letto l’informativa privacy.'
    ].join('\n');

    const emailTemplate = "<!doctype html><html lang=\"it\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"light\"><title>Nuova richiesta</title></head>\n<body style=\"margin:0;padding:0;background:#f7f1e6;color:#171713;font-family:Georgia,'Times New Roman',serif;\">\n<div style=\"display:none;max-height:0;overflow:hidden;opacity:0;\">Nuova richiesta dal sito dello Studio Notarile Daria Montemiglio.</div>\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"background:#f7f1e6;padding:32px 12px;\"><tr><td align=\"center\">\n<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"width:100%;max-width:600px;background:#fffaf1;border:1px solid #d9c49b;\">\n<tr><td style=\"background:#071e17;padding:30px 36px 26px;text-align:center;border-bottom:3px solid #c99a43;\"><div style=\"font-size:12px;letter-spacing:4px;text-transform:uppercase;color:#e6bd68;\">Studio Notarile</div><div style=\"font-size:30px;line-height:1.2;font-weight:normal;letter-spacing:1px;color:#fffaf1;margin-top:8px;\">Daria Montemiglio</div><div style=\"font-family:Arial,sans-serif;font-size:10px;letter-spacing:3px;text-transform:uppercase;color:#e6bd68;margin-top:8px;\">Roma · Albano Laziale</div></td></tr>\n<tr><td style=\"padding:34px 36px 12px;\"><div style=\"font-family:Arial,sans-serif;font-size:10px;letter-spacing:2.5px;text-transform:uppercase;color:#a77a2e;\">Nuovo messaggio dal sito</div><h1 style=\"font-size:28px;line-height:1.2;font-weight:normal;color:#071e17;margin:10px 0 12px;\">Richiesta di appuntamento</h1><p style=\"font-family:Arial,sans-serif;font-size:14px;line-height:1.7;color:#625f56;margin:0;\">È stata ricevuta una nuova richiesta tramite il modulo contatti del sito. Di seguito i dati inviati.</p><div style=\"height:1px;background:#d9c49b;margin:24px 0 20px;\"></div>\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\">\n<tr><td style=\"padding:11px 0;border-bottom:1px solid #eadfc9;width:36%;font-family:Arial,sans-serif;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#98702d;\">Nome e cognome</td><td style=\"padding:11px 0;border-bottom:1px solid #eadfc9;font-family:Arial,sans-serif;font-size:14px;color:#171713;font-weight:bold;\">%%NOME%%</td></tr>\n<tr><td style=\"padding:11px 0;border-bottom:1px solid #eadfc9;font-family:Arial,sans-serif;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#98702d;\">Email</td><td style=\"padding:11px 0;border-bottom:1px solid #eadfc9;font-family:Arial,sans-serif;font-size:14px;color:#171713;\"><a href=\"mailto:%%EMAIL%%\" style=\"color:#071e17;text-decoration:underline;\">%%EMAIL%%</a></td></tr>\n<tr><td style=\"padding:11px 0;border-bottom:1px solid #eadfc9;font-family:Arial,sans-serif;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#98702d;\">Telefono</td><td style=\"padding:11px 0;border-bottom:1px solid #eadfc9;font-family:Arial,sans-serif;font-size:14px;color:#171713;\">%%TELEFONO%%</td></tr>\n<tr><td style=\"padding:11px 0;border-bottom:1px solid #eadfc9;font-family:Arial,sans-serif;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#98702d;\">Sede preferita</td><td style=\"padding:11px 0;border-bottom:1px solid #eadfc9;font-family:Arial,sans-serif;font-size:14px;color:#171713;\">%%SEDE%%</td></tr>\n<tr><td style=\"padding:11px 0;border-bottom:1px solid #eadfc9;font-family:Arial,sans-serif;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#98702d;\">Argomento</td><td style=\"padding:11px 0;border-bottom:1px solid #eadfc9;font-family:Arial,sans-serif;font-size:14px;color:#171713;\">%%ARGOMENTO%%</td></tr></table>\n<div style=\"margin-top:25px;padding:20px 22px;background:#f7f1e6;border-left:3px solid #c99a43;\"><div style=\"font-family:Arial,sans-serif;font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#98702d;margin-bottom:10px;\">Messaggio</div><div style=\"font-size:16px;line-height:1.7;color:#29271f;\">%%MESSAGGIO%%</div></div>\n<p style=\"font-family:Arial,sans-serif;font-size:11px;line-height:1.6;color:#777064;margin:22px 0 8px;\">Il richiedente ha confermato di aver letto l’informativa privacy.</p><p style=\"font-family:Arial,sans-serif;font-size:12px;line-height:1.6;color:#625f56;margin:0 0 24px;\">Per rispondere direttamente al richiedente, utilizza la funzione <strong>Rispondi</strong>: l’indirizzo è già impostato come destinatario della risposta.</p></td></tr>\n<tr><td style=\"background:#071e17;padding:20px 30px;text-align:center;border-top:1px solid #c99a43;\"><div style=\"font-size:15px;color:#fffaf1;\">Studio Notarile Daria Montemiglio</div><div style=\"font-family:Arial,sans-serif;font-size:10px;letter-spacing:1px;color:#e6bd68;margin-top:6px;\">ROMA · ALBANO LAZIALE</div><div style=\"font-family:Arial,sans-serif;font-size:10px;color:#c9c1b2;margin-top:12px;\">Messaggio generato automaticamente dal sito notaiomontemiglio.it</div></td></tr>\n</table></td></tr></table></body></html>";

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + RESEND_API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: 'Studio Notarile Daria Montemiglio <' + from + '>',
        to: [to],
        reply_to: email,
        subject: 'Richiesta appuntamento - ' + nome,
        text,
        html: emailTemplate
          .replace(/%%NOME%%/g, escapeHtml(nome))
          .replace(/%%EMAIL%%/g, escapeHtml(email))
          .replace(/%%TELEFONO%%/g, escapeHtml(telefono || 'Non indicato'))
          .replace(/%%SEDE%%/g, escapeHtml(sede || 'Non indicata'))
          .replace(/%%ARGOMENTO%%/g, escapeHtml(argomento || 'Non indicato'))
          .replace(/%%MESSAGGIO%%/g, escapeHtml(messaggio || 'Nessun messaggio aggiuntivo').replace(/\n/g, '<br>'))
      })
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error('Resend delivery failed:', JSON.stringify({
        httpStatus: response.status,
        name: result && result.name ? result.name : 'RESEND_API_ERROR',
        message: result && result.message ? String(result.message).slice(0, 300) : 'No provider message'
      }));
      return res.status(502).json({ error: 'Invio non riuscito. Riprova tra qualche minuto.' });
    }

    return res.status(200).json({ ok: true, id: result.id || null });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return res.status(400).json({ error: 'Il formato della richiesta non è valido.' });
    }
    // Non registrare dati personali né credenziali nei log.
    console.error('Contact email delivery failed:', error && error.name ? error.name : 'RESEND_ERROR');
    return res.status(502).json({ error: 'Invio non riuscito. Riprova tra qualche minuto oppure contatta lo Studio via email.' });
  }
};
