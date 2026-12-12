// Which business the panel is showing. Kept per browser tab, so a fresh visit opens Scraper.
export type Business = 'scraper' | 'motor';

const KEY = 'ww_business';

export const getBusiness = (): Business => (sessionStorage.getItem(KEY) === 'motor' ? 'motor' : 'scraper');

export const isMotor = () => getBusiness() === 'motor';

export const businessOf = (doc: any): Business => (doc?.business === 'motor' ? 'motor' : 'scraper');

// Full reload, so no data from the other business stays on screen
export function switchBusiness(next: Business) {
  if (next === getBusiness()) return;
  sessionStorage.setItem(KEY, next);
  window.location.assign('/dashboard');
}
