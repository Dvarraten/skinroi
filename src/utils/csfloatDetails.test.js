import { planCsfloatDetails } from './csfloatDetails';

const name = 'AK-47 | Case Hardened (Field-Tested)';
const buy = (o) => ({ offerId: '900', name, price: 412.5, floatValue: 0.2512, paintSeed: 661, ...o });

describe('planCsfloatDetails', () => {
  test('fills an item by its trade offer', () => {
    const items = [{ id: 1, itemName: name, platform: 'csfloat', purchasePrice: 412.5, tradeid: '900' }];
    expect(planCsfloatDetails(items, [buy()]).get(1)).toEqual({ floatValue: 0.2512, paintSeed: 661 });
  });

  test('fills an older item by name and price when it is the only one', () => {
    const items = [{ id: 1, itemName: name, platform: 'csfloat', purchasePrice: 412.5, sold: true }];
    expect(planCsfloatDetails(items, [buy(), buy({ offerId: '1', price: 300, floatValue: 0.3 })]).get(1).floatValue).toBe(0.2512);
  });

  test('leaves two same-name, same-price items alone', () => {
    const items = [
      { id: 1, itemName: name, platform: 'csfloat', purchasePrice: 412.5 },
      { id: 2, itemName: name, platform: 'csfloat', purchasePrice: 412.5 },
    ];
    expect(planCsfloatDetails(items, [buy(), buy({ offerId: '901', floatValue: 0.3 })]).size).toBe(0);
  });

  test('skips trades whose float another item already has, and never overwrites', () => {
    const items = [
      { id: 1, itemName: name, platform: 'csfloat', purchasePrice: 412.5, floatValue: 0.2512 },
      { id: 2, itemName: name, platform: 'csfloat', purchasePrice: 412.5 },
      { id: 3, itemName: name, platform: 'youpin', purchasePrice: 412.5 },
    ];
    expect(planCsfloatDetails(items, [buy()]).size).toBe(0);
  });
});
