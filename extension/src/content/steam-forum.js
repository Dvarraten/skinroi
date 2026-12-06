// Runs on the CS2 trading forum. Adds a small "Fill SkinROI post" button that
// opens the new-discussion form and fills in the title and body saved from
// the SkinROI Forum post page. Opened from the reminder notification (URL
// ends in #skinroi-fill) it fills in by itself. It never presses Post: the
// user reads it and posts it, so the account isn't running a bot.
(() => {
  const FILL_HASH = '#skinroi-fill';

  const visible = (el) => !!el && el.offsetParent !== null;
  const setValue = (el, value) => {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };

  // Steam's forum markup isn't documented, so look for the form loosely: the
  // "Start a New Discussion" button, then a visible title input + textarea.
  function openNewTopicForm() {
    const candidates = [...document.querySelectorAll('a, button, div.btn_darkblue_white_innerfade, span')];
    const btn = candidates.find((el) => /start a new discussion|new discussion/i.test(el.textContent || '') && visible(el));
    if (btn) btn.click();
  }
  function findFields() {
    const textareas = [...document.querySelectorAll('textarea')].filter(visible);
    const body = textareas.find((t) => /topic|text|body/i.test(`${t.name} ${t.className} ${t.id}`)) || textareas[0];
    if (!body) return null;
    const form = body.closest('form') || document;
    const inputs = [...form.querySelectorAll('input[type="text"], input:not([type])')].filter(visible);
    const title = inputs.find((i) => /title|topic|subject/i.test(`${i.name} ${i.className} ${i.id} ${i.placeholder}`)) || inputs[0];
    return title ? { title, body } : null;
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function fill(button) {
    const { forumPost } = await chrome.storage.local.get('forumPost');
    if (!forumPost?.body) {
      button.textContent = 'Open the Forum post page on SkinROI first';
      return;
    }
    let fields = findFields();
    if (!fields) {
      openNewTopicForm();
      for (let i = 0; i < 20 && !fields; i += 1) { await wait(250); fields = findFields(); }
    }
    if (!fields) {
      try { await navigator.clipboard.writeText(forumPost.body); } catch { /* ignore */ }
      button.textContent = 'Form not found: post copied, paste it';
      return;
    }
    setValue(fields.title, forumPost.title || '');
    setValue(fields.body, forumPost.body);
    fields.title.scrollIntoView({ block: 'center' });
    button.textContent = 'Filled in. Check it and press Post';
  }

  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Fill SkinROI post';
  Object.assign(button.style, {
    position: 'fixed', right: '20px', bottom: '20px', zIndex: 99999,
    padding: '10px 14px', borderRadius: '8px', border: '1px solid #3f3f46',
    background: '#fafafa', color: '#09090b', font: '600 13px system-ui, sans-serif',
    cursor: 'pointer', boxShadow: '0 8px 24px -8px rgba(0,0,0,.5)',
  });
  button.addEventListener('click', () => fill(button));
  document.body.appendChild(button);

  if (location.hash === FILL_HASH) {
    history.replaceState(null, '', location.pathname + location.search);
    setTimeout(() => fill(button), 800);
  }
})();
