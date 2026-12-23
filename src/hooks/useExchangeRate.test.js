import { parseAmount } from "./useExchangeRate";

it("reads amounts with a comma, spaces or thousands separators", () => {
  expect(parseAmount("12.5")).toBe(12.5);
  expect(parseAmount("12,5")).toBe(12.5);
  expect(parseAmount("1 234,50")).toBe(1234.5);
  expect(parseAmount("1,234.50")).toBe(1234.5);
});

it("gives null for anything that isn't a number", () => {
  for (const v of ["", " ", "abc", "1,2,3", null]) expect(parseAmount(v)).toBeNull();
});
