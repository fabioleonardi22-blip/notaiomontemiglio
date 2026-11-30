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
    status.textContent=error.message||'Invio non riuscito. Riprova tra qualche minuto oppure contatta lo Studio via email.';
    status.dataset.state='error';
  }finally{
    button.disabled=false;
    button.textContent='Invia richiesta ⟶';
  }
});
