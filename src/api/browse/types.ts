import type { CardListMembership } from '@/api/lists/types';

/**
 * A date filter, as comparison tokens: `'>=2019'`, `'<=2020-06'`, `'2022-11-18'`,
 * or several ANDed into a range. Bounds may be a year, a year-month or a full
 * date — the API widens a partial bound to cover that whole year or month.
 */
export type DateApiCondition =
  | string
  | {
      AND?: string[];
      OR?: string[];
    };

export interface CardModel {
  id: string;
  name: string;
  // The name without a variant suffix such as "(Showcase)".
  pureName?: string | null;
  scryfallId: string;
  setId: string;
  setName: string;
  setSlug: string;
  setCode: string;
  rarity: string;
  rarityNumeric: number;
  collectorNumber: string;
  mtgcbCollectorNumber: string | null;
  type: string;
  artist: string | null;
  manaCost: string | null;
  // "W", "U", "B", "R", "G", in no particular order. Empty for a colorless card.
  colors_array?: string[];
  color_identities_array?: string[];
  convertedManaCost: number | null;
  powerNumeric: string | null;
  toughnessNumeric: string | null;
  loyaltyNumeric: string | null;
  tcgplayerId: string | null;
  tcgplayerName?: string | null;
  tcgplayerSetCode?: string | null;
  flavorName?: string | null;
  market: string | null;
  low: string | null;
  average: string | null;
  high: string | null;
  foil: string | null;
  prices?: {
    normal: {
      market: number | null;
      low: number | null;
      average: number | null;
      high: number | null;
    } | null;
    foil: {
      market: number | null;
      low: number | null;
      average: number | null;
      high: number | null;
    } | null;
  };
  pricesUpdatedAt?: string | null;
  // Card Kingdom buy-link feature (per docs/future-features/CARD_KINGDOM_INTEGRATION_PLAN.md).
  // Two-slot model mirroring TCG: nonfoil + foil-or-equivalent. Special-treatment Card rows
  // (Rainbow Foil / Foil Etched / etc.) only have the foil slot populated; the foil column
  // holds whatever specific treatment that Card row represents.
  cardKingdomRetail?: string | null;
  cardKingdomFoil?: string | null;
  cardKingdomUrl?: string | null;
  cardKingdomFoilUrl?: string | null;
  cardKingdomPricesUpdatedAt?: string | null;
  // Journey's End buy-link feature (per docs/future-features/JOURNEYS_END_INTEGRATION_PLAN.md
  // in mtgcb-api-v3). Same two-slot model as Card Kingdom; URLs are product paths with the
  // storefront host + referral params added by affiliateLinkBuilder.
  journeysEndRetail?: string | null;
  journeysEndFoil?: string | null;
  journeysEndUrl?: string | null;
  journeysEndFoilUrl?: string | null;
  journeysEndPricesUpdatedAt?: string | null;
  releaseDate: string | null;
  canBeFoil?: boolean;
  canBeNonFoil?: boolean;
  // Format legality: full Scryfall map (jsonb) and denormalized list(s) of formats the card
  // relates to. `legalIn` = playable (legal + restricted); `formatRelevantIn` = broader
  // (legal + restricted + banned) for "collect every card printed for Modern" use cases.
  legalities?: Record<string, string> | null;
  legalIn?: string[] | null;
  formatRelevantIn?: string[] | null;
  // Deprecation: when `deprecated` is true the card is hidden in default browse paths.
  // It still surfaces in a user's own collection views (with this flag set) so they can
  // act on it. `replacedByCardId` points at the active successor card when one exists.
  deprecated?: boolean;
  replacedByCardId?: string | null;
  // Truthy when the card has a back-face image at R2's `{cardId}b.jpg` (DSTs, transform,
  // modal DFC, reversible_card, etc.). The grid uses this to surface a flip-card overlay.
  backScryfallId?: string | null;
  // Site-authored editorial note shown on the card page (where a printing lives after a
  // reorganisation, promo provenance, foil quirks). Null when there is nothing to say.
  note?: string | null;
  // Collection quantities (only present when userId is provided)
  quantityReg?: number;
  quantityFoil?: number;
  // Goal progress fields (only present when showGoalProgress is true)
  goalTargetQuantityReg?: number;
  goalTargetQuantityFoil?: number;
  goalTargetQuantityAll?: number | null;
  goalRegMet?: boolean;
  goalFoilMet?: boolean;
  goalAllMet?: boolean;
  goalFullyMet?: boolean;
  goalRegNeeded?: number;
  goalFoilNeeded?: number;
  goalAllNeeded?: number;
  // Cross-set goal tracking fields
  goalMetByOtherSets?: boolean;
  goalContributingSetIds?: string[];
  goalContributingVersions?: {
    cardId: string;
    setId: string;
    setName?: string;
    quantityReg: number;
    quantityFoil: number;
  }[];
  // Location fields (only present when includeLocations is true)
  locations?: {
    locationId: number;
    locationName: string;
    description: string | null;
    quantityReg: number;
    quantityFoil: number;
  }[];
  // The logged-in caller's lists this card is on, most recently added first (only present when includeLists is true)
  lists?: CardListMembership[];
}

export interface GoalSummary {
  goalId: number;
  goalName: string;
  totalCards: number;
  collectedCards: number;
  percentageCollected: number;
  totalValue: number;
  costToComplete: number;
}

export interface CardSearchData {
  cards: CardModel[];
  totalCount: number;
  limit: number;
  offset: number;
  // Collection summary fields (only present when userId is provided)
  username?: string;
  totalCardsCollected?: number;
  uniquePrintingsCollected?: number;
  numberOfCardsInMagic?: number;
  percentageCollected?: number;
  totalValue?: number;
  hideCollectionValue?: boolean;
  // Goal summary (present when goalId provided)
  goalSummary?: GoalSummary;
  // Goal compilation fields (present when goal needs recompilation)
  compilationInProgress?: boolean;
  message?: string;
}

// Goal progress depends only on these three values, so it is fetched once per goal view
// instead of with every card page.
export interface GoalSummaryApiParams {
  userId: number;
  goalId: number;
  priceType: 'market' | 'low' | 'average' | 'high';
}

export interface CardApiParams {
  // The currency the price amounts (market, low, average, high, foil) were typed in. None is USD.
  priceCurrency?: string;
  name?: string;
  oracleText?: string;
  artist?: string;
  colors_array?: {
    exactly?: string[];
    atLeast?: string[];
    atMost?: string[];
  };
  color_identities_array?: {
    exactly?: string[];
    atLeast?: string[];
    atMost?: string[];
  };
  type?: {
    AND?: string[];
    NOT?: string[];
  };
  layout?: {
    OR?: string[];
    NOT?: string[];
  };
  borderColor?: {
    OR?: string[];
    NOT?: string[];
  };
  frameStyle?: {
    OR?: string[];
    NOT?: string[];
  };
  frameEffects?: {
    OR?: string[];
    NOT?: string[];
  };
  /** The printing's own release date — see {@link DateApiCondition}. */
  releasedAt?: DateApiCondition;
  rarityNumeric?: {
    OR?: string[];
    AND?: string[];
  };
  setId?: {
    OR?: string[];
    AND?: string[];
  };
  legalIn?: {
    AND?: string[];
    OR?: string[];
    NOT?: string[];
  };
  /**
   * Broader variant of legalIn that also includes banned statuses. Used when the user toggles
   * "Include banned cards" — lets them filter by "cards printed for Modern" rather than
   * "cards currently playable in Modern". Same shape as legalIn.
   */
  formatRelevantIn?: {
    AND?: string[];
    OR?: string[];
    NOT?: string[];
  };
  setType?:
    | string
    | string[]
    | {
        OR?: string[];
        NOT?: string[];
      };
  setCategory?:
    | string
    | string[]
    | {
        OR?: string[];
        NOT?: string[];
      };
  [key: string]: any; // Allow for dynamic stat filters
  limit?: number;
  offset?: number;
  sortBy?: string;
  sortDirection?: 'asc' | 'desc';
  oneResultPerCardName?: boolean;
  select?: string[];
  userId?: number;
  priceType?: 'market' | 'low' | 'average' | 'high';
  goalId?: number;
  showGoalProgress?: boolean;
  goalSummaryOnly?: boolean;
  showGoals?: 'all' | 'complete' | 'incomplete';
  locationId?: number;
  includeChildLocations?: boolean;
  includeLocations?: boolean;
  includeLists?: boolean;
  listId?: number;
  includeBadDataOnly?: boolean;
  isReserved?: boolean;
  isFullArt?: boolean;
}

export interface SetApiParams {
  name?: string;
  slug?: string;
  code?: string;
  setType?:
    | string
    | string[]
    | {
        OR?: string[];
        NOT?: string[];
      };
  category?:
    | string
    | string[]
    | {
        OR?: string[];
        NOT?: string[];
      };
  parentSetId?: string | null;
  subsetGroupId?: string | null;
  releasedAt?: DateApiCondition;
  isDraftable?: boolean;
  limit?: number;
  offset?: number;
  sortBy?: string;
  sortDirection?: 'asc' | 'desc';
  select?: string[];
  // Collection-specific parameters
  userId?: number;
  priceType?: 'market' | 'low' | 'average' | 'high';
  includeSubsetsInSets?: boolean;
  completionStatus?: {
    OR?: string[];
    NOT?: string[];
  };
  goalId?: number;
  showGoals?: 'all' | 'complete' | 'incomplete';
}
