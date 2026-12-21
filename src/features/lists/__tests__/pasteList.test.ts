import { parsePastedList } from '../pasteList';

const cardsOf = (text: string) => parsePastedList(text).cards;

describe('parsePastedList', () => {
  it('reads a name alone as one copy', () => {
    expect(cardsOf('Lightning Bolt')).toEqual([{ name: 'Lightning Bolt', quantity: 1 }]);
  });

  it('reads a quantity, with or without an x', () => {
    expect(cardsOf('4 Lightning Bolt')).toEqual([{ name: 'Lightning Bolt', quantity: 4 }]);
    expect(cardsOf('4x Lightning Bolt')).toEqual([{ name: 'Lightning Bolt', quantity: 4 }]);
    expect(cardsOf('4X  Lightning Bolt')).toEqual([{ name: 'Lightning Bolt', quantity: 4 }]);
    expect(cardsOf('12 Forest')).toEqual([{ name: 'Forest', quantity: 12 }]);
  });

  it('keeps a name that starts with an X whole', () => {
    expect(cardsOf('2 Xantcha, Sleeper Agent')).toEqual([{ name: 'Xantcha, Sleeper Agent', quantity: 2 }]);
  });

  it('reads a set code, and a collector number after it', () => {
    expect(cardsOf('1 Lightning Bolt (3ED)')).toEqual([{ name: 'Lightning Bolt', quantity: 1, setCode: '3ED' }]);
    expect(cardsOf('1 Lightning Bolt (3ed) 162')).toEqual([
      { name: 'Lightning Bolt', quantity: 1, setCode: '3ED', collectorNumber: '162' },
    ]);
    expect(cardsOf('1 Lightning Bolt [2X2] #117')).toEqual([
      { name: 'Lightning Bolt', quantity: 1, setCode: '2X2', collectorNumber: '117' },
    ]);
  });

  it('leaves brackets that are part of the name alone', () => {
    expect(cardsOf('1 B.F.M. (Big Furry Monster)')).toEqual([{ name: 'B.F.M. (Big Furry Monster)', quantity: 1 }]);
    expect(cardsOf("1 Erase (Not the Urza's Legacy One)")).toEqual([
      { name: "Erase (Not the Urza's Legacy One)", quantity: 1 },
    ]);
  });

  it('reads the foil markers', () => {
    expect(cardsOf('1 Lightning Bolt *F*')).toEqual([{ name: 'Lightning Bolt', quantity: 1, foil: true }]);
    expect(cardsOf('1 Lightning Bolt (2X2) 117 *F*')).toEqual([
      { name: 'Lightning Bolt', quantity: 1, foil: true, setCode: '2X2', collectorNumber: '117' },
    ]);
    expect(cardsOf('2 Lightning Bolt (foil)')).toEqual([{ name: 'Lightning Bolt', quantity: 2, foil: true }]);
    expect(cardsOf('2 Lightning Bolt *E*')).toEqual([{ name: 'Lightning Bolt', quantity: 2, foil: true }]);
  });

  it('reads the same marker on every line, not every other one', () => {
    expect(cardsOf('1 Opt *F*\n1 Shock *F*\n1 Duress *F*').map((card) => card.foil)).toEqual([true, true, true]);
  });

  it('keeps two-faced names as written', () => {
    expect(cardsOf('1 Fire // Ice')).toEqual([{ name: 'Fire // Ice', quantity: 1 }]);
  });

  it('skips blank lines, comments and headings', () => {
    const text = ['Deck', '4 Lightning Bolt', '', '// burn', '# more', 'Sideboard:', 'SB: 2 Pyroblast', 'Commander'].join(
      '\n',
    );
    expect(cardsOf(text)).toEqual([
      { name: 'Lightning Bolt', quantity: 4 },
      { name: 'Pyroblast', quantity: 2 },
    ]);
    expect(parsePastedList(text).unread).toEqual([]);
  });

  it('reads Windows line endings and tidies spaces', () => {
    expect(cardsOf('  4   Lightning   Bolt \r\n1 Opt\r\n')).toEqual([
      { name: 'Lightning Bolt', quantity: 4 },
      { name: 'Opt', quantity: 1 },
    ]);
  });

  it('stops a quantity at 9999', () => {
    expect(cardsOf('99999 Forest')).toEqual([{ name: 'Forest', quantity: 9999 }]);
  });

  it('reports a line it cannot read and carries on', () => {
    const parsed = parsePastedList(['0 Forest', '4 Opt', `1 ${'a'.repeat(201)}`].join('\n'));
    expect(parsed.cards).toEqual([{ name: 'Opt', quantity: 4 }]);
    expect(parsed.unread).toEqual(['0 Forest', `1 ${'a'.repeat(201)}`]);
  });

  it('gives nothing for nothing', () => {
    expect(parsePastedList('')).toEqual({ cards: [], unread: [] });
    expect(parsePastedList('\n \n')).toEqual({ cards: [], unread: [] });
  });
});
