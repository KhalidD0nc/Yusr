(() => {
  const cards = [...document.querySelectorAll('.plan-card')];
  const search = document.querySelector('#plan-search');
  const count = document.querySelector('#result-count');
  const noResults = document.querySelector('.no-results');
  const grid = document.querySelector('.plan-grid');
  const operators = [...document.querySelectorAll('.operator')];
  const reset = document.querySelector('#reset-filters');
  const filters = document.querySelector('.filters');
  let provider = 'all';

  function filterCards() {
    const term = search.value.trim().toLowerCase();
    let visible = 0;
    cards.forEach(card => {
      const matchesProvider = provider === 'all' || card.dataset.provider === provider;
      const matchesTerm = !term || card.textContent.toLowerCase().includes(term) || card.dataset.name.toLowerCase().includes(term);
      const show = matchesProvider && matchesTerm;
      card.hidden = !show;
      if (show) visible++;
    });
    count.textContent = `Showing ${visible} of 112 plans`;
    grid.style.display = visible ? 'grid' : 'none';
    noResults.style.display = visible ? 'none' : 'block';
  }

  search.addEventListener('input', filterCards);
  operators.forEach(button => button.addEventListener('click', () => {
    operators.forEach(item => item.classList.toggle('active', item === button));
    provider = button.dataset.provider;
    filterCards();
  }));
  document.querySelectorAll('.filter-pills').forEach(group => group.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    group.querySelectorAll('button').forEach(item => item.classList.toggle('active', item === button));
  }));
  reset.addEventListener('click', () => {
    provider = 'all'; search.value = '';
    operators.forEach(button => button.classList.toggle('active', button.dataset.provider === 'all'));
    document.querySelectorAll('.filter-pills').forEach(group => group.querySelectorAll('button').forEach((button, index) => button.classList.toggle('active', index === 0)));
    filterCards();
  });
  document.querySelector('.mobile-filter').addEventListener('click', () => filters.classList.toggle('open'));
  document.querySelectorAll('.compare').forEach(button => button.addEventListener('click', () => {
    button.classList.toggle('selected');
    button.textContent = button.classList.contains('selected') ? '✓ Added' : '+ Compare';
  }));

  const widget = document.querySelector('.yusr-widget');
  const panel = document.querySelector('.yusr-panel');
  const launcher = document.querySelector('.yusr-launcher');
  const close = document.querySelector('.panel-close');
  const nudge = document.querySelector('.yusr-nudge');
  const start = document.querySelector('[data-action="start"]');
  const end = document.querySelector('[data-action="end"]');
  const mute = document.querySelector('[data-action="mute"]');
  const status = document.querySelector('.agent-status');
  const caption = document.querySelector('.agent-caption');
  const timer = document.querySelector('.live-status time');
  const detectedLanguage = document.querySelector('.detected-language');
  const toast = document.querySelector('.toast');
  const events = new EventTarget();
  let startedAt = 0;
  let ticker = null;
  let toastTimer = null;

  function emit(name, detail = {}) {
    events.dispatchEvent(new CustomEvent(name, { detail }));
    window.dispatchEvent(new CustomEvent(`soobyusr:${name}`, { detail }));
  }
  function setOpen(open) {
    widget.dataset.state = open ? 'open' : 'closed';
    launcher.setAttribute('aria-expanded', String(open));
    panel.setAttribute('aria-hidden', String(!open));
    nudge.classList.add('hidden');
    emit(open ? 'open' : 'close');
  }
  function showToast(message) {
    clearTimeout(toastTimer); toast.textContent = message; toast.classList.add('show');
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2000);
  }
  function tick() {
    const seconds = Math.floor((Date.now() - startedAt) / 1000);
    timer.textContent = `${String(Math.floor(seconds / 60)).padStart(2,'0')}:${String(seconds % 60).padStart(2,'0')}`;
  }
  function setCall(active, options = {}) {
    if (active) {
      panel.dataset.call = 'active'; startedAt = Date.now(); tick(); clearInterval(ticker); ticker = setInterval(tick, 1000);
      detectedLanguage.textContent = options.language || 'Detecting language';
      emit('callstart', { language: 'auto', autoDetect: true });
    } else {
      delete panel.dataset.call; clearInterval(ticker); ticker = null; timer.textContent = '00:00';
      mute.setAttribute('aria-pressed','false'); mute.querySelector('small').textContent = 'Mute'; status.textContent = 'I’m listening…'; caption.textContent = 'Speak naturally.';
      emit('callend');
    }
  }
  launcher.addEventListener('click', () => setOpen(widget.dataset.state !== 'open'));
  close.addEventListener('click', () => setOpen(false));
  document.querySelectorAll('[data-open-yusr]').forEach(button => button.addEventListener('click', () => setOpen(true)));
  document.querySelector('.nudge-close').addEventListener('click', event => { event.stopPropagation(); nudge.classList.add('hidden'); });
  nudge.addEventListener('click', event => { if (!event.target.closest('.nudge-close')) setOpen(true); });
  start.addEventListener('click', () => {
    start.disabled = true; start.textContent = 'Connecting…';
    setTimeout(() => { start.disabled = false; start.innerHTML = '<svg viewBox="0 0 32 32"><rect x="11" y="4" width="10" height="16" rx="5"/><path d="M7.5 15.5a8.5 8.5 0 0 0 17 0M16 24v5"/></svg>Start talking'; setCall(true); }, 600);
  });
  end.addEventListener('click', () => { setCall(false); showToast('Voice conversation ended'); });
  mute.addEventListener('click', () => {
    const muted = mute.getAttribute('aria-pressed') !== 'true'; mute.setAttribute('aria-pressed', String(muted));
    mute.querySelector('small').textContent = muted ? 'Unmute' : 'Mute'; status.textContent = muted ? 'Microphone muted' : 'I’m listening…'; caption.textContent = muted ? 'Tap unmute when you’re ready.' : 'Speak naturally.'; emit('mutechange',{ muted });
  });
  document.querySelector('[data-action="keyboard"]').addEventListener('click', () => { showToast('Ready for agent integration'); emit('keypad'); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') setOpen(false); if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); search.focus(); } });

  window.SoobVoiceWidget = {
    open: () => setOpen(true), close: () => setOpen(false), start: options => setCall(true, options), end: () => setCall(false),
    setStatus: (message, subtext = '') => { status.textContent = message; if (subtext) caption.textContent = subtext; },
    setDetectedLanguage: (language, locale = '') => { detectedLanguage.textContent = language; detectedLanguage.lang = locale || 'ar'; emit('languagedetected',{ language, locale }); },
    on: (name, listener) => events.addEventListener(name, listener), off: (name, listener) => events.removeEventListener(name, listener)
  };
})();
