import { ParameterConfig, browseParameterSchema } from './parameterSchema';
import { BrowseSearchParams, ColorFilter, ReleaseDateFilter, StatFilters } from '@/types/browse';
import { PRICE_CURRENCY_KEY, statsPriceCurrency, withPriceCurrency } from '@/features/currency/priceFilterCurrency';

const schemaToReduxKeyMap: Record<string, string> = {
  cardName: 'name',
  oracleText: 'oracleText',
  artist: 'artist',
  oneResultPerCardName: 'oneResultPerCardName',
  setName: 'name',
  code: 'code',
  colors: 'colors',
  types: 'types',
  rarities: 'rarities',
  sets: 'sets',
  formatsLegal: 'formatsLegal',
  formatsLegalIncludeBanned: 'formatsLegalIncludeBanned',
  stats: 'stats',
  cardsSortBy: 'sortBy',
  cardsSortOrder: 'sortOrder',
  setsSortBy: 'sortBy',
  setsSortOrder: 'sortOrder',
  cardsPageSize: 'pageSize',
  setsPageSize: 'pageSize',
  page: 'currentPage',
  viewContentType: 'viewContentType',
  showSubsets: 'showSubsets',
  includeSubsetsInSets: 'includeSubsetsInSets',
  setCategories: 'setCategories',
  setTypes: 'setTypes',
  completionStatus: 'completionStatus',
  selectedGoalId: 'selectedGoalId',
  selectedLocationId: 'selectedLocationId',
  selectedListId: 'selectedListId',
  isReserved: 'isReserved',
  isFullArt: 'isFullArt',
};

export function parseUrlToState(
  searchParams: URLSearchParams,
  currentMode: 'cards' | 'sets',
): Partial<BrowseSearchParams> {
  const state: Partial<BrowseSearchParams> = {};

  Object.entries(browseParameterSchema).forEach(([schemaKey, config]) => {
    if (config.mode !== currentMode && config.mode !== 'both') return;

    const reduxKey = schemaToReduxKeyMap[schemaKey] || schemaKey;

    switch (config.type) {
      case 'string':
        parseStringParameter(state, reduxKey, searchParams, config);
        break;
      case 'number':
        parseNumberParameter(state, reduxKey, searchParams, config);
        break;
      case 'boolean':
        parseBooleanParameter(state, reduxKey, searchParams, config);
        break;
      case 'enum':
        parseEnumParameter(state, reduxKey, searchParams, config);
        break;
      case 'inclusionExclusion':
        parseInclusionExclusionParameter(state, reduxKey, searchParams, config);
        break;
      case 'colorFilter':
        parseColorFilterParameter(state, reduxKey, searchParams, config);
        break;
      case 'statFilter':
        parseStatFilterParameter(state, reduxKey, searchParams, config);
        break;
      case 'dateRange':
        parseDateRangeParameter(state, reduxKey, searchParams, config);
        break;
    }
  });

  return state;
}

const reduxToSchemaKeyMap: Record<string, string | [string, string]> = {
  name: ['cardName', 'setName'],
  oracleText: 'oracleText',
  artist: 'artist',
  oneResultPerCardName: 'oneResultPerCardName',
  code: 'code',
  colors: 'colors',
  types: 'types',
  rarities: 'rarities',
  sets: 'sets',
  formatsLegal: 'formatsLegal',
  formatsLegalIncludeBanned: 'formatsLegalIncludeBanned',
  stats: 'stats',
  sortBy: ['cardsSortBy', 'setsSortBy'],
  sortOrder: ['cardsSortOrder', 'setsSortOrder'],
  pageSize: ['cardsPageSize', 'setsPageSize'],
  currentPage: 'page',
  viewContentType: 'viewContentType',
  showSubsets: 'showSubsets',
  includeSubsetsInSets: 'includeSubsetsInSets',
  setCategories: 'setCategories',
  setTypes: 'setTypes',
  completionStatus: 'completionStatus',
  selectedGoalId: 'selectedGoalId',
  selectedLocationId: 'selectedLocationId',
  selectedListId: 'selectedListId',
  isReserved: 'isReserved',
  isFullArt: 'isFullArt',
};

// Sort by and order travel as a pair: a link with no sort uses the viewer's own saved sort, so
// half a sort (Artist without its order) would mix the sender's column with the viewer's order.
// Only a fully default sort is left out of the URL.
function isDefaultSort(state: Partial<BrowseSearchParams>, mode: 'cards' | 'sets'): boolean {
  const byConfig = browseParameterSchema[mode === 'cards' ? 'cardsSortBy' : 'setsSortBy'];
  const orderConfig = browseParameterSchema[mode === 'cards' ? 'cardsSortOrder' : 'setsSortOrder'];
  return (
    (state.sortBy === undefined || state.sortBy === byConfig.defaultValue) &&
    (state.sortOrder === undefined || state.sortOrder === orderConfig.defaultValue)
  );
}

export function convertStateToUrlParams(
  state: Partial<BrowseSearchParams>,
  currentMode: 'cards' | 'sets',
  isSetSpecificPage: boolean = false,
): URLSearchParams {
  const params = new URLSearchParams();
  const keepSortPair = !isDefaultSort(state, currentMode);

  // Note: contentType is now handled by useBrowseStateSync to avoid adding it on collection set pages
  Object.entries(state).forEach(([reduxKey, value]) => {
    if (value === undefined || value === null) return;
    if (reduxKey === 'viewMode') return;
    // Skip viewContentType as it's handled separately by useBrowseStateSync
    if (reduxKey === 'viewContentType') return;

    // Skip sets filter parameters on set-specific pages (where set is determined by URL slug)
    if (isSetSpecificPage && reduxKey === 'sets') return;

    const mappedKey = reduxToSchemaKeyMap[reduxKey] || reduxKey;

    let schemaKey: string;
    if (Array.isArray(mappedKey)) {
      schemaKey = currentMode === 'cards' ? mappedKey[0] : mappedKey[1];
    } else {
      schemaKey = mappedKey;
    }

    const config = browseParameterSchema[schemaKey];

    if (!config || (config.mode !== currentMode && config.mode !== 'both')) return;

    // Skip pagination parameters as they're now stored in localStorage
    const isPaginationParam = reduxKey === 'pageSize';
    if (isPaginationParam) return;
    const isSortParam = reduxKey === 'sortBy' || reduxKey === 'sortOrder';
    if (value === config.defaultValue && !(isSortParam && keepSortPair)) return;

    switch (config.type) {
      case 'string':
        addStringParameter(params, String(value), config, schemaKey);
        break;
      case 'number':
        addNumberParameter(params, Number(value), config, schemaKey);
        break;
      case 'boolean':
        addBooleanParameter(params, Boolean(value), config, schemaKey);
        break;
      case 'enum':
        addEnumParameter(params, String(value), config, schemaKey);
        break;
      case 'inclusionExclusion':
        if (typeof value === 'object' && 'include' in value && 'exclude' in value) {
          addInclusionExclusionParameter(params, value as { include: string[]; exclude: string[] }, config);
        }
        break;
      case 'colorFilter':
        if (typeof value === 'object' && 'colors' in value) {
          addColorFilterParameter(params, value as ColorFilter, config);
        }
        break;
      case 'statFilter':
        if (typeof value === 'object') {
          addStatFilterParameter(params, value as StatFilters, config);
        }
        break;
      case 'dateRange':
        if (typeof value === 'object') {
          addDateRangeParameter(params, value as ReleaseDateFilter, config);
        }
        break;
    }
  });

  return params;
}

function parseStringParameter(state: any, key: string, searchParams: URLSearchParams, config: ParameterConfig) {
  if (config.type !== 'string') return;

  const value = searchParams.get(config.urlParam || key);
  if (value) {
    state[key] = value;
  }
}

function parseNumberParameter(state: any, key: string, searchParams: URLSearchParams, config: ParameterConfig) {
  if (config.type !== 'number') return;

  const value = searchParams.get(config.urlParam || key);
  if (value) {
    const parsed = parseInt(value, 10);
    // A junk or zero page number falls back to page 1
    if (key === 'currentPage' && !(parsed >= 1)) return;
    state[key] = parsed;
  }
}

function parseBooleanParameter(state: any, key: string, searchParams: URLSearchParams, config: ParameterConfig) {
  if (config.type !== 'boolean') return;

  const value = searchParams.get(config.urlParam || key);
  if (value) {
    state[key] = value === 'true';
  }
}

function parseEnumParameter(state: any, key: string, searchParams: URLSearchParams, config: ParameterConfig) {
  if (config.type !== 'enum') return;

  const value = searchParams.get(config.urlParam || key);
  if (value && config.options.includes(value)) {
    state[key] = value;
  }
}

function parseInclusionExclusionParameter(
  state: any,
  key: string,
  searchParams: URLSearchParams,
  config: ParameterConfig,
) {
  if (config.type !== 'inclusionExclusion') return;

  const includeValue = searchParams.get(config.urlParams.include);
  const excludeValue = searchParams.get(config.urlParams.exclude);

  if (includeValue || excludeValue) {
    state[key] = {
      include: includeValue ? includeValue.split(config.separator) : [],
      exclude: excludeValue ? excludeValue.split(config.separator) : [],
    };
  }
}

function parseDateRangeParameter(state: any, key: string, searchParams: URLSearchParams, config: ParameterConfig) {
  if (config.type !== 'dateRange') return;

  const from = searchParams.get(config.urlParams.from);
  const to = searchParams.get(config.urlParams.to);

  if (from || to) {
    state[key] = { ...(from && { from }), ...(to && { to }) };
  }
}

function parseColorFilterParameter(state: any, key: string, searchParams: URLSearchParams, config: ParameterConfig) {
  if (config.type !== 'colorFilter') return;

  const colorsValue = searchParams.get(config.urlParams.colors);
  const matchTypeValue = searchParams.get(config.urlParams.matchType);
  const colorlessValue = searchParams.get(config.urlParams.colorless);

  if (colorsValue || colorlessValue === 'true') {
    state[key] = {
      colors: colorsValue ? colorsValue.split(',') : [],
      matchType: (matchTypeValue as 'exactly' | 'atLeast' | 'atMost') || 'exactly',
      includeColorless: colorlessValue === 'true',
    };
  }
}

function parseStatFilterParameter(state: any, key: string, searchParams: URLSearchParams, config: ParameterConfig) {
  if (config.type !== 'statFilter') return;

  const statsValue = searchParams.get(config.urlParam || key);

  if (statsValue) {
    const statFilters: StatFilters = {};

    // Format: "power=gte1|lte3,toughness=gte2"
    const statGroups = statsValue.split(config.separator);
    statGroups.forEach((group) => {
      const [attribute, conditions] = group.split('=');
      if (attribute && conditions) {
        statFilters[attribute] = conditions.split('|');
      }
    });

    // The currency the price amounts were typed in. One the site does not have is dropped,
    // and so is one with no price amount beside it.
    const filters =
      PRICE_CURRENCY_KEY in statFilters
        ? withPriceCurrency(statFilters, statsPriceCurrency(statFilters))
        : statFilters;

    if (Object.keys(filters).length > 0) {
      state[key] = filters;
    }
  }
}

function addStringParameter(params: URLSearchParams, value: string, config: ParameterConfig, key: string) {
  if (config.type !== 'string') return;

  if (value && value !== '') {
    const paramName = config.urlParam || key;
    params.set(paramName, value);
  }
}

function addNumberParameter(params: URLSearchParams, value: number, config: ParameterConfig, key: string) {
  if (config.type !== 'number') return;

  if (value !== undefined && value !== null) {
    // Skip pagination params (cardsPageSize, setsPageSize) as they're now in localStorage
    const isPaginationParam = key === 'cardsPageSize' || key === 'setsPageSize';
    if (!isPaginationParam && value !== config.defaultValue) {
      params.set(config.urlParam || key, value.toString());
    }
  }
}

function addBooleanParameter(params: URLSearchParams, value: boolean, config: ParameterConfig, key: string) {
  if (config.type !== 'boolean') return;

  if (value !== undefined && value !== null) {
    params.set(config.urlParam || key, value.toString());
  }
}

function addEnumParameter(params: URLSearchParams, value: string, config: ParameterConfig, key: string) {
  if (config.type !== 'enum') return;

  if (value) {
    params.set(config.urlParam || key, value);
  }
}

function addInclusionExclusionParameter(
  params: URLSearchParams,
  value: { include: string[]; exclude: string[] },
  config: ParameterConfig,
) {
  if (config.type !== 'inclusionExclusion') return;

  if (value.include && value.include.length > 0) {
    params.set(config.urlParams.include, value.include.join(config.separator));
  }

  if (value.exclude && value.exclude.length > 0) {
    params.set(config.urlParams.exclude, value.exclude.join(config.separator));
  }
}

function addDateRangeParameter(params: URLSearchParams, value: ReleaseDateFilter, config: ParameterConfig) {
  if (config.type !== 'dateRange') return;

  if (value.from) {
    params.set(config.urlParams.from, value.from);
  }

  if (value.to) {
    params.set(config.urlParams.to, value.to);
  }
}

function addColorFilterParameter(params: URLSearchParams, value: ColorFilter, config: ParameterConfig) {
  if (config.type !== 'colorFilter') return;

  if (value.colors && value.colors.length > 0) {
    params.set(config.urlParams.colors, value.colors.join(','));
    params.set(config.urlParams.matchType, value.matchType);
  }

  if (value.includeColorless) {
    params.set(config.urlParams.colorless, 'true');
  }
}

function addStatFilterParameter(params: URLSearchParams, value: StatFilters, config: ParameterConfig) {
  if (config.type !== 'statFilter') return;

  const hasConditions = Object.values(value).some((conditions) => conditions && conditions.length > 0);

  if (hasConditions) {
    // Format each stat group as: attribute=condition1|condition2
    const statParams = Object.entries(value)
      .filter(([_, conditions]) => conditions && conditions.length > 0)
      .map(([attribute, conditions]) => `${attribute}=${conditions.join('|')}`);

    if (statParams.length > 0) {
      params.set(config.urlParam || '', statParams.join(config.separator));
    }
  }
}
