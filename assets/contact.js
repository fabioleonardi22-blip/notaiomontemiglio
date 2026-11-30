document.getElementById('request').addEventListener('submit',async function(e){
  e.preventDefault();
  const form=e.currentTarget;
  if(!form.reportValidity()) return;
  const button=form.querySelector('button[type="submit"]');
  const status=document.getElementById('form-status');
  button.disabled=true;
  button.textContent='Invio in corso…';
  status.textContent='Stiamo inviando la tua richiesta allo Studio.';
  status.dataset.state='pending';
  try{
    const response=await fetch('/api/contact',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(Object.fromEntries(new FormData(form).entries()))
    });
    const result=await response.json().catch(()=>({}));
    if(!response.ok) throw new Error(result.error||'Non è stato possibile inviare la richiesta.');
    status.textContent='Richiesta inviata correttamente. Lo Studio ha ricevuto il tuo messaggio.';
    status.dataset.state='success';
    const toast=document.getElementById('success-toast');
    if(toast){
      toast.classList.add('is-visible');
      toast.setAttribute('aria-hidden','false');
      window.setTimeout(()=>{
        toast.classList.remove('is-visible');
        toast.setAttribute('aria-hidden','true');
      },5000);
    }
    form.reset();
  }catch(error){
    status.textContent=(error.message||'Invio automatico non riuscito.')+' Puoi comunque inviare la richiesta usando una delle alternative qui sotto.';
    status.dataset.state='error';
    let fallback=form.querySelector('.mail-fallback');
    if(fallback) fallback.remove();
    fallback=document.createElement('div');
    fallback.className='mail-fallback';
    fallback.setAttribute('role','status');
    const subject='Richiesta appuntamento';
    const values=Object.fromEntries(new FormData(form).entries());
    const body=[
      ['Nome e cognome','nome'],['Telefono','telefono'],['Email','email'],
      ['Sede preferita','sede'],['Argomento','argomento'],['Messaggio','messaggio']
    ].filter(([,key])=>String(values[key]||'').trim())
     .map(([label,key])=>label+': '+String(values[key]).trim()).join('\\n')
      +'\\n\\nHo letto l’informativa privacy: sì';
    const enc=encodeURIComponent;
    const mailto='mailto:dmontemiglio@notariato.it?subject='+enc(subject)+'&body='+enc(body);
    const intro=document.createElement('p');
    const strong=document.createElement('strong');
    strong.textContent='Richiesta pronta.';
    intro.append(strong,document.createTextNode(' Se il servizio automatico non è disponibile, scegli come inviarla:'));
    const actions=document.createElement('div'); actions.className='mail-actions';
    const mail=document.createElement('a'); mail.href=mailto; mail.textContent='Apri il programma di posta';
    const gmail=document.createElement('a'); gmail.href='https://mail.google.com/mail/?view=cm&fs=1&to='+enc('dmontemiglio@notariato.it')+'&su='+enc(subject)+'&body='+enc(body); gmail.target='_blank'; gmail.rel='noopener noreferrer'; gmail.textContent='Apri in Gmail';
    const outlook=document.createElement('a'); outlook.href='https://outlook.live.com/mail/0/deeplink/compose?to='+enc('dmontemiglio@notariato.it')+'&subject='+enc(subject)+'&body='+enc(body); outlook.target='_blank'; outlook.rel='noopener noreferrer'; outlook.textContent='Apri in Outlook';
    const copyButton=document.createElement('button'); copyButton.type='button'; copyButton.textContent='Copia il testo';
    copyButton.addEventListener('click',async()=>{
      const text='A: dmontemiglio@notariato.it\\nOggetto: '+subject+'\\n\\n'+body;
      try{await navigator.clipboard.writeText(text);copyButton.textContent='Testo copiato ✓';}
      catch(_){copyButton.textContent='Copia non riuscita: seleziona e copia il testo dai campi';}
    });
    actions.append(mail,gmail,outlook,copyButton);
    const note=document.createElement('p'); note.className='mail-note small';
    note.append(document.createTextNode('In alternativa scrivi direttamente a '));
    const address=document.createElement('a'); address.href='mailto:dmontemiglio@notariato.it'; address.textContent='dmontemiglio@notariato.it';
    note.append(address,'.');
    fallback.append(intro,actions,note); form.appendChild(fallback);
  }finally{
    button.disabled=false;
    button.textContent='Invia richiesta ⟶';
  }
});
