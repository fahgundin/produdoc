/* global window, document, URL, matchMedia */
(() => {
  const dialog = document.querySelector('#interest-dialog');
  const rawUrl = window.PRODUDOC_CONFIG?.googleFormsUrl?.trim();
  let formsUrl = null;
  if (rawUrl) {
    try {
      const url = new URL(rawUrl);
      if (
        url.protocol === 'https:' &&
        (url.hostname === 'forms.gle' ||
          (url.hostname === 'docs.google.com' && url.pathname.startsWith('/forms/')))
      )
        formsUrl = url.href;
    } catch {
      /* Um destino inválido preserva o estado de prévia. */
    }
  }
  document.querySelectorAll('.interest-link').forEach((link) => {
    if (formsUrl) {
      link.href = formsUrl;
    } else {
      link.setAttribute('aria-haspopup', 'dialog');
      link.addEventListener('click', (event) => {
        event.preventDefault();
        dialog.showModal();
      });
    }
  });
  dialog.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (
        event.clientX < r.left ||
        event.clientX > r.right ||
        event.clientY < r.top ||
        event.clientY > r.bottom
      )
        dialog.close();
    }
  });
  document.querySelector('#explore-demo').addEventListener('click', () => {
    dialog.close();
    const target = document.querySelector('#demonstracao');
    target.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
    document.querySelector('.demo-step').focus({ preventScroll: true });
  });
  document.querySelectorAll('.mobile-nav a').forEach((link) =>
    link.addEventListener('click', () => {
      document.querySelector('.mobile-nav').open = false;
    }),
  );
  const stages = [
    `<div class="preview-top"><span class="preview-avatar">PD</span><div><strong>ProduDoc</strong><span>Uma conversa de cada vez</span></div><svg class="icon" aria-hidden="true"><use href="#i-chat"/></svg></div><div class="chat"><p class="chat-day">EXEMPLO DE ATENDIMENTO</p><div class="bubble incoming">Olá! Vamos organizar suas informações para entender o que falta na sua documentação?<small>09:41</small></div><div class="bubble outgoing">Quero entender o que preciso para pedir crédito.<small>09:42</small></div><div class="bubble incoming">Vamos por partes. Para começar, como você gostaria de ser chamado?<small>09:42</small></div><div class="bubble outgoing">Pode me chamar de João.<small>09:43</small></div><div class="chat-bottom"><svg class="icon" aria-hidden="true"><use href="#i-check"/></svg> Uma pergunta por vez. No seu ritmo.</div></div>`,
    `<div class="preview-top"><span class="preview-avatar">PD</span><div><strong>Ficha da família</strong><span>Painel de quem acompanha</span></div><svg class="icon" aria-hidden="true"><use href="#i-file"/></svg></div><div class="family-preview"><p class="small-eyebrow">DADOS FICTÍCIOS</p><h3>Família de João</h3><p class="family-location">Poconé / MT · Atendimento em conferência</p><div class="family-summary"><strong>Documentação em acompanhamento</strong><p>O que já foi conferido e o que ainda precisa de atenção.</p></div><div class="doc-row"><span>Dados pessoais</span><span class="status success">Conferido</span></div><div class="doc-row"><span>CAF</span><span class="status pending">A conferir</span></div><div class="doc-row"><span>Documento da terra</span><span class="status pending">Pendente</span></div><div class="doc-row"><span>CAR</span><span class="status info">Em análise</span></div><p class="preview-footnote">A situação real depende da conferência do responsável.</p></div>`,
    `<div class="preview-top"><span class="preview-avatar">PD</span><div><strong>Próximo passo</strong><span>Da ficha de volta à conversa</span></div><svg class="icon" aria-hidden="true"><use href="#i-people"/></svg></div><div class="chat"><p class="chat-day">CONTINUIDADE DO ATENDIMENTO</p><div class="bubble incoming">João, seu atendimento está com a equipe. Vamos conferir juntos o documento da terra que você tem.<small>10:15</small></div><div class="bubble outgoing">Tenho uma dúvida. Posso falar com alguém?<small>10:16</small></div><div class="bubble incoming">Claro. Vou encaminhar seu pedido para uma pessoa da equipe.<small>10:16</small></div><div class="human-note"><svg class="icon" aria-hidden="true"><use href="#i-people"/></svg><div><strong>O cuidado continua com gente.</strong><p>O contexto acompanha a família.</p></div></div></div>`,
  ];
  const panel = document.querySelector('#demo-panel');
  const buttons = [...document.querySelectorAll('.demo-step')];
  function selectStage(index) {
    panel.innerHTML = stages[index];
    buttons.forEach((button, i) => {
      button.classList.toggle('active', i === index);
      button.setAttribute('aria-pressed', String(i === index));
    });
  }
  buttons.forEach((button, index) => button.addEventListener('click', () => selectStage(index)));
  selectStage(0);
})();
