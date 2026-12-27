// The browser stops an idle background after about 30 s, and waiting for
// CSFloat's turn (18 s a call, several calls) or a slow Steam answer counts as
// idle. An extension API call resets that clock, so make one every 20 s while
// there is work to do.
let jobs = 0;
let timer = null;

export async function keepAlive(work) {
  jobs += 1;
  if (!timer) timer = setInterval(() => { chrome.runtime.getPlatformInfo().catch(() => {}); }, 20 * 1000);
  try {
    return await work();
  } finally {
    jobs -= 1;
    if (jobs === 0) {
      clearInterval(timer);
      timer = null;
    }
  }
}
