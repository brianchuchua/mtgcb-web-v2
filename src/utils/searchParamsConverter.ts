import { CardApiParams, SetApiParams } from '@/api/browse/types';
import { BrowseSearchParams, ColorFilter, ColorMatchType } from '@/types/browse';
import { PRICE_CURRENCY_KEY, hasPriceStat, statsPriceCurrency } from '@/features/currency/priceFilterCurrency';
import { BASE_CURRENCY } from '@/utils/money';

/**
 * Converts browser/Redux search parameters to API parameters
 * This utility extracts the logic for converting the search params format to API format
 */
export const buildApiParamsFromSearchParams = (
  searchParams: BrowseSearchParams,
  contentType: 'cards' | 'sets' = 'cards',
): Partial<CardApiParams | SetApiParams> => {
  const apiParams: Partial<CardApiParams & SetApiParams> = {};

  // Add common parameters for both cards and sets
  if (searchParams.name) {
    apiParams.name = searchParams.name;
  }

  // Add set code for sets
  if (contentType === 'sets' && searchParams.code) {
    apiParams.code = searchParams.code;
  }

  // Add sorting parameters - map UI fields to numeric backend fields for proper sorting
  if (searchParams.sortBy) {
    // Map collector number fields to their numeric equivalents for proper sorting
    // The UI displays these as strings, but the backend has numeric versions for sorting
    const sortFieldMap: Record<string, string> = {
      collectorNumber: 'collectorNumberNumeric',
      mtgcbCollectorNumber: 'mtgcbCollectorNumberNumeric',
    };

    apiParams.sortBy = sortFieldMap[searchParams.sortBy] || searchParams.sortBy;
  }

  if (searchParams.sortOrder) {
    apiParams.sortDirection = searchParams.sortOrder;
  }

  // Add card-specific parameters
  if (contentType === 'cards') {
    // Add oracle text filter
    if (searchParams.oracleText) {
      apiParams.oracleText = searchParams.oracleText;
    }

    // Add artist filter
    if (searchParams.artist) {
      apiParams.artist = searchParams.artist;
    }

    // Add oneResultPerCardName parameter
    if (searchParams.oneResultPerCardName) {
      apiParams.oneResultPerCardName = searchParams.oneResultPerCardName;
    }

    // Add includeBadDataOnly parameter
    if (searchParams.includeBadDataOnly) {
      apiParams.includeBadDataOnly = searchParams.includeBadDataOnly;
    }

    // Add isReserved parameter
    if (searchParams.isReserved !== undefined) {
      apiParams.isReserved = searchParams.isReserved;
    }

    // Add isFullArt parameter
    if (searchParams.isFullArt !== undefined) {
      apiParams.isFullArt = searchParams.isFullArt;
    }

    // Colour and colour identity share a shape and differ only in the column they match.
    const colorCondition = toColorCondition(searchParams.colors);
    if (colorCondition) {
      apiParams.colors_array = colorCondition;
    }

    const colorIdentityCondition = toColorCondition(searchParams.colorIdentity);
    if (colorIdentityCondition) {
      apiParams.color_identities_array = colorIdentityCondition;
    }

    // Add type filtering
    if (searchParams.types) {
      const includeTypes = searchParams.types.include;
      const excludeTypes = searchParams.types.exclude;

      if (includeTypes.length > 0 || excludeTypes.length > 0) {
        apiParams.type = {
          ...(includeTypes.length > 0 && { AND: includeTypes }),
          ...(excludeTypes.length > 0 && { NOT: excludeTypes }),
        };
      }
    }

    // Add layout filtering - using OR for includes (since a card can only have one layout)
    if (searchParams.layouts) {
      const includeLayouts = searchParams.layouts.include;
      const excludeLayouts = searchParams.layouts.exclude;

      if (includeLayouts.length > 0 || excludeLayouts.length > 0) {
        apiParams.layout = {
          ...(includeLayouts.length > 0 && { OR: includeLayouts }),
          ...(excludeLayouts.length > 0 && { NOT: excludeLayouts }),
        };
      }
    }

    // Border colour and frame effect filtering. Both use OR for includes: a card has
    // exactly one border colour, and matching any one selected frame effect is what
    // users expect from a multi-select.
    if (searchParams.borderColors) {
      const { include, exclude } = searchParams.borderColors;

      if (include.length > 0 || exclude.length > 0) {
        apiParams.borderColor = {
          ...(include.length > 0 && { OR: include }),
          ...(exclude.length > 0 && { NOT: exclude }),
        };
      }
    }

    if (searchParams.frameStyles) {
      const { include, exclude } = searchParams.frameStyles;

      if (include.length > 0 || exclude.length > 0) {
        apiParams.frameStyle = {
          ...(include.length > 0 && { OR: include }),
          ...(exclude.length > 0 && { NOT: exclude }),
        };
      }
    }

    if (searchParams.frameEffects) {
      const { include, exclude } = searchParams.frameEffects;

      if (include.length > 0 || exclude.length > 0) {
        apiParams.frameEffects = {
          ...(include.length > 0 && { OR: include }),
          ...(exclude.length > 0 && { NOT: exclude }),
        };
      }
    }

    // Release date window. The API reads a bare year or month as the whole year
    // or month, so `>=2019` starts at Jan 1 and `<=2019` runs through Dec 31 —
    // which is what an inclusive "from"/"to" pair should mean at any precision.
    if (searchParams.releaseDate) {
      const { from, to } = searchParams.releaseDate;
      const bounds = [...(from ? [`>=${from}`] : []), ...(to ? [`<=${to}`] : [])];

      if (bounds.length > 0) {
        apiParams.releasedAt = bounds.length === 1 ? bounds[0] : { AND: bounds };
      }
    }

    // Add rarity filtering - using OR for includes (since a card can only have one rarity)
    if (searchParams.rarities) {
      const includeRarities = searchParams.rarities.include;
      const excludeRarities = searchParams.rarities.exclude;

      if (includeRarities.length > 0 || excludeRarities.length > 0) {
        // Handle includes with OR logic (card has any of the selected rarities)
        if (includeRarities.length > 0) {
          apiParams.rarityNumeric = {
            OR: includeRarities.map((value) => `=${value}`),
          };
        }

        // Handle excludes with AND logic (card has none of the excluded rarities)
        if (excludeRarities.length > 0) {
          if (!apiParams.rarityNumeric) {
            apiParams.rarityNumeric = {};
          }

          apiParams.rarityNumeric.AND = excludeRarities.map((value) => `!=${value}`);
        }
      }
    }

    // Add format legality filtering
    // Frontend model: include[] (OR) and exclude[] (NOT) arrays from AutocompleteWithNegation
    // API model: legalIn or formatRelevantIn: { OR?, NOT? }
    //   - OR means "in any of these formats", NOT means "not in any of these"
    //   - `legalIn` is the default (playable: legal + restricted)
    //   - `formatRelevantIn` kicks in when the "Include banned cards" toggle is on —
    //     broader pool that also counts banned cards as part of the format
    // AND (strict intersection) isn't exposed in the default UI; power users can edit goal JSON directly
    if (searchParams.formatsLegal) {
      const includeFormats = searchParams.formatsLegal.include;
      const excludeFormats = searchParams.formatsLegal.exclude;

      if (includeFormats.length > 0 || excludeFormats.length > 0) {
        const filter: { OR?: string[]; NOT?: string[] } = {};

        if (includeFormats.length > 0) {
          filter.OR = includeFormats;
        }

        if (excludeFormats.length > 0) {
          filter.NOT = excludeFormats;
        }

        if (searchParams.formatsLegalIncludeBanned) {
          apiParams.formatRelevantIn = filter;
        } else {
          apiParams.legalIn = filter;
        }
      }
    }

    // Add set filtering - using OR for includes (since a card can only belong to one set)
    if (searchParams.sets) {
      const includeSets = searchParams.sets.include;
      const excludeSets = searchParams.sets.exclude;

      if (includeSets.length > 0 || excludeSets.length > 0) {
        if (includeSets.length > 0) {
          // For numeric IDs, use direct values in an OR array
          apiParams.setId = {
            OR: includeSets,
          };
        }

        if (excludeSets.length > 0) {
          if (!apiParams.setId) {
            apiParams.setId = {};
          }

          // For exclusions, use direct values in an AND array with != operator
          apiParams.setId.AND = excludeSets.map((value) => `!=${value}`);
        }
      }
    }

    // Add stat filtering - apply directly to the numeric fields
    if (searchParams.stats) {
      // Quantity filter attributes that should use OR logic for multi-select
      const QUANTITY_ATTRIBUTES = ['quantityAll', 'quantityReg', 'quantityFoil'];

      if (hasPriceStat(searchParams.stats) && statsPriceCurrency(searchParams.stats) !== BASE_CURRENCY) {
        apiParams.priceCurrency = statsPriceCurrency(searchParams.stats);
      }

      Object.entries(searchParams.stats).forEach(([attribute, conditions]) => {
        if (attribute === PRICE_CURRENCY_KEY) return;
        if (conditions.length > 0) {
          // Map URL operators to API operators
          const OPERATOR_MAP: Record<string, string> = {
            gte: '>=',
            gt: '>',
            lte: '<=',
            lt: '<',
            eq: '=',
            not: '!=',
          };

          // Filter out empty values and transform the valid ones
          const transformedConditions = conditions
            .filter((cond) => {
              // Check if condition has a value
              for (const urlOp of Object.keys(OPERATOR_MAP)) {
                if (cond.startsWith(urlOp)) {
                  const value = cond.slice(urlOp.length);
                  return value.trim() !== ''; // Skip empty values
                }
              }
              return false;
            })
            .map((cond) => {
              // Extract operator and value
              for (const [urlOp, apiOp] of Object.entries(OPERATOR_MAP)) {
                if (cond.startsWith(urlOp)) {
                  const value = cond.slice(urlOp.length);
                  return `${apiOp}${value}`;
                }
              }
              return cond;
            });

          // Only add field if there are actual conditions after filtering
          if (transformedConditions.length > 0) {
            // Use OR for quantity attributes (multi-select), AND for other stats (range queries)
            const isQuantityAttribute = QUANTITY_ATTRIBUTES.includes(attribute);
            apiParams[attribute] = isQuantityAttribute ? { OR: transformedConditions } : { AND: transformedConditions };
          }
        }
      });
    }
  }

  // Add set-specific parameters
  if (contentType === 'sets') {
    // Add set category filtering
    if (searchParams.setCategories) {
      const includeCategories = searchParams.setCategories.include;
      const excludeCategories = searchParams.setCategories.exclude;

      // Build the filter object
      const categoryFilter: any = {};

      // Handle inclusions with OR
      if (includeCategories.length > 0) {
        categoryFilter.OR = includeCategories.map((value) => `"${value}"`);
      }

      // Handle exclusions with NOT
      if (excludeCategories.length > 0) {
        categoryFilter.NOT = excludeCategories.map((value) => `"${value}"`);
      }

      // Only set the filter if we have either inclusions or exclusions
      if (Object.keys(categoryFilter).length > 0) {
        apiParams.category = categoryFilter;
      }
    }

    // Add set type filtering
    if (searchParams.setTypes) {
      const includeTypes = searchParams.setTypes.include;
      const excludeTypes = searchParams.setTypes.exclude;

      // Build the filter object
      const typeFilter: any = {};

      // Handle inclusions with OR
      if (includeTypes.length > 0) {
        typeFilter.OR = includeTypes.map((value) => `"${value}"`);
      }

      // Handle exclusions with NOT
      if (excludeTypes.length > 0) {
        typeFilter.NOT = excludeTypes.map((value) => `"${value}"`);
      }

      // Only set the filter if we have either inclusions or exclusions
      if (Object.keys(typeFilter).length > 0) {
        apiParams.setType = typeFilter;
      }
    }

    // A set counts as a subset if it has a parent OR belongs to a subset group.
    // Both are needed: Secret Lair drops carry only subsetGroupId, so filtering
    // on parentSetId alone leaves them in the list.
    if (searchParams.showSubsets === false) {
      apiParams.parentSetId = null;
      apiParams.subsetGroupId = null;
    }

    // Add completion status for collections
    if (searchParams.completionStatus) {
      const includeStatuses = searchParams.completionStatus.include;
      const excludeStatuses = searchParams.completionStatus.exclude;

      if (includeStatuses.length > 0 || excludeStatuses.length > 0) {
        const statusFilter: any = {};

        if (includeStatuses.length > 0) {
          statusFilter.OR = includeStatuses;
        }

        if (excludeStatuses.length > 0) {
          statusFilter.NOT = excludeStatuses;
        }

        apiParams.completionStatus = statusFilter;
      }
    }
  }

  return apiParams;
};

const COLOR_MATCH_TYPES: ColorMatchType[] = ['exactly', 'atLeast', 'atMost'];

/**
 * Colorless is "exactly no colours". An empty selection, or a match type that is
 * not one of the three the API knows, adds no condition.
 */
const toColorCondition = (filter: ColorFilter | undefined): CardApiParams['colors_array'] | undefined => {
  if (!filter) return undefined;
  if (filter.includeColorless) return { exactly: [] };
  if (!filter.colors || filter.colors.length === 0) return undefined;
  if (!COLOR_MATCH_TYPES.includes(filter.matchType)) return undefined;

  return { [filter.matchType]: filter.colors };
};
