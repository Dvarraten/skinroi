// Every page but Portfolio (the start page) as a file of its own, so opening the
// site only downloads the page that is shown. preloadPages() gets the rest
// afterwards; the owner's pages are only fetched when opened.
import { lazyPage } from '../utils/lazyPage';

export const AboutPage = lazyPage(() => import('./AboutPage'));
export const AddPage = lazyPage(() => import('./AddPage'));
export const AdminPage = lazyPage(() => import('./AdminPage'));
export const AnalyticsPage = lazyPage(() => import('./AnalyticsPage'));
export const CollectionPage = lazyPage(() => import('./CollectionPage'));
export const ConnectionsPage = lazyPage(() => import('./ConnectionsPage'));
export const DailyRecapPage = lazyPage(() => import('./DailyRecapPage'));
export const ForumPostPage = lazyPage(() => import('./ForumPostPage'));
export const HandleItemsPage = lazyPage(() => import('./HandleItemsPage'));
export const ImportPage = lazyPage(() => import('./ImportPage'));
export const LandingPage = lazyPage(() => import('./LandingPage'));
export const PrivacyPage = lazyPage(() => import('./PrivacyPage'));
export const PublicCollectionPage = lazyPage(() => import('./PublicCollectionPage'));
export const SettingsPage = lazyPage(() => import('./SettingsPage'));
export const SnipesPage = lazyPage(() => import('./SnipesPage'));
export const UpdateInventoryPage = lazyPage(() => import('./UpdateInventoryPage'));
export const WatchPage = lazyPage(() => import('./WatchPage'));

// Page name (utils/routes.js) -> the page.
export const PAGES = {
  handleItems: HandleItemsPage,
  snipes: SnipesPage,
  analytics: AnalyticsPage,
  add: AddPage,
  deposit: AddPage,
  withdrawal: AddPage,
  import: ImportPage,
  'update-inventory': UpdateInventoryPage,
  about: AboutPage,
  settings: SettingsPage,
  connections: ConnectionsPage,
  watch: WatchPage,
  forum: ForumPostPage,
  admin: AdminPage,
  recap: DailyRecapPage,
  collection: CollectionPage,
};

const OWNER_ONLY = ['watch', 'forum', 'admin', 'recap'];

export function preloadPages() {
  for (const [name, page] of Object.entries(PAGES)) {
    if (!OWNER_ONLY.includes(name)) page.preload();
  }
}
