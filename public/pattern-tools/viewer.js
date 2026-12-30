// The 3D view of one exact item (pattern, float, stickers, charm), in a frame
// run by someone else. ChainSkins' viewer speaks the same messages: to switch,
// change the three values here (their embed path is /embed and needs a key),
// frame-src in vercel.json, the caption below and the privacy policy.
const ORIGIN = 'https://skins.cstema.lt';
const EMBED = `${ORIGIN}/embed/`;
const KEY = '';
// For the viewer to answer, then for it to fetch the item's model and textures.
const ANSWER_MS = 20000;
const LOAD_MS = 60000;

// target: { inspect: link } or { def, paint }. `fallback` makes what to show
// instead when the viewer doesn't answer or can't show the item. The figure's
// change({ float }) changes the item shown, without loading it again; show(target, options)
// shows another one. `settings` go in the frame's address. A 'loaded' event says it is there.
export function viewer(target, options, fallback, settings = '') {
  const figure = document.createElement('figure');
  const frame = document.createElement('iframe');
  frame.title = '3D view of the item';
  frame.allow = 'fullscreen';
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
  const query = [KEY && `key=${KEY}`, settings].filter(Boolean).join('&');
  frame.src = query ? `${EMBED}?${query}` : EMBED;
  const caption = document.createElement('figcaption');
  caption.textContent = `3D view by cstema.lt${target.inspect ? ', which gets the item\'s details' : ''}. Close to the game, not exact.`;
  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'button';
  save.textContent = 'Save picture';
  save.disabled = true;
  figure.append(frame, caption, save);

  // The link is sent as a message, so it isn't part of any address.
  const send = (message) => frame.contentWindow?.postMessage(message, ORIGIN);
  // The last change made before the item was there.
  let answered = false;
  let ready = false;
  let waiting = null;
  figure.change = (changes) => {
    if (ready) send({ type: 'cs3d:set', options: changes });
    else waiting = changes;
  };
  figure.show = (nextTarget, nextOptions) => {
    [target, options] = [nextTarget, nextOptions];
    waiting = null;
    // Not listening yet: it is asked for this one when it is.
    if (!answered) return;
    ready = false;
    send({ type: 'cs3d:load', target, options });
    wait(LOAD_MS);
  };
  let timer = null;
  let nudge = null;
  const giveUp = async () => {
    stop();
    figure.replaceWith(...await Promise.resolve(fallback()).catch(() => []));
  };
  const wait = (ms) => {
    clearTimeout(timer);
    timer = setTimeout(giveUp, ms);
  };
  function onMessage(event) {
    // Another check has replaced this one.
    if (!figure.isConnected) return stop();
    if (event.origin !== ORIGIN || event.source !== frame.contentWindow) return undefined;
    const { type, dataUrl } = event.data || {};
    if (type === 'cs3d:ready') {
      clearInterval(nudge);
      answered = true;
      send({ type: 'cs3d:load', target, options });
      wait(LOAD_MS);
    }
    if (type === 'cs3d:loaded') {
      clearTimeout(timer);
      save.disabled = false;
      ready = true;
      if (waiting) figure.change(waiting);
      waiting = null;
      figure.dispatchEvent(new Event('loaded'));
    }
    if (type === 'cs3d:error') giveUp();
    if (type === 'cs3d:screenshot' && dataUrl?.startsWith('data:image/png')) {
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = 'skinroi-item.png';
      link.click();
    }
    return undefined;
  }
  function stop() {
    clearTimeout(timer);
    clearInterval(nudge);
    window.removeEventListener('message', onMessage);
  }
  save.addEventListener('click', () => send({ type: 'cs3d:screenshot' }));
  window.addEventListener('message', onMessage);
  wait(ANSWER_MS);
  // Without a referrer the viewer only says it is ready once it has heard from us.
  nudge = setInterval(() => send({ type: 'cs3d:getState' }), 1000);
  return figure;
}
