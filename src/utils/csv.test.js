import { itemsToCSV } from './exportCSV';
import { importFromCSV, parseCSV } from './importCSV';

const skin = {
  id: 1, itemName: '★ Karambit | Doppler (Factory New)', purchasePrice: 1234.567, notes: 'said; "ok"\nsecond line',
  datePurchased: '2026-11-02', sold: false, salePrice: null, platform: 'youpin', profit: null, profitPercent: null,
  pending: true, expectedDelivery: 1767000000000, iconUrl: 'https://x/y', floatValue: 0.0123456789, paintSeed: 0, paintIndex: 418,
  stickers: [{ stickerId: 37, name: 'Crown (Foil)', slot: 0 }], assetid: '99',
};
const deposit = {
  id: 2, itemName: 'Buff163 Deposit', purchasePrice: 0, salePrice: 0, profit: -5, profitPercent: -1, sold: true, soldAt: 5,
  dateSold: '2026-11-03', datePurchased: '2026-11-03', platform: 'buff163', notes: '', pending: false,
  isTransaction: true, transactionType: 'deposit', transactionMethod: 'crypto', transactionAmount: 500, transactionFeePercent: 1, iconUrl: null,
};
const strip = ({ id, soldPlatform, dateSold, ...rest }) => rest;

test('export then import loses nothing', () => {
  const { items } = importFromCSV(itemsToCSV([skin, deposit]));
  expect(items.map(strip)).toEqual([skin, deposit].map(strip));
  expect(items[1].dateSold).toBe('2026-11-03');
});

test('a value changed in the readable columns wins', () => {
  const csv = itemsToCSV([skin]).replace('1234,57', '1000,00');
  expect(importFromCSV(csv).items[0].purchasePrice).toBe(1000);
});

test('rows already in the portfolio are skipped', () => {
  expect(importFromCSV(itemsToCSV([skin, deposit]), [skin])).toMatchObject({ skipped: 1, items: [{ itemName: 'Buff163 Deposit' }] });
});

test('older files with 11 columns, also with Windows line ends', () => {
  const old = 'Skin Name;Purchase Date;Website Bought On;Purchase Price;Sold Date;Website Sold On;Sold Price;Profit $;Profit %;Notes;Pending\r\n'
    + 'AK-47 | Slate (Field-Tested);2026-01-02;csfloat;3,50;2026-01-09;youpin;5,00;1,40;40,00;;false\r\n';
  expect(importFromCSV(old).items).toMatchObject([{ purchasePrice: 3.5, sold: true, soldPlatform: 'youpin', salePrice: 5, profit: 1.4, pending: false, iconUrl: null }]);
});

test('parseCSV handles quotes, separators and line breaks', () => {
  expect(parseCSV('a;"b;""c""\nd"\n\ne;f')).toEqual([['a', 'b;"c"\nd'], ['e', 'f']]);
});
