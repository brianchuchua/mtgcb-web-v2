import {
  conditionsPriceCurrency,
  currencyForAmounts,
  hasPriceCondition,
  hasPriceStat,
  shouldNameCurrency,
  statsPriceCurrency,
  withPriceCurrency,
} from '../priceFilterCurrency';
import { priceAmountsNote } from '../currencyText';
import { convertStateToUrlParams, parseUrlToState } from '@/features/browse/schema/urlStateAdapters';
import { BrowseSearchParams } from '@/types/browse';
import { formatSearchCriteria } from '@/utils/goals/formatSearchCriteria';
import { typedAmount } from '@/utils/money';
import { buildApiParamsFromSearchParams } from '@/utils/searchParamsConverter';

const parseCards = (query: string) => parseUrlToState(new URLSearchParams(query), 'cards');
const toUrl = (state: Partial<BrowseSearchParams>) => convertStateToUrlParams(state as BrowseSearchParams, 'cards');
const toApi = (state: Partial<BrowseSearchParams>) => buildApiParamsFromSearchParams(state as BrowseSearchParams, 'cards');

describe('the currency price filters are typed in', () => {
  it('is beside the amounts only when it changes what they mean', () => {
    expect(withPriceCurrency({ market: ['gte5'] }, 'EUR')).toEqual({ market: ['gte5'], priceCurrency: ['EUR'] });
    expect(withPriceCurrency({ market: ['gte5'] }, 'USD')).toEqual({ market: ['gte5'] });
    expect(withPriceCurrency({ powerNumeric: ['gte5'] }, 'EUR')).toEqual({ powerNumeric: ['gte5'] });
  });

  it('is replaced, not added twice, and removed with the last price amount', () => {
    expect(withPriceCurrency({ foil: ['lt1'], priceCurrency: ['EUR'] }, 'JPY')).toEqual({
      foil: ['lt1'],
      priceCurrency: ['JPY'],
    });
    expect(withPriceCurrency({ powerNumeric: ['gte5'], priceCurrency: ['EUR'] }, 'EUR')).toEqual({
      powerNumeric: ['gte5'],
    });
  });

  it('reads as US dollars when there is none, or one the site does not have', () => {
    expect(statsPriceCurrency({ market: ['gte5'] })).toBe('USD');
    expect(statsPriceCurrency({ market: ['gte5'], priceCurrency: ['XXX'] })).toBe('USD');
    expect(statsPriceCurrency({ market: ['gte5'], priceCurrency: ['EUR'] })).toBe('EUR');
    expect(statsPriceCurrency(undefined)).toBe('USD');
  });

  it('knows a price amount from another stat', () => {
    expect(hasPriceStat({ low: ['gte1'] })).toBe(true);
    expect(hasPriceStat({ powerNumeric: ['gte1'], priceCurrency: ['EUR'] })).toBe(false);
    expect(hasPriceStat({ market: [] })).toBe(false);
  });
});

describe('which currency amounts keep', () => {
  it('amounts already there keep theirs', () => {
    expect(currencyForAmounts('USD', true, 'EUR')).toBe('USD');
    expect(currencyForAmounts('EUR', true, 'JPY')).toBe('EUR');
  });

  it('the first amount typed takes the currency prices are shown in', () => {
    expect(currencyForAmounts(null, true, 'EUR')).toBe('EUR');
  });

  it('with no amounts left there is nothing to keep', () => {
    expect(currencyForAmounts('EUR', false, 'EUR')).toBeNull();
  });

  it('is named unless everything is in US dollars', () => {
    expect(shouldNameCurrency('USD', 'USD')).toBe(false);
    expect(shouldNameCurrency(null, 'EUR')).toBe(false);
    expect(shouldNameCurrency('EUR', 'USD')).toBe(true);
    expect(shouldNameCurrency('USD', 'EUR')).toBe(true);
    expect(shouldNameCurrency('EUR', 'EUR')).toBe(true);
    expect(priceAmountsNote('EUR')).toBe('Price amounts are in EUR.');
  });
});

describe('the stats URL parameter', () => {
  it('carries the currency, so a shared link means the same amount to everyone', () => {
    const url = toUrl({ stats: { market: ['gte5', 'lte20'], priceCurrency: ['EUR'] } });
    expect(url.get('stats')).toBe('market=gte5|lte20,priceCurrency=EUR');
    expect(parseCards(url.toString()).stats).toEqual({ market: ['gte5', 'lte20'], priceCurrency: ['EUR'] });
  });

  it('a link with no currency is still US dollars', () => {
    expect(parseCards('stats=market%3Dgte5').stats).toEqual({ market: ['gte5'] });
  });

  it('drops a currency the site does not have, and one with no price amount', () => {
    expect(parseCards('stats=market%3Dgte5%2CpriceCurrency%3DXXX').stats).toEqual({ market: ['gte5'] });
    expect(parseCards('stats=powerNumeric%3Dgte5%2CpriceCurrency%3DEUR').stats).toEqual({ powerNumeric: ['gte5'] });
  });
});

describe('what the search sends to the API', () => {
  it('sends the currency as priceCurrency and never as a filter of its own', () => {
    expect(toApi({ stats: { market: ['gte5'], priceCurrency: ['EUR'] } })).toMatchObject({
      market: { AND: ['>=5'] },
      priceCurrency: 'EUR',
    });
  });

  it('sends none for US dollars, and none without a price amount', () => {
    expect(toApi({ stats: { market: ['gte5'] } })).not.toHaveProperty('priceCurrency');
    expect(toApi({ stats: { powerNumeric: ['gte5'], priceCurrency: ['EUR'] } })).not.toHaveProperty('priceCurrency');
  });

  it('sends none when the price amount is still empty', () => {
    const params = toApi({ stats: { market: ['gte'], priceCurrency: ['EUR'] } });
    expect(params).not.toHaveProperty('market');
  });
});

describe('a goal’s price rule', () => {
  it('reads its currency from the goal', () => {
    expect(conditionsPriceCurrency({ market: { AND: ['>=5'] }, priceCurrency: 'EUR' })).toBe('EUR');
    expect(conditionsPriceCurrency({ market: { AND: ['>=5'] } })).toBe('USD');
    expect(conditionsPriceCurrency({ priceCurrency: 'XXX' })).toBe('USD');
    expect(hasPriceCondition({ foil: { AND: ['<1'] } })).toBe(true);
    expect(hasPriceCondition({ name: 'Bolt' })).toBe(false);
  });

  it('is described in the currency it was typed in', () => {
    expect(formatSearchCriteria({ conditions: { market: { AND: ['>=5'] }, priceCurrency: 'EUR' } })).toBe(
      'every card (Market Price >= €5)',
    );
    expect(formatSearchCriteria({ conditions: { low: { AND: ['<1500'] }, priceCurrency: 'JPY' } })).toBe(
      'every card (Low Price < ¥1500)',
    );
    expect(formatSearchCriteria({ conditions: { market: { AND: ['>=5'] } } })).toBe('every card (Market Price >= $5)');
  });

  it('writes the amount as typed, with a space after a sign that is letters', () => {
    expect(typedAmount('5', 'USD')).toBe('$5');
    expect(typedAmount('2.50', 'CAD')).toBe('CA$2.50');
    expect(typedAmount('10', 'CHF')).toBe('CHF 10');
    expect(typedAmount('10', 'GBP')).toBe('£10');
  });
});
