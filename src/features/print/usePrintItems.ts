import { useEffect, useState } from 'react';
import { browseApi } from '@/api/browse/browseApi';
import type { CardModel } from '@/api/browse/types';
import { PRINT_FETCH_SIZE, PrintSource } from '@/features/print/viewPrint';
import { useAppDispatch } from '@/redux/hooks';
import type { Set as MtgSet } from '@/types/sets';

export interface PrintItems {
  cards: CardModel[];
  sets: MtgSet[];
  loaded: number;
  done: boolean;
  failed: boolean;
}

const EMPTY: PrintItems = { cards: [], sets: [], loaded: 0, done: false, failed: false };

// Every result of the page's search, read a request at a time while `active`. The page itself
// holds only the page on screen. Lists and locations are left out of the request: a printout
// has no use for them.
export const usePrintItems = (source: PrintSource, active: boolean): PrintItems => {
  const dispatch = useAppDispatch();
  const [items, setItems] = useState<PrintItems>(EMPTY);
  const key = JSON.stringify([source.kind, source.apiArgs, source.total]);

  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    setItems(EMPTY);

    const read = async () => {
      const cards: CardModel[] = [];
      const sets: MtgSet[] = [];
      try {
        for (let offset = 0; offset < source.total; offset += PRINT_FETCH_SIZE) {
          const paging = { limit: PRINT_FETCH_SIZE, offset };
          if (source.kind === 'cards') {
            const { includeLists: _lists, includeLocations: _locations, select, ...rest } = source.apiArgs;
            const args = { ...rest, ...paging, select: select?.filter((field) => field !== 'locations') };
            const result = await dispatch(
              browseApi.endpoints.getCards.initiate(args, { subscribe: false, forceRefetch: true }),
            ).unwrap();
            if (!result.data || result.data.compilationInProgress) throw new Error('not ready');
            cards.push(...result.data.cards);
            if (result.data.cards.length < PRINT_FETCH_SIZE) offset = source.total;
          } else {
            const result = await dispatch(
              browseApi.endpoints.getSets.initiate(
                { ...source.apiArgs, ...paging },
                { subscribe: false, forceRefetch: true },
              ),
            ).unwrap();
            if (!result.data || result.data.compilationInProgress) throw new Error('not ready');
            sets.push(...result.data.sets);
            if (result.data.sets.length < PRINT_FETCH_SIZE) offset = source.total;
          }
          if (cancelled) return;
          setItems({ cards: [...cards], sets: [...sets], loaded: cards.length + sets.length, done: false, failed: false });
        }
        if (!cancelled) setItems({ cards, sets, loaded: cards.length + sets.length, done: true, failed: false });
      } catch {
        if (!cancelled) setItems({ ...EMPTY, failed: true });
      }
    };
    void read();

    return () => {
      cancelled = true;
    };
    // `key` stands for the search; the source object is new on every draw.
  }, [active, key, dispatch]);

  return items;
};
