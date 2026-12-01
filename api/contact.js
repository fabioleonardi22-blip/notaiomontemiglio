const MAX = 12000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }

  const { RESEND_API_KEY } = process.env;
  const from = process.env.RESEND_FROM || 'sito@notaiomontemiglio.it';
  const to = process.env.RESEND_TO || 'daria.montemiglio@gmail.com';

  if (!RESEND_API_KEY) {
    return res.status(503).json({ error: 'Il servizio di invio non è ancora configurato. Contatta direttamente lo Studio.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    // Campo-esca antispam: i visitatori reali lo lasciano vuoto.
    if (body.website) return res.status(200).json({ ok: true });

    const nome = String(body.nome || '').trim().slice(0, 160);
    const email = String(body.email || '').trim().slice(0, 254);
    const telefono = String(body.telefono || '').trim().slice(0, 60);
    const sede = String(body.sede || '').trim().slice(0, 80);
    const argomento = String(body.argomento || '').trim().slice(0, 100);
    const messaggio = String(body.messaggio || '').trim().slice(0, 5000);
    const privacy = body.privacy === true || body.privacy === 'on' || body.privacy === 'true';

    if (!nome || !EMAIL_RE.test(email) || !privacy) {
      return res.status(400).json({ error: 'Controlla nome, indirizzo email e conferma privacy.' });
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
      const providerCode = String(result && result.name ? result.name : 'RESEND_API_ERROR').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
      console.error('Resend delivery failed:', JSON.stringify({ status: response.status, code: providerCode || 'RESEND_API_ERROR' }));
      return res.status(502).json({ error: 'Invio non riuscito. Codice tecnico: RESEND_' + response.status + '_' + (providerCode || 'API_ERROR') + '. Contatta lo Studio via email.' });
    }

    // Conferma automatica al visitatore: viene inviata all'indirizzo inserito nel modulo.
    // La richiesta allo Studio è già stata accettata: un eventuale problema della conferma
    // non deve far perdere la richiesta principale.
    const confirmationText = [
      'Gentile ' + nome + ',',
      '',
      'abbiamo ricevuto correttamente la tua richiesta tramite il sito dello Studio Notarile Daria Montemiglio.',
      'Lo Studio prenderà in carico il messaggio e ti ricontatterà appena possibile.',
      '',
      'Questa è una conferma automatica di ricezione, non una conferma di appuntamento.',
      '',
      'Studio Notarile Daria Montemiglio',
      'Roma · Albano Laziale',
      'https://notaiomontemiglio.it'
    ].join('\\n');

    const confirmationHtml = '<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:32px 12px;background:#f7f1e6;color:#171713;font-family:Georgia,serif;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fffaf1;border:1px solid #d9c49b;"><tr><td style="background:#071e17;padding:28px;text-align:center;border-bottom:3px solid #c99a43;"><div style="font-size:12px;letter-spacing:3px;text-transform:uppercase;color:#e6bd68;">Studio Notarile</div><div style="font-size:28px;color:#fffaf1;margin-top:8px;">Daria Montemiglio</div><div style="font:10px Arial,sans-serif;letter-spacing:2px;color:#e6bd68;margin-top:8px;">ROMA · ALBANO LAZIALE</div></td></tr><tr><td style="padding:34px 36px;"><h1 style="font-size:26px;font-weight:normal;color:#071e17;">Abbiamo ricevuto la tua richiesta</h1><p style="font:15px/1.8 Arial,sans-serif;color:#49463e;">Gentile ' + escapeHtml(nome) + ',</p><p style="font:15px/1.8 Arial,sans-serif;color:#49463e;">ti confermiamo che il tuo messaggio è stato ricevuto correttamente dallo Studio Notarile Daria Montemiglio. Lo Studio prenderà in carico la richiesta e ti ricontatterà appena possibile.</p><div style="margin-top:24px;padding:16px 18px;background:#f7f1e6;border-left:3px solid #c99a43;font:13px/1.7 Arial,sans-serif;color:#625f56;">Questa email conferma esclusivamente la ricezione della richiesta e non costituisce conferma di un appuntamento.</div></td></tr><tr><td style="background:#071e17;padding:20px;text-align:center;color:#fffaf1;font:13px Arial,sans-serif;">Studio Notarile Daria Montemiglio<br><span style="font-size:11px;color:#e6bd68;">Roma · Albano Laziale</span></td></tr></table></td></tr></table></body></html>';

    const confirmationResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + RESEND_API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: 'Studio Notarile Daria Montemiglio <' + from + '>',
        to: [email],
        reply_to: to,
        subject: 'Conferma ricezione richiesta - Studio Notarile Daria Montemiglio',
        text: confirmationText,
        html: confirmationHtml
      })
    });

    if (!confirmationResponse.ok) {
      const confirmationError = await confirmationResponse.json().catch(() => ({}));
      const confirmationCode = String(confirmationError && confirmationError.name ? confirmationError.name : 'CONFIRMATION_ERROR').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
      console.error('Visitor confirmation email failed:', JSON.stringify({ status: confirmationResponse.status, code: confirmationCode || 'CONFIRMATION_ERROR' }));
    }

    return res.status(200).json({ ok: true, confirmationSent: confirmationResponse.ok });
  } catch (error) {
    // Non registrare dati personali né credenziali nei log.
    const errorCode = String(error && error.name ? error.name : 'RESEND_ERROR').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
    console.error('Contact email delivery failed:', errorCode || 'RESEND_ERROR');
    return res.status(502).json({ error: 'Invio non riuscito. Codice tecnico: ' + (errorCode || 'RESEND_ERROR') + '. Contatta lo Studio via email.' });
  }
};
