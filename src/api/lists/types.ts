// Mirrors mtgcb-api-v3 src/features/lists/types.ts.
export type ListType = 'plain' | 'wishlist' | 'trade';
export type ListTracking = 'off' | 'ticks' | 'collection';
export type ListPrinting = 'exact' | 'any';
// A list is private or shared by link. Public lists were removed on 2026-12-17.
export type ListVisibility = 'private' | 'link';
export type ListPriceType = 'market' | 'low' | 'average' | 'high';
export type ListViewer = 'owner' | 'visitor';
export type ListSortBy = 'name' | 'price' | 'added' | 'priority' | 'manual' | 'collectorNumber' | 'rarity';
export type ListPriority = 'high' | 'medium' | 'low';
export type ListSortDirection = 'asc' | 'desc';

export interface ListSettings {
  name: string;
  note: string | null;
  type: ListType;
  tracking: ListTracking;
  printingDefault: ListPrinting;
  visibility: ListVisibility;
  isGift: boolean;
  giftSurprise: boolean;
  sharePrices: boolean;
  shareProgress: boolean;
}

export interface ListSummary {
  entryCount: number;
  totalQuantity: number;
  haveQuantity: number;
  remainingQuantity: number;
  percentage: number;
  totalValue: number | null;
  remainingValue: number | null;
  exactRemaining: number;
  anyRemaining: number;
  boughtQuantity?: number;
}

export interface List extends ListSettings {
  id: number;
  userId: number;
  shareToken?: string | null;
  giftMarkingOpen: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ListWithSummary extends List {
  summary: ListSummary;
  lastAddedAt: string | null;
}

// The lists page is read a page at a time. The API finds, filters, orders and cuts the page.
export type ListIndexSortBy = 'name' | 'edited';

export interface ListsPageRequest {
  priceType?: ListPriceType;
  limit: number;
  offset: number;
  sortBy?: ListIndexSortBy;
  sortDirection?: ListSortDirection;
  search?: string;
  type?: ListType;
}

export interface ListsPage {
  lists: ListWithSummary[];
  // How many lists matched the search and the kind.
  totalCount: number;
  // How many lists the user has in all.
  totalLists: number;
  limit: number;
  offset: number;
}

export interface ListEntry {
  cardId: number;
  name: string;
  pureName: string | null;
  // The name printed on an exact printing when it is not the card's own ("Zidane Tribal").
  flavorName?: string | null;
  setId: number | null;
  setName: string | null;
  setCode: string | null;
  setSlug: string | null;
  collectorNumber: string | null;
  rarity: string | null;
  tcgplayerId: number | null;
  tcgplayerName: string | null;
  tcgplayerSetCode: string | null;
  canBeFoil: boolean;
  canBeNonFoil: boolean;
  // Set when the card has a back face to flip to.
  backScryfallId: string | null;
  // The exact card's pages at the other shops. Null on an "any printing" entry.
  cardKingdomUrl: string | null;
  cardKingdomFoilUrl: string | null;
  journeysEndUrl: string | null;
  journeysEndFoilUrl: string | null;
  printing: ListPrinting;
  printingCount: number | null;
  cheapestCardId: number | null;
  cheapestSetName: string | null;
  cheapestTcgplayerId: number | null;
  cheapestTcgplayerName: string | null;
  cheapestTcgplayerSetCode: string | null;
  quantityReg: number;
  quantityFoil: number;
  doneReg: number;
  doneFoil: number;
  haveReg: number;
  haveFoil: number;
  ownedReg?: number;
  ownedFoil?: number;
  boughtReg?: number;
  boughtFoil?: number;
  // A share link only: how many of those marks this browser made, which is all it can undo.
  myBoughtReg?: number;
  myBoughtFoil?: number;
  priceReg: number | null;
  priceFoil: number | null;
  // The price type priceReg came from: the one asked for, or another when that one is missing.
  priceRegType?: ListPriceType | null;
  note: string | null;
  // How much the owner wants the card. Null is none. Visitors see it too.
  priority: ListPriority | null;
  addedAt: string;
}

export interface ListDetail extends List {
  viewer: ListViewer;
  ownerUsername: string;
  priceType: ListPriceType;
  boughtRevealed: boolean;
  // Visitors only: the order the API gives when asked for none. The owner's own order once they
  // have made one, otherwise by priority.
  defaultSort?: 'manual' | 'priority';
  summary: ListSummary;
  entries: ListEntry[];
}

// What card search returns per card when includeLists is sent.
export interface CardListMembership {
  listId: number;
  listName: string;
  listType: ListType;
  quantityReg: number;
  quantityFoil: number;
  addedAt: string;
}

export interface CreateListRequest extends Partial<Omit<ListSettings, 'name' | 'type'>> {
  name: string;
  type: ListType;
}

export type UpdateListRequest = Partial<ListSettings>;

export interface AddListCardRequest {
  cardId: number;
  quantityReg?: number;
  quantityFoil?: number;
  printing?: ListPrinting;
  note?: string | null;
}

export interface SetListCardRequest {
  quantityReg?: number;
  quantityFoil?: number;
  doneReg?: number;
  doneFoil?: number;
  printing?: ListPrinting;
  note?: string | null;
  // Null takes the priority off.
  priority?: ListPriority | null;
  // Takes a finish our data says the card does not come in. Sent only after the owner has said
  // yes to "Enable Foil Quantity?" (or Non-Foil) in the Add Card to List dialog.
  allowAnyFinish?: boolean;
}

export interface ListEntryResult {
  listId: number;
  cardId: number;
  quantityReg: number;
  quantityFoil: number;
  doneReg: number;
  doneFoil: number;
  printing: ListPrinting;
  note: string | null;
  addedAt: string;
}

// One printing a card on a list can be pinned to.
export interface ListCardPrinting {
  cardId: number;
  setName: string | null;
  setCode: string | null;
  collectorNumber: string | null;
  canBeFoil: boolean;
  canBeNonFoil: boolean;
  priceReg: number | null;
  priceFoil: number | null;
  // Already on the list as a card of its own. Choosing it joins the two.
  onList: boolean;
  // Not gold-bordered and not oversized. "Any printing" means the cheapest of these.
  playable?: boolean;
}

export interface ChangeListCardPrintingResult {
  entry: ListEntryResult;
  joined: boolean;
}

export interface ListEntryChange {
  entry: ListEntryResult | null;
  created: boolean;
  removed: boolean;
}

export interface MassAddListCardsRequest {
  cardIds: number[];
  quantityReg: number;
  quantityFoil: number;
}

export interface MassAddListCardsResult {
  totalCardsProvided: number;
  added: number;
  updated: number;
  skipped: { notFound: number; cannotBeFoil: number; cannotBeNonFoil: number };
}

export interface GiftMarkResult {
  cardId: number;
  quantityReg: number;
  quantityFoil: number;
  boughtReg: number;
  boughtFoil: number;
}

// A card as a pasted line names it. A set code means that exact printing.
export interface NamedListCard {
  name: string;
  quantity: number;
  foil?: boolean;
  setCode?: string;
  collectorNumber?: string;
  // The printing picked for a line the API sent back as a choice.
  cardId?: number;
}

// A pasted line whose card was found but whose set code did not settle on one printing.
export interface NamedListCardChoice {
  label: string;
  name: string;
  quantity: number;
  foil: boolean;
  setCode: string;
  reason: 'set-not-found' | 'several';
  // Any printing of the card, to read its printings by.
  cardId: number;
  matchCardIds: number[];
}

export interface AddListCardsByNameResult {
  totalCardsProvided: number;
  added: number;
  updated: number;
  notFound: string[];
  choices: NamedListCardChoice[];
}

export interface CheckListCardsResult {
  totalCardsProvided: number;
  changed: number;
}

export interface RemoveListCardsResult {
  totalCardsProvided: number;
  removed: number;
}

export interface CopyListCardsResult {
  totalCardsProvided: number;
  added: number;
  updated: number;
  removed: number;
  notOnList: number;
}
