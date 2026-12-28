import { marketLink, setReferralsOff } from './referrals';
import { ownMarketLink } from './marketCompare';

afterEach(() => setReferralsOff(false));

test('a DMarket item link gets the code and is marked as an ad', () => {
  const url = ownMarketLink('dmarket', 'AK-47 | Redline (Field-Tested)');
  const { ad, attrs } = marketLink(url);
  expect(ad).toBe(true);
  expect(attrs.href).toBe(`${url}&ref=L3OFgDaFn5`);
  expect(new URL(attrs.href).searchParams.get('title')).toBe('AK-47 | Redline (Field-Tested)');
  expect(attrs.rel).toContain('sponsored');
});

test("someone else's code in the link is replaced", () => {
  const href = marketLink('https://dmarket.com/x?ref=other&title=a').attrs.href;
  expect(new URL(href).searchParams.getAll('ref')).toEqual(['L3OFgDaFn5']);
  expect(new URL(href).searchParams.get('title')).toBe('a');
});

test('other markets, look-alike hosts and missing links stay as they are', () => {
  for (const url of ['https://csfloat.com/item/1', 'https://dmarket.com.evil.test/x', null, 'nonsense']) {
    expect(marketLink(url)).toMatchObject({ ad: false, attrs: { href: url } });
  }
});

test("the owner's account gets plain links", () => {
  setReferralsOff(true);
  expect(marketLink('https://dmarket.com/x')).toMatchObject({ ad: false, attrs: { href: 'https://dmarket.com/x' } });
});
