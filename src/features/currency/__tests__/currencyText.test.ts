import {
  convertedNote,
  fallbackNote,
  rateDateText,
  rateText,
} from '@/features/currency/currencyText';

describe('currencyText', () => {
  it('writes a rate against one US dollar', () => {
    expect(rateText('EUR', 0.93428)).toBe('1 USD = €0.93');
    expect(rateText('CAD', 1.4422)).toBe('1 USD = CA$1.44');
    expect(rateText('JPY', 161.7)).toBe('1 USD = ¥162');
  });

  it('writes the day of the rates without shifting it by the time zone', () => {
    expect(rateDateText('2026-12-21')).toBe('Dec 21, 2026');
    expect(rateDateText('2026-01-01')).toBe('Jan 1, 2026');
  });

  it('has no day for a missing or broken date', () => {
    expect(rateDateText(null)).toBeNull();
    expect(rateDateText('soon')).toBeNull();
  });

  it('says prices are converted, with the rate and its day', () => {
    expect(convertedNote('EUR', 0.93428, '2026-12-21')).toBe(
      '1 USD = €0.93, exchange rate last updated Dec 21, 2026.',
    );
  });

  it('leaves the day out when there is none', () => {
    expect(convertedNote('EUR', 0.93428, null)).toBe('1 USD = €0.93, exchange rate last updated at an unspecified date.');
  });

  it('says why prices are in US dollars when the picked currency has no rate', () => {
    expect(fallbackNote('TRY')).toBe(
      'There are no recent exchange rates for TRY right now, so prices are shown in US dollars.',
    );
  });
});
