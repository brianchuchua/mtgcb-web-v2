import { getManaSymbolName, parseSymbolText, symbolsAsLetters } from '@/utils/manaSymbols';

const DASH = '\u2014';

// Mana symbols on paper: "{1}{W}{U}", or "{1}{R} // {1}{U}" for a split card, which may only
// break onto a second line between its halves. A dash when there are none. As letters
// ("1WU") for someone who prints in black and white.
export const PrintSymbols = ({ text, letters }: { text: string; letters: boolean }) =>
  text ? (
    <>
      {text.split(' // ').map((half, index) => (
        <span key={index}>
          {index > 0 && ' // '}
          <span className="print-symbols">
            {(letters ? [{ type: 'text' as const, text: symbolsAsLetters(half) }] : parseSymbolText(half)).map((part, place) =>
              part.type === 'text' ? (
                part.text
              ) : (
                <i
                  key={place}
                  className={`ms ${part.classes.join(' ')} ms-cost`}
                  role="img"
                  aria-label={getManaSymbolName(part.symbol)}
                />
              ),
            )}
          </span>
        </span>
      ))}
    </>
  ) : (
    <>{DASH}</>
  );
