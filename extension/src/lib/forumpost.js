// Forum post reminder (owner's Forum post page on the site). The site page
// hands the latest title + body to the content script on skinroi.com, which
// stores them here. Every N minutes (off unless switched on on that page) a
// notification reminds the user to post; clicking it opens the CS2 trading
// forum, where content/steam-forum.js fills in the new-thread form. Nothing
// is ever submitted for the user: they press Post themselves, so the account
// isn't running a bot (Steam treats automated posting as spam).

export const FORUM_URL = 'https://steamcommunity.com/app/730/tradingforum/';
export const FORUM_FILL_HASH = '#skinroi-fill';
export const FORUM_ALARM = 'skinroi-forum-remind';
export const FORUM_STORE_KEY = 'forumPost';
const NOTIFICATION_ID = 'skinroi-forum-remind';

// Allowed reminder intervals in minutes (0 = off).
export const FORUM_INTERVALS = [0, 60, 120, 240];

export async function setForumReminder(minutes) {
  const m = FORUM_INTERVALS.includes(minutes) ? minutes : 0;
  await chrome.alarms.clear(FORUM_ALARM);
  if (m > 0) chrome.alarms.create(FORUM_ALARM, { delayInMinutes: m, periodInMinutes: m });
  return m;
}

export async function showForumReminder() {
  const { [FORUM_STORE_KEY]: post } = await chrome.storage.local.get(FORUM_STORE_KEY);
  if (!post?.body) return;
  chrome.notifications.create(NOTIFICATION_ID, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/128.png'),
    title: 'Time to post your trade thread',
    message: `${post.title || 'Your SkinROI post'}\nClick to open the CS2 trading forum with it filled in.`,
    priority: 1,
  });
}

export function openForumToFill() {
  chrome.tabs.create({ url: FORUM_URL + FORUM_FILL_HASH });
}

export function isForumNotification(id) {
  return id === NOTIFICATION_ID;
}
