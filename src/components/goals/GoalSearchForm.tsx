import {
  Add as AddIcon,
  FilterList as FilterListIcon,
  InfoOutlined as InfoOutlinedIcon,
  Remove as RemoveIcon,
  Search as SearchIcon,
} from '@mui/icons-material';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Popover,
  Select,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useGetSetTypesQuery } from '@/api/browse/browseApi';
import { CardApiParams } from '@/api/browse/types';
import { useGetCardLayoutsQuery, useGetCardTreatmentsQuery, useGetCardTypesQuery } from '@/api/cards/cardsApi';
import { useGetAllSetsQuery } from '@/api/sets/setsApi';
import CardSelector, { CardFilter } from '@/components/goals/CardSelector';
import AutocompleteWithNegation from '@/components/ui/AutocompleteWithNegation';
import { Notice, noticeActionSx } from '@/components/ui/Notice';
import OutlinedBox from '@/components/ui/OutlinedBox';
import ColorFilterBox from '@/features/browse/ColorFilterBox';
import { FORMAT_LEGALITY_OPTIONS } from '@/features/browse/formatLegalityConstants';
import {
  RELEASE_DATE_FROM_PLACEHOLDER,
  RELEASE_DATE_TO_PLACEHOLDER,
  isUsableReleaseBound,
} from '@/features/browse/releaseDateBounds';
import {
  formatBorderColorName,
  formatFrameEffectName,
  formatFrameStyleName,
} from '@/features/browse/treatmentLabels';
import { ColorFilter, ColorMatchType } from '@/types/browse';
import { SEARCH_TEXT_MAX_LENGTH } from '@/utils/validationLimits';
import { priceAmountsNote } from '@/features/currency/currencyText';
import {
  conditionsPriceCurrency,
  currencyForAmounts,
  hasPriceCondition,
  isPriceAttribute,
  shouldNameCurrency,
} from '@/features/currency/priceFilterCurrency';
import { useShownCurrency } from '@/hooks/useMoney';
import { BASE_CURRENCY } from '@/utils/money';

interface GoalSearchFormProps {
  searchConditions: Omit<CardApiParams, 'limit' | 'offset' | 'sortBy' | 'sortDirection'>;
  onChange: (conditions: Omit<CardApiParams, 'limit' | 'offset' | 'sortBy' | 'sortDirection'>) => void;
  onePrintingPerPureName: boolean;
  onOnePrintingPerPureNameChange: (value: boolean) => void;
  includeSetsOutsideGoal?: boolean;
  onIncludeSetsOutsideGoalChange?: (value: boolean) => void;
}

interface SimpleOption {
  value: string;
  label: string;
}

interface AutocompleteOption {
  category: string;
  label: string;
  value: string;
  exclude: boolean;
}

interface ColorState {
  colors: string[];
  matchType: ColorMatchType;
  includeColorless: boolean;
}

interface StatCondition {
  attribute: string;
  operator: string;
  value: string;
}

const RARITY_OPTIONS: SimpleOption[] = [
  { value: '2', label: 'Common' },
  { value: '3', label: 'Uncommon' },
  { value: '4', label: 'Rare' },
  { value: '5', label: 'Mythic' },
  { value: '6', label: 'Special' },
];

const SET_CATEGORY_OPTIONS: SimpleOption[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'sealed', label: 'Sealed' },
  { value: 'special', label: 'Special' },
];

const STAT_ATTRIBUTES = [
  { value: 'convertedManaCost', label: 'Mana Value' },
  { value: 'powerNumeric', label: 'Power' },
  { value: 'toughnessNumeric', label: 'Toughness' },
  { value: 'loyaltyNumeric', label: 'Loyalty' },
  { value: 'market', label: 'Market Price' },
  { value: 'low', label: 'Low Price' },
  { value: 'average', label: 'Average Price' },
  { value: 'high', label: 'High Price' },
  { value: 'foil', label: 'Foil Price' },
];

const STAT_OPERATORS = [
  { value: '>=', label: '>=' },
  { value: '>', label: '>' },
  { value: '=', label: '=' },
  { value: '<=', label: '<=' },
  { value: '<', label: '<' },
  { value: '!=', label: '≠' },
];

export function GoalSearchForm({
  searchConditions,
  onChange,
  onePrintingPerPureName,
  onOnePrintingPerPureNameChange,
  includeSetsOutsideGoal,
  onIncludeSetsOutsideGoalChange,
}: GoalSearchFormProps) {
  // Initialize state from searchConditions
  const [isInitialized, setIsInitialized] = useState(false);
  const [isColorInitialized, setIsColorInitialized] = useState(false);
  const [oracleInfoAnchorEl, setOracleInfoAnchorEl] = useState<HTMLElement | null>(null);
  const [reservedListInfoAnchorEl, setReservedListInfoAnchorEl] = useState<HTMLElement | null>(null);
  const [fullArtInfoAnchorEl, setFullArtInfoAnchorEl] = useState<HTMLElement | null>(null);
  const [printingScopePromptOpen, setPrintingScopePromptOpen] = useState(false);
  const [printingsInfoAnchorEl, setPrintingsInfoAnchorEl] = useState<HTMLElement | null>(null);

  // Local states for all search fields
  const [name, setName] = useState(searchConditions.name || '');
  const [oracleText, setOracleText] = useState(searchConditions.oracleText || '');
  const [artist, setArtist] = useState(searchConditions.artist || '');

  // Color state
  const [colorState, setColorState] = useState<ColorState>(() => toColorState(searchConditions.colors_array));
  const [colorIdentityState, setColorIdentityState] = useState<ColorState>(() =>
    toColorState(searchConditions.color_identities_array),
  );
  const [isColorIdentityInitialized, setIsColorIdentityInitialized] = useState(false);

  // Type state - using AutocompleteOption for AutocompleteWithNegation
  const [cardTypeOptions, setCardTypeOptions] = useState<AutocompleteOption[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<AutocompleteOption[]>([]);

  // Layout state
  const [layoutOptions, setLayoutOptions] = useState<AutocompleteOption[]>([]);
  const [selectedLayouts, setSelectedLayouts] = useState<AutocompleteOption[]>([]);
  const [borderColorOptions, setBorderColorOptions] = useState<AutocompleteOption[]>([]);
  const [selectedBorderColors, setSelectedBorderColors] = useState<AutocompleteOption[]>([]);
  const [frameStyleOptions, setFrameStyleOptions] = useState<AutocompleteOption[]>([]);
  const [selectedFrameStyles, setSelectedFrameStyles] = useState<AutocompleteOption[]>([]);
  const [frameEffectOptions, setFrameEffectOptions] = useState<AutocompleteOption[]>([]);
  const [selectedFrameEffects, setSelectedFrameEffects] = useState<AutocompleteOption[]>([]);

  // Rarity state
  const [selectedRarities, setSelectedRarities] = useState<AutocompleteOption[]>([]);

  // Format legality state
  const [selectedLegalIn, setSelectedLegalIn] = useState<AutocompleteOption[]>([]);
  // When true, the goal uses the broader `formatRelevantIn` column (legal+restricted+banned)
  // instead of `legalIn` (legal+restricted). For "collect every card printed for Modern"
  // goals where banned cards still count as part of the format.
  const [includeBannedFormats, setIncludeBannedFormats] = useState(false);

  // Set state
  const [setOptions, setSetOptions] = useState<AutocompleteOption[]>([]);
  const [selectedSets, setSelectedSets] = useState<AutocompleteOption[]>([]);

  // Set type and category state
  const [setTypeOptions, setSetTypeOptions] = useState<AutocompleteOption[]>([]);
  const [selectedSetTypes, setSelectedSetTypes] = useState<AutocompleteOption[]>([]);
  const [selectedSetCategories, setSelectedSetCategories] = useState<AutocompleteOption[]>([]);

  // Stat conditions
  const [statConditions, setStatConditions] = useState<StatCondition[]>([]);
  // A goal's price rules keep the currency they were typed in. Null while there are none.
  const shownCurrency = useShownCurrency();
  const [ruleCurrency, setRuleCurrency] = useState<string | null>(null);

  // Card filter state
  const [cardFilter, setCardFilter] = useState<CardFilter>({ include: [], exclude: [] });

  // Reserved list state
  const [isReserved, setIsReserved] = useState<boolean | undefined>(searchConditions.isReserved);

  // Full art state
  const [isFullArt, setIsFullArt] = useState<boolean | undefined>(searchConditions.isFullArt);

  // Release date state. Held as the two bounds the user typed rather than as the
  // API's comparison tokens, so the inputs round-trip exactly what was saved.
  const [releasedFrom, setReleasedFrom] = useState('');
  const [releasedTo, setReleasedTo] = useState('');

  // Fetch data for dropdowns
  const { data: cardTypesData } = useGetCardTypesQuery();
  const { data: cardLayoutsData } = useGetCardLayoutsQuery();
  const { data: cardTreatmentsData } = useGetCardTreatmentsQuery();
  const { data: setTypesData } = useGetSetTypesQuery();

  // Helper to format layout names for display
  const formatLayoutName = (layout: string): string => {
    return layout
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  // Helper to convert simple options to autocomplete options
  const toAutocompleteOptions = (
    options: SimpleOption[],
    category: string,
    excludeList: string[] = [],
  ): AutocompleteOption[] => {
    return options.map((opt) => ({
      category,
      label: opt.label,
      value: opt.value,
      exclude: excludeList.includes(opt.value),
    }));
  };

  // Use RTK Query hook for sets data
  const { data: setsResponse } = useGetAllSetsQuery();

  // Process sets data when it arrives
  useEffect(() => {
    if (setsResponse?.data?.sets) {
      // Sort sets by releasedAt in descending order (newest first)
      const sortedSets = [...setsResponse.data.sets].sort((a: any, b: any) => {
        return new Date(b.releasedAt).getTime() - new Date(a.releasedAt).getTime();
      });
      const options = sortedSets.map((set: any) => ({
        category: 'Sets',
        label: `${set.name} (${set.code})`,
        value: set.id.toString(),
        exclude: false,
      }));
      setSetOptions(options);
    }
  }, [setsResponse]);

  // Process set types data when it arrives
  useEffect(() => {
    if (setTypesData?.data) {
      const options = setTypesData.data.map((type) => ({
        category: 'Set Types',
        label: type.label,
        value: type.value,
        exclude: false,
      }));
      setSetTypeOptions(options);
    }
  }, [setTypesData]);

  // Initialize selected types when cardTypeOptions are loaded
  useEffect(() => {
    if (!isInitialized && searchConditions.type && cardTypeOptions.length > 0) {
      const selected: AutocompleteOption[] = [];

      searchConditions.type.AND?.forEach((type: string) => {
        const option = cardTypeOptions.find((opt) => opt.value === type);
        if (option) {
          selected.push({ ...option, exclude: false });
        }
      });

      searchConditions.type.NOT?.forEach((type: string) => {
        const option = cardTypeOptions.find((opt) => opt.value === type);
        if (option) {
          selected.push({ ...option, exclude: true });
        }
      });

      setSelectedTypes(selected);
    }
  }, [isInitialized, searchConditions.type, cardTypeOptions]);

  // Initialize selected layouts when layoutOptions are loaded
  useEffect(() => {
    if (!isInitialized && searchConditions.layout && layoutOptions.length > 0) {
      const selected: AutocompleteOption[] = [];

      searchConditions.layout.OR?.forEach((layout: string) => {
        const option = layoutOptions.find((opt) => opt.value === layout);
        if (option) {
          selected.push({ ...option, exclude: false });
        }
      });

      searchConditions.layout.NOT?.forEach((layout: string) => {
        const option = layoutOptions.find((opt) => opt.value === layout);
        if (option) {
          selected.push({ ...option, exclude: true });
        }
      });

      setSelectedLayouts(selected);
    }
  }, [isInitialized, searchConditions.layout, layoutOptions]);

  /**
   * Rebuilds the selected treatments from a saved goal.
   *
   * A token can outlive the vocabulary: the options come from `/cards/treatments`,
   * which derives them from the data, so a treatment that no longer matches any
   * card disappears from the list while saved goals still reference it. Falling
   * back to an option built from the raw value keeps the criterion visible and,
   * more importantly, keeps it in the goal — dropping it here would silently
   * rewrite the goal the moment the user pressed save.
   */
  const hydrateTreatment = (
    condition: { OR?: string[]; NOT?: string[] } | undefined,
    options: AutocompleteOption[],
    toFallback: (value: string) => AutocompleteOption,
  ): AutocompleteOption[] => {
    if (!condition) return [];

    const resolve = (value: string, exclude: boolean): AutocompleteOption => {
      const option = options.find((opt) => opt.value === value);
      return { ...(option ?? toFallback(value)), exclude };
    };

    return [
      ...(condition.OR ?? []).map((value) => resolve(value, false)),
      ...(condition.NOT ?? []).map((value) => resolve(value, true)),
    ];
  };

  useEffect(() => {
    if (!isInitialized && searchConditions.borderColor && borderColorOptions.length > 0) {
      setSelectedBorderColors(
        hydrateTreatment(searchConditions.borderColor, borderColorOptions, (value) => ({
          category: 'Borders',
          label: formatBorderColorName(value.replace(/"/g, '')),
          value,
          exclude: false,
        })),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInitialized, searchConditions.borderColor, borderColorOptions]);

  useEffect(() => {
    if (!isInitialized && searchConditions.frameStyle && frameStyleOptions.length > 0) {
      setSelectedFrameStyles(
        hydrateTreatment(searchConditions.frameStyle, frameStyleOptions, (value) => ({
          category: 'Frames',
          label: formatFrameStyleName(value.replace(/"/g, '')),
          value,
          exclude: false,
        })),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInitialized, searchConditions.frameStyle, frameStyleOptions]);

  /**
   * Saved goals carry the API's comparison tokens, so the bounds are read back
   * out of them. Anything the form cannot express — an OR of dates, a `!=` — is
   * left alone rather than half-loaded into the two boxes.
   */
  useEffect(() => {
    if (isInitialized || !searchConditions.releasedAt) return;

    const releasedAt = searchConditions.releasedAt;
    const tokens =
      typeof releasedAt === 'string' ? [releasedAt] : [...(releasedAt.AND || []), ...(releasedAt.OR || [])];

    setReleasedFrom(tokens.find((token) => token.startsWith('>='))?.slice(2) ?? '');
    setReleasedTo(tokens.find((token) => token.startsWith('<='))?.slice(2) ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInitialized, searchConditions.releasedAt]);

  useEffect(() => {
    if (!isInitialized && searchConditions.frameEffects && frameEffectOptions.length > 0) {
      setSelectedFrameEffects(
        hydrateTreatment(searchConditions.frameEffects, frameEffectOptions, (value) => ({
          category: 'Frame Effects',
          label: formatFrameEffectName(value.replace(/"/g, '')),
          value,
          exclude: false,
        })),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInitialized, searchConditions.frameEffects, frameEffectOptions]);

  // Parse initial rarity conditions (only once)
  useEffect(() => {
    if (!isInitialized && searchConditions.rarityNumeric) {
      const selected: AutocompleteOption[] = [];
      const rarityAutocompleteOptions = toAutocompleteOptions(RARITY_OPTIONS, 'Rarities');

      searchConditions.rarityNumeric.OR?.forEach((r: string) => {
        if (r.startsWith('=')) {
          const value = r.substring(1);
          const option = rarityAutocompleteOptions.find((opt) => opt.value === value);
          if (option) {
            selected.push({ ...option, exclude: false });
          }
        }
      });

      searchConditions.rarityNumeric.AND?.forEach((r: string) => {
        if (r.startsWith('!=')) {
          const value = r.substring(2);
          const option = rarityAutocompleteOptions.find((opt) => opt.value === value);
          if (option) {
            selected.push({ ...option, exclude: true });
          }
        }
      });

      setSelectedRarities(selected);
    }
  }, [isInitialized, searchConditions.rarityNumeric]);

  // Parse initial format legality conditions (only once). The goal may use either `legalIn`
  // (playable) or `formatRelevantIn` (broader pool including banned) — whichever is present
  // sets both the selected-formats state and the include-banned toggle.
  useEffect(() => {
    if (isInitialized) return;
    const source = searchConditions.legalIn || searchConditions.formatRelevantIn;
    if (!source) return;

    const selected: AutocompleteOption[] = [];
    const formatAutocompleteOptions = toAutocompleteOptions(
      FORMAT_LEGALITY_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
      'Formats',
    );

    source.OR?.forEach((f: string) => {
      const option = formatAutocompleteOptions.find((opt) => opt.value === f);
      if (option) {
        selected.push({ ...option, exclude: false });
      }
    });

    source.NOT?.forEach((f: string) => {
      const option = formatAutocompleteOptions.find((opt) => opt.value === f);
      if (option) {
        selected.push({ ...option, exclude: true });
      }
    });

    setSelectedLegalIn(selected);
    setIncludeBannedFormats(!!searchConditions.formatRelevantIn);
  }, [isInitialized, searchConditions.legalIn, searchConditions.formatRelevantIn]);

  // Parse initial set conditions (only once when sets are loaded)
  useEffect(() => {
    if (!isInitialized && searchConditions.setId && setOptions.length > 0) {
      const selected: AutocompleteOption[] = [];

      searchConditions.setId.OR?.forEach((id: string) => {
        const option = setOptions.find((opt) => opt.value === id);
        if (option) {
          selected.push({ ...option, exclude: false });
        }
      });

      searchConditions.setId.AND?.forEach((id: string) => {
        if (id.startsWith('!=')) {
          const value = id.substring(2);
          const option = setOptions.find((opt) => opt.value === value);
          if (option) {
            selected.push({ ...option, exclude: true });
          }
        }
      });

      setSelectedSets(selected);
    }
  }, [isInitialized, searchConditions.setId, setOptions]);

  // Parse initial set type conditions (only once when set types are loaded)
  useEffect(() => {
    if (!isInitialized && searchConditions.setType && setTypeOptions.length > 0) {
      const selected: AutocompleteOption[] = [];

      // Handle string, array, or complex conditions
      if (typeof searchConditions.setType === 'string') {
        const option = setTypeOptions.find((opt) => opt.value === searchConditions.setType);
        if (option) {
          selected.push({ ...option, exclude: false });
        }
      } else if (Array.isArray(searchConditions.setType)) {
        searchConditions.setType.forEach((type: string) => {
          const option = setTypeOptions.find((opt) => opt.value === type);
          if (option) {
            selected.push({ ...option, exclude: false });
          }
        });
      } else if (searchConditions.setType?.OR) {
        searchConditions.setType.OR.forEach((type: string) => {
          const option = setTypeOptions.find((opt) => opt.value === type);
          if (option) {
            selected.push({ ...option, exclude: false });
          }
        });
      } else if (searchConditions.setType?.NOT) {
        searchConditions.setType.NOT.forEach((type: string) => {
          const option = setTypeOptions.find((opt) => opt.value === type);
          if (option) {
            selected.push({ ...option, exclude: true });
          }
        });
      }

      setSelectedSetTypes(selected);
    }
  }, [isInitialized, searchConditions.setType, setTypeOptions]);

  // Parse initial set category conditions (only once)
  useEffect(() => {
    if (!isInitialized && searchConditions.setCategory) {
      const selected: AutocompleteOption[] = [];
      const categoryAutocompleteOptions = toAutocompleteOptions(SET_CATEGORY_OPTIONS, 'Set Categories');

      // Handle string, array, or complex conditions
      if (typeof searchConditions.setCategory === 'string') {
        const option = categoryAutocompleteOptions.find((opt) => opt.value === searchConditions.setCategory);
        if (option) {
          selected.push({ ...option, exclude: false });
        }
      } else if (Array.isArray(searchConditions.setCategory)) {
        searchConditions.setCategory.forEach((category: string) => {
          const option = categoryAutocompleteOptions.find((opt) => opt.value === category);
          if (option) {
            selected.push({ ...option, exclude: false });
          }
        });
      } else if (searchConditions.setCategory?.OR) {
        searchConditions.setCategory.OR.forEach((category: string) => {
          const option = categoryAutocompleteOptions.find((opt) => opt.value === category);
          if (option) {
            selected.push({ ...option, exclude: false });
          }
        });
      } else if (searchConditions.setCategory?.NOT) {
        searchConditions.setCategory.NOT.forEach((category: string) => {
          const option = categoryAutocompleteOptions.find((opt) => opt.value === category);
          if (option) {
            selected.push({ ...option, exclude: true });
          }
        });
      }

      setSelectedSetCategories(selected);
    }
  }, [isInitialized, searchConditions.setCategory]);

  // Update isReserved when searchConditions changes
  useEffect(() => {
    setIsReserved(searchConditions.isReserved);
  }, [searchConditions.isReserved]);

  // Update isFullArt when searchConditions changes
  useEffect(() => {
    setIsFullArt(searchConditions.isFullArt);
  }, [searchConditions.isFullArt]);

  // Parse initial stat conditions (only once)
  useEffect(() => {
    if (!isInitialized) {
      const conditions: StatCondition[] = [];
      Object.entries(searchConditions).forEach(([key, value]) => {
        const statAttr = STAT_ATTRIBUTES.find((attr) => attr.value === key);
        if (statAttr && value && typeof value === 'object' && 'AND' in value) {
          value.AND?.forEach((condition: string) => {
            const operatorMatch = condition.match(/^(>=|>|=|<=|<|!=)(.+)$/);
            if (operatorMatch) {
              conditions.push({
                attribute: key,
                operator: operatorMatch[1],
                value: operatorMatch[2],
              });
            }
          });
        }
      });
      setStatConditions(conditions);
      setRuleCurrency(
        conditions.some((condition) => isPriceAttribute(condition.attribute))
          ? conditionsPriceCurrency(searchConditions as Record<string, unknown>)
          : null,
      );
    }
  }, [isInitialized, searchConditions]);

  // Parse initial card ID conditions (only once)
  useEffect(() => {
    if (!isInitialized && searchConditions.id) {
      const include: string[] = [];
      const exclude: string[] = [];

      searchConditions.id.OR?.forEach((id: string) => {
        include.push(id);
      });

      searchConditions.id.AND?.forEach((id: string) => {
        if (id.startsWith('!=')) {
          exclude.push(id.substring(2));
        }
      });

      setCardFilter({ include, exclude });
    }
  }, [isInitialized, searchConditions.id]);

  // Build conditions object
  const buildConditions = useCallback(() => {
    const conditions: any = {};

    // Basic fields
    if (name) conditions.name = name;
    if (oracleText) conditions.oracleText = oracleText;
    if (artist) conditions.artist = artist;

    // Colors
    if (colorState.includeColorless) {
      conditions.colors_array = { exactly: [] };
    } else if (colorState.colors.length > 0) {
      conditions.colors_array = {
        [colorState.matchType]: colorState.colors,
      };
    }

    // Color identity
    if (colorIdentityState.includeColorless) {
      conditions.color_identities_array = { exactly: [] };
    } else if (colorIdentityState.colors.length > 0) {
      conditions.color_identities_array = {
        [colorIdentityState.matchType]: colorIdentityState.colors,
      };
    }

    // Types
    const typeInclude = selectedTypes.filter((t) => !t.exclude);
    const typeExclude = selectedTypes.filter((t) => t.exclude);
    if (typeInclude.length > 0 || typeExclude.length > 0) {
      conditions.type = {};
      if (typeInclude.length > 0) {
        conditions.type.AND = typeInclude.map((t) => t.value);
      }
      if (typeExclude.length > 0) {
        conditions.type.NOT = typeExclude.map((t) => t.value);
      }
    }

    // Layouts
    const layoutInclude = selectedLayouts.filter((l) => !l.exclude);
    const layoutExclude = selectedLayouts.filter((l) => l.exclude);
    if (layoutInclude.length > 0 || layoutExclude.length > 0) {
      conditions.layout = {};
      if (layoutInclude.length > 0) {
        conditions.layout.OR = layoutInclude.map((l) => l.value);
      }
      if (layoutExclude.length > 0) {
        conditions.layout.NOT = layoutExclude.map((l) => l.value);
      }
    }

    // Border colours
    const borderColorInclude = selectedBorderColors.filter((b) => !b.exclude);
    const borderColorExclude = selectedBorderColors.filter((b) => b.exclude);
    if (borderColorInclude.length > 0 || borderColorExclude.length > 0) {
      conditions.borderColor = {};
      if (borderColorInclude.length > 0) {
        conditions.borderColor.OR = borderColorInclude.map((b) => b.value);
      }
      if (borderColorExclude.length > 0) {
        conditions.borderColor.NOT = borderColorExclude.map((b) => b.value);
      }
    }

    // Frame styles (base frame era)
    const frameStyleInclude = selectedFrameStyles.filter((f) => !f.exclude);
    const frameStyleExclude = selectedFrameStyles.filter((f) => f.exclude);
    if (frameStyleInclude.length > 0 || frameStyleExclude.length > 0) {
      conditions.frameStyle = {};
      if (frameStyleInclude.length > 0) {
        conditions.frameStyle.OR = frameStyleInclude.map((f) => f.value);
      }
      if (frameStyleExclude.length > 0) {
        conditions.frameStyle.NOT = frameStyleExclude.map((f) => f.value);
      }
    }

    // Frame effects
    const frameEffectInclude = selectedFrameEffects.filter((f) => !f.exclude);
    const frameEffectExclude = selectedFrameEffects.filter((f) => f.exclude);
    if (frameEffectInclude.length > 0 || frameEffectExclude.length > 0) {
      conditions.frameEffects = {};
      if (frameEffectInclude.length > 0) {
        conditions.frameEffects.OR = frameEffectInclude.map((f) => f.value);
      }
      if (frameEffectExclude.length > 0) {
        conditions.frameEffects.NOT = frameEffectExclude.map((f) => f.value);
      }
    }

    // Rarities
    const rarityInclude = selectedRarities.filter((r) => !r.exclude);
    const rarityExclude = selectedRarities.filter((r) => r.exclude);
    if (rarityInclude.length > 0 || rarityExclude.length > 0) {
      conditions.rarityNumeric = {};
      if (rarityInclude.length > 0) {
        conditions.rarityNumeric.OR = rarityInclude.map((r) => `=${r.value}`);
      }
      if (rarityExclude.length > 0) {
        conditions.rarityNumeric.AND = rarityExclude.map((r) => `!=${r.value}`);
      }
    }

    // Format Legality — writes to `formatRelevantIn` when "Include banned cards" is on,
    // otherwise to `legalIn`. The two columns share shape so the rest of the criteria builder
    // doesn't care which one is used.
    const legalInInclude = selectedLegalIn.filter((f) => !f.exclude);
    const legalInExclude = selectedLegalIn.filter((f) => f.exclude);
    if (legalInInclude.length > 0 || legalInExclude.length > 0) {
      const filter: { OR?: string[]; NOT?: string[] } = {};
      if (legalInInclude.length > 0) {
        filter.OR = legalInInclude.map((f) => f.value);
      }
      if (legalInExclude.length > 0) {
        filter.NOT = legalInExclude.map((f) => f.value);
      }
      if (includeBannedFormats) {
        conditions.formatRelevantIn = filter;
      } else {
        conditions.legalIn = filter;
      }
    }

    // Sets
    const setInclude = selectedSets.filter((s) => !s.exclude);
    const setExclude = selectedSets.filter((s) => s.exclude);
    if (setInclude.length > 0 || setExclude.length > 0) {
      conditions.setId = {};
      if (setInclude.length > 0) {
        conditions.setId.OR = setInclude.map((s) => s.value);
      }
      if (setExclude.length > 0) {
        conditions.setId.AND = setExclude.map((s) => `!=${s.value}`);
      }
    }

    // Set Types
    const setTypeInclude = selectedSetTypes.filter((t) => !t.exclude);
    const setTypeExclude = selectedSetTypes.filter((t) => t.exclude);
    if (setTypeInclude.length > 0 || setTypeExclude.length > 0) {
      if (setTypeInclude.length > 0 && setTypeExclude.length === 0) {
        // Simple case: only includes
        if (setTypeInclude.length === 1) {
          conditions.setType = setTypeInclude[0].value;
        } else {
          conditions.setType = { OR: setTypeInclude.map((t) => t.value) };
        }
      } else if (setTypeExclude.length > 0 && setTypeInclude.length === 0) {
        // Only excludes
        conditions.setType = { NOT: setTypeExclude.map((t) => t.value) };
      } else {
        // Both includes and excludes
        conditions.setType = {};
        if (setTypeInclude.length > 0) {
          conditions.setType.OR = setTypeInclude.map((t) => t.value);
        }
        if (setTypeExclude.length > 0) {
          conditions.setType.NOT = setTypeExclude.map((t) => t.value);
        }
      }
    }

    // Set Categories
    const setCategoryInclude = selectedSetCategories.filter((c) => !c.exclude);
    const setCategoryExclude = selectedSetCategories.filter((c) => c.exclude);
    if (setCategoryInclude.length > 0 || setCategoryExclude.length > 0) {
      if (setCategoryInclude.length > 0 && setCategoryExclude.length === 0) {
        // Simple case: only includes
        if (setCategoryInclude.length === 1) {
          conditions.setCategory = setCategoryInclude[0].value;
        } else {
          conditions.setCategory = { OR: setCategoryInclude.map((c) => c.value) };
        }
      } else if (setCategoryExclude.length > 0 && setCategoryInclude.length === 0) {
        // Only excludes
        conditions.setCategory = { NOT: setCategoryExclude.map((c) => c.value) };
      } else {
        // Both includes and excludes
        conditions.setCategory = {};
        if (setCategoryInclude.length > 0) {
          conditions.setCategory.OR = setCategoryInclude.map((c) => c.value);
        }
        if (setCategoryExclude.length > 0) {
          conditions.setCategory.NOT = setCategoryExclude.map((c) => c.value);
        }
      }
    }

    // Stats
    const statsByAttribute: Record<string, string[]> = {};
    statConditions.forEach((stat) => {
      if (stat.value) {
        // Only include if value is not empty
        if (!statsByAttribute[stat.attribute]) {
          statsByAttribute[stat.attribute] = [];
        }
        statsByAttribute[stat.attribute].push(`${stat.operator}${stat.value}`);
      }
    });

    Object.entries(statsByAttribute).forEach(([attribute, conditionValues]) => {
      conditions[attribute] = { AND: conditionValues };
    });

    const amountCurrency = currencyForAmounts(ruleCurrency, hasPriceCondition(conditions), shownCurrency);
    if (amountCurrency && amountCurrency !== BASE_CURRENCY) {
      conditions.priceCurrency = amountCurrency;
    }

    // Card IDs
    if (cardFilter.include.length > 0 || cardFilter.exclude.length > 0) {
      conditions.id = {};
      if (cardFilter.include.length > 0) {
        conditions.id.OR = cardFilter.include;
      }
      if (cardFilter.exclude.length > 0) {
        conditions.id.AND = cardFilter.exclude.map((id) => `!=${id}`);
      }
    }

    // Add isReserved filter if specified
    if (isReserved !== undefined) {
      conditions.isReserved = isReserved;
    }

    // Add isFullArt filter if specified
    if (isFullArt !== undefined) {
      conditions.isFullArt = isFullArt;
    }

    // Release date. Both bounds are inclusive; the API reads a bare year or month
    // as the whole year or month, so `>=2019`/`<=2021` spans both years entirely.
    const releaseBounds = [
      ...(releasedFrom.trim() ? [`>=${releasedFrom.trim()}`] : []),
      ...(releasedTo.trim() ? [`<=${releasedTo.trim()}`] : []),
    ];
    if (releaseBounds.length > 0) {
      conditions.releasedAt = releaseBounds.length === 1 ? releaseBounds[0] : { AND: releaseBounds };
    }

    return conditions;
  }, [
    name,
    oracleText,
    artist,
    colorState,
    colorIdentityState,
    selectedTypes,
    selectedLayouts,
    selectedBorderColors,
    selectedFrameStyles,
    selectedFrameEffects,
    selectedRarities,
    selectedLegalIn,
    includeBannedFormats,
    selectedSets,
    selectedSetTypes,
    selectedSetCategories,
    statConditions,
    ruleCurrency,
    shownCurrency,
    cardFilter,
    isReserved,
    isFullArt,
    releasedFrom,
    releasedTo,
  ]);

  // Initialize color state when searchConditions change (only once)
  useEffect(() => {
    if (!isColorInitialized && searchConditions.colors_array) {
      if (hasColorCondition(searchConditions.colors_array)) {
        setColorState(toColorState(searchConditions.colors_array));
      }
      setIsColorInitialized(true);
    }
  }, [searchConditions.colors_array, isColorInitialized]);

  useEffect(() => {
    if (!isColorIdentityInitialized && searchConditions.color_identities_array) {
      if (hasColorCondition(searchConditions.color_identities_array)) {
        setColorIdentityState(toColorState(searchConditions.color_identities_array));
      }
      setIsColorIdentityInitialized(true);
    }
  }, [searchConditions.color_identities_array, isColorIdentityInitialized]);

  // Update basic text fields when searchConditions changes
  useEffect(() => {
    if (searchConditions.name !== undefined) {
      setName(searchConditions.name || '');
    }
    if (searchConditions.oracleText !== undefined) {
      setOracleText(searchConditions.oracleText || '');
    }
    if (searchConditions.artist !== undefined) {
      setArtist(searchConditions.artist || '');
    }
  }, [searchConditions.name, searchConditions.oracleText, searchConditions.artist]);

  // Mark as initialized once all data is loaded
  useEffect(() => {
    if (
      cardTypeOptions.length > 0 &&
      layoutOptions.length > 0 &&
      setOptions.length > 0 &&
      setTypeOptions.length > 0 &&
      !isInitialized
    ) {
      setIsInitialized(true);
    }
  }, [cardTypeOptions.length, layoutOptions.length, setOptions.length, setTypeOptions.length, isInitialized]);

  // Update parent whenever conditions change (but skip during initialization)
  useEffect(() => {
    if (isInitialized) {
      const conditions = buildConditions();
      onChange(conditions);
    }
  }, [isInitialized, buildConditions, onChange]); // Include onChange in dependencies

  // Build type options from API data
  useEffect(() => {
    if (cardTypesData) {
      // Combine all type arrays
      const allTypes = [
        ...(cardTypesData.cardTypes || []),
        ...(cardTypesData.superTypes || []),
        ...(cardTypesData.artifactTypes || []),
        ...(cardTypesData.battleTypes || []),
        ...(cardTypesData.enchantmentTypes || []),
        ...(cardTypesData.landTypes || []),
        ...(cardTypesData.planeswalkerTypes || []),
        ...(cardTypesData.spellTypes || []),
        ...(cardTypesData.creatureTypes || []),
        ...(cardTypesData.planarTypes || []),
      ];
      // Remove duplicates and create options
      const uniqueTypes = [...new Set(allTypes)];
      const options = uniqueTypes.map((type) => ({
        category: 'Types',
        label: type,
        value: `"${type}"`,
        exclude: false,
      }));
      setCardTypeOptions(options);
    }
  }, [cardTypesData]);

  // Build layout options from API data
  useEffect(() => {
    if (cardLayoutsData) {
      const options = cardLayoutsData.layouts.map((layout) => ({
        category: 'Layouts',
        label: formatLayoutName(layout),
        value: `"${layout}"`,
        exclude: false,
      }));
      setLayoutOptions(options);
    }
  }, [cardLayoutsData]);

  // Build treatment options from API data. Border colours are quoted for an exact
  // column match; frame effects are not, because they share one text column and
  // have to match as a substring.
  useEffect(() => {
    if (cardTreatmentsData) {
      setBorderColorOptions(
        cardTreatmentsData.borderColors.map((borderColor) => ({
          category: 'Borders',
          label: formatBorderColorName(borderColor),
          value: `"${borderColor}"`,
          exclude: false,
        })),
      );
      // Defaulted: an API that predates this filter answers without `frameStyles`.
      setFrameStyleOptions(
        (cardTreatmentsData.frameStyles ?? []).map((frameStyle) => ({
          category: 'Frames',
          label: formatFrameStyleName(frameStyle),
          value: frameStyle,
          exclude: false,
        })),
      );
      setFrameEffectOptions(
        cardTreatmentsData.frameEffects.map((frameEffect) => ({
          category: 'Frame Effects',
          label: formatFrameEffectName(frameEffect),
          value: frameEffect,
          exclude: false,
        })),
      );
    }
  }, [cardTreatmentsData]);

  // The first price rule added takes the currency prices are shown in. Removing the last one
  // lets the next one start over. Rules the goal came with keep theirs.
  const changeStatConditions = (next: StatCondition[]) => {
    setStatConditions(next);
    const hasPriceRule = next.some((condition) => isPriceAttribute(condition.attribute));
    setRuleCurrency((kept) => currencyForAmounts(kept, hasPriceRule, shownCurrency));
  };

  const handleAddStatCondition = () => {
    changeStatConditions([...statConditions, { attribute: 'convertedManaCost', operator: '=', value: '' }]);
  };

  const handleRemoveStatCondition = (index: number) => {
    changeStatConditions(statConditions.filter((_, i) => i !== index));
  };

  const handleStatConditionChange = (index: number, field: keyof StatCondition, value: string) => {
    const updated = [...statConditions];
    updated[index] = { ...updated[index], [field]: value };
    changeStatConditions(updated);
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {/* Basic Fields */}
      <TextField
        fullWidth
        label="Card Name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Search by card name"
        margin="dense"
        inputProps={{ maxLength: SEARCH_TEXT_MAX_LENGTH }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon color="disabled" />
            </InputAdornment>
          ),
        }}
      />

      <TextField
        fullWidth
        label="Oracle Text"
        value={oracleText}
        onChange={(e) => setOracleText(e.target.value)}
        placeholder="Search card text"
        margin="dense"
        inputProps={{ maxLength: SEARCH_TEXT_MAX_LENGTH }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <IconButton
                size="small"
                onClick={(e) => setOracleInfoAnchorEl(e.currentTarget)}
                sx={{
                  padding: 0,
                  color: 'action.disabled',
                  '&:hover': {
                    backgroundColor: 'transparent',
                    color: 'primary.main',
                  },
                }}
              >
                <InfoOutlinedIcon />
              </IconButton>
            </InputAdornment>
          ),
        }}
      />

      <TextField
        fullWidth
        label="Artist"
        value={artist}
        onChange={(e) => setArtist(e.target.value)}
        placeholder="Search by artist name"
        margin="dense"
        inputProps={{ maxLength: SEARCH_TEXT_MAX_LENGTH }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon color="disabled" />
            </InputAdornment>
          ),
        }}
      />

      <ColorFilterBox label="Colors" testId="goal-color-filter" value={colorState} onChange={toColorStateSetter(setColorState)} />

      <ColorFilterBox
        label="Color Identity"
        testId="goal-color-identity-filter"
        value={colorIdentityState}
        onChange={toColorStateSetter(setColorIdentityState)}
      />

      {/* Type Selector */}
      <AutocompleteWithNegation
        label="Card Types"
        options={cardTypeOptions}
        selectedOptions={selectedTypes}
        setSelectedOptionsRemotely={setSelectedTypes}
      />

      {/* Layout Selector */}
      <AutocompleteWithNegation
        label="Card Layouts"
        options={layoutOptions}
        selectedOptions={selectedLayouts}
        setSelectedOptionsRemotely={setSelectedLayouts}
      />

      {/* Rarity Selector */}
      <AutocompleteWithNegation
        label="Rarities"
        options={toAutocompleteOptions(RARITY_OPTIONS, 'Rarities')}
        selectedOptions={selectedRarities}
        setSelectedOptionsRemotely={setSelectedRarities}
      />

      {/* Format Legality Selector */}
      <AutocompleteWithNegation
        label="Format Legality"
        options={toAutocompleteOptions(
          FORMAT_LEGALITY_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
          'Formats',
        )}
        selectedOptions={selectedLegalIn}
        setSelectedOptionsRemotely={setSelectedLegalIn}
      />
      {selectedLegalIn.length > 0 && (
        <FormControlLabel
          sx={{ ml: 0.5, mt: -0.5, mb: -0.75 }}
          control={
            <Switch
              size="small"
              checked={includeBannedFormats}
              onChange={(e) => setIncludeBannedFormats(e.target.checked)}
            />
          }
          label={
            <Typography variant="body2" color="text.secondary">
              Include banned cards
              <Tooltip
                title="Banned cards aren't currently playable but have been printed in the format. Turn on to collect them as part of the format's card pool — useful for 'collect every card printed for Modern' goals."
                placement="top"
                arrow
              >
                <InfoOutlinedIcon
                  sx={{ fontSize: '0.875rem', ml: 0.5, verticalAlign: 'middle', color: 'action.disabled' }}
                />
              </Tooltip>
            </Typography>
          }
        />
      )}

      {/* Border Color Selector */}
      <AutocompleteWithNegation
        label="Borders"
        options={borderColorOptions}
        selectedOptions={selectedBorderColors}
        setSelectedOptionsRemotely={setSelectedBorderColors}
      />

      {/* Frame Style Selector */}
      <AutocompleteWithNegation
        label="Frames"
        options={frameStyleOptions}
        selectedOptions={selectedFrameStyles}
        setSelectedOptionsRemotely={setSelectedFrameStyles}
      />

      {/* Frame Effect Selector */}
      <AutocompleteWithNegation
        label="Frame Effects"
        options={frameEffectOptions}
        selectedOptions={selectedFrameEffects}
        setSelectedOptionsRemotely={setSelectedFrameEffects}
      />

      {/* Release Date Filter */}
      <OutlinedBox
        label={
          <Stack component="span" direction="row" alignItems="center" spacing={0.5}>
            <span>Release Date</span>
            <Tooltip
              title="Enter a year (2019), a year and month (2019-07), or a full date (2019-07-12). Both ends are inclusive and either can be left empty."
              enterTouchDelay={0}
            >
              <InfoOutlinedIcon sx={{ fontSize: '1rem' }} />
            </Tooltip>
          </Stack>
        }
      >
        <Stack direction="row" spacing={1}>
          <TextField
            fullWidth
            size="small"
            placeholder={RELEASE_DATE_FROM_PLACEHOLDER}
            value={releasedFrom}
            onChange={(event) => setReleasedFrom(event.target.value)}
            error={!isUsableReleaseBound(releasedFrom)}
            slotProps={{
              htmlInput: {
                'aria-label': 'From',
                maxLength: 10,
                autoComplete: 'off',
                spellCheck: 'false',
              },
            }}
          />
          <TextField
            fullWidth
            size="small"
            placeholder={RELEASE_DATE_TO_PLACEHOLDER}
            value={releasedTo}
            onChange={(event) => setReleasedTo(event.target.value)}
            error={!isUsableReleaseBound(releasedTo)}
            slotProps={{
              htmlInput: {
                'aria-label': 'To',
                maxLength: 10,
                autoComplete: 'off',
                spellCheck: 'false',
              },
            }}
          />
        </Stack>
      </OutlinedBox>

      {/* Set Selector */}
      <AutocompleteWithNegation
        label="Sets"
        options={setOptions}
        selectedOptions={selectedSets}
        setSelectedOptionsRemotely={setSelectedSets}
      />

      {/* Set Category Selector */}
      <AutocompleteWithNegation
        label="Set Categories"
        options={toAutocompleteOptions(SET_CATEGORY_OPTIONS, 'Set Categories')}
        selectedOptions={selectedSetCategories}
        setSelectedOptionsRemotely={setSelectedSetCategories}
      />

      {/* Set Type Selector */}
      <AutocompleteWithNegation
        label="Set Types"
        options={setTypeOptions}
        selectedOptions={selectedSetTypes}
        setSelectedOptionsRemotely={setSelectedSetTypes}
      />

      {/* Card Selector */}
      <CardSelector
        value={cardFilter}
        onChange={setCardFilter}
        label="Specific Cards (to include or exclude)"
        placeholder="Search for cards to include or exclude"
      />

      {/* Reserved List Filter */}
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
          <Typography variant="subtitle2">Reserved List</Typography>
          <IconButton
            size="small"
            onClick={(e) => setReservedListInfoAnchorEl(e.currentTarget)}
            sx={{
              padding: 0.5,
              color: 'action.disabled',
              '&:hover': {
                backgroundColor: 'transparent',
                color: 'primary.main',
              },
            }}
          >
            <InfoOutlinedIcon fontSize="small" />
          </IconButton>
        </Box>

        <ToggleButtonGroup
          value={isReserved === undefined ? 'all' : isReserved ? 'reserved' : 'exclude'}
          exclusive
          onChange={(_, value) => {
            if (value !== null) {
              setIsReserved(value === 'all' ? undefined : value === 'reserved' ? true : false);
            }
          }}
          fullWidth
          size="small"
          aria-label="Reserved List filter"
        >
          <ToggleButton value="all">Include all cards</ToggleButton>
          <ToggleButton value="reserved">Reserved List only</ToggleButton>
          <ToggleButton value="exclude">Exclude Reserved List</ToggleButton>
        </ToggleButtonGroup>
      </Paper>

      {/* Full Art Filter */}
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
          <Typography variant="subtitle2">Full Art</Typography>
          <IconButton
            size="small"
            onClick={(e) => setFullArtInfoAnchorEl(e.currentTarget)}
            sx={{
              padding: 0.5,
              color: 'action.disabled',
              '&:hover': {
                backgroundColor: 'transparent',
                color: 'primary.main',
              },
            }}
          >
            <InfoOutlinedIcon fontSize="small" />
          </IconButton>
        </Box>
        <ToggleButtonGroup
          value={isFullArt === undefined ? 'all' : isFullArt ? 'fullArt' : 'exclude'}
          exclusive
          onChange={(_, value) => {
            if (value === null) return;
            const newValue = value === 'all' ? undefined : value === 'fullArt';
            setIsFullArt(newValue);
            // Full-art printings share very few distinct card names, so "any printing of
            // each card" quietly shrinks the goal. Ask rather than decide for them.
            if (newValue === true && onePrintingPerPureName) {
              setPrintingScopePromptOpen(true);
            }
          }}
          fullWidth
          size="small"
          aria-label="Full Art filter"
        >
          <ToggleButton value="all">Include all cards</ToggleButton>
          <ToggleButton value="fullArt">Full Art only</ToggleButton>
          <ToggleButton value="exclude">Exclude Full Art</ToggleButton>
        </ToggleButtonGroup>

        {isFullArt === true && onePrintingPerPureName && (
          <Notice
            kind="warning"
            sx={{ mt: 2 }}
            action={
              <Button
                color="warning"
                size="small"
                sx={noticeActionSx}
                onClick={() => onOnePrintingPerPureNameChange(false)}
              >
                Count every printing
              </Button>
            }
          >
            This goal counts any one printing of each card name. Because full art cards share very few distinct names,
            that is far fewer cards than every full art printing.
          </Notice>
        )}
      </Paper>

      {/* Printing Options */}
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
          <Typography variant="subtitle2">Card Printings</Typography>
          <IconButton
            size="small"
            onClick={(e) => setPrintingsInfoAnchorEl(e.currentTarget)}
            sx={{
              padding: 0.5,
              color: 'action.disabled',
              '&:hover': {
                backgroundColor: 'transparent',
                color: 'primary.main',
              },
            }}
          >
            <InfoOutlinedIcon fontSize="small" />
          </IconButton>
        </Box>

        <ToggleButtonGroup
          value={onePrintingPerPureName ? 'one' : 'every'}
          exclusive
          onChange={(_, value) => {
            if (value !== null) {
              const newValue = value === 'one';
              onOnePrintingPerPureNameChange(newValue);
              if (!newValue && includeSetsOutsideGoal && onIncludeSetsOutsideGoalChange) {
                onIncludeSetsOutsideGoalChange(false);
              }
            }
          }}
          fullWidth
          size="small"
        >
          <ToggleButton value="one">Any printing of each card</ToggleButton>
          <ToggleButton value="every">Every printing of each card</ToggleButton>
        </ToggleButtonGroup>

        {onePrintingPerPureName && onIncludeSetsOutsideGoalChange && (
          <Box sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: 'divider' }}>
            <FormControlLabel
              control={
                <Switch
                  checked={includeSetsOutsideGoal || false}
                  onChange={(e) => onIncludeSetsOutsideGoalChange(e.target.checked)}
                />
              }
              label={
                <Box>
                  <Typography variant="body2">Count cards from all sets</Typography>
                  <Typography variant="caption" color="text.secondary">
                    Count cards from any set in your collection toward this goal, not just sets that are part of the
                    goal.
                  </Typography>
                </Box>
              }
            />
          </Box>
        )}
      </Paper>

      {/* Stat Conditions */}
      {statConditions.length === 0 ? (
        <Button
          variant="outlined"
          startIcon={<FilterListIcon />}
          onClick={handleAddStatCondition}
          fullWidth
          sx={{ mt: 1 }}
        >
          Add Stat Filters
        </Button>
      ) : (
        <Stack spacing={1.5}>
          {statConditions.map((condition, index) => (
            <Box key={index} sx={{ display: 'flex', gap: '7px', width: '100%' }}>
              <Select
                size="small"
                value={condition.attribute}
                onChange={(e) => handleStatConditionChange(index, 'attribute', e.target.value)}
                sx={{ width: '45%', minWidth: '45%' }}
              >
                {STAT_ATTRIBUTES.map((attr) => (
                  <MenuItem key={attr.value} value={attr.value}>
                    {attr.label}
                  </MenuItem>
                ))}
              </Select>

              <Select
                size="small"
                value={condition.operator}
                onChange={(e) => handleStatConditionChange(index, 'operator', e.target.value)}
                sx={{ width: '25%', minWidth: '25%' }}
              >
                {STAT_OPERATORS.map((op) => (
                  <MenuItem key={op.value} value={op.value}>
                    {op.label}
                  </MenuItem>
                ))}
              </Select>

              <TextField
                size="small"
                type="number"
                inputProps={{
                  min: '0',
                  step:
                    condition.attribute.includes('Price') ||
                    condition.attribute === 'market' ||
                    condition.attribute === 'low' ||
                    condition.attribute === 'average' ||
                    condition.attribute === 'high' ||
                    condition.attribute === 'foil'
                      ? 'any'
                      : '1',
                }}
                placeholder={
                  condition.attribute.includes('Price') ||
                  condition.attribute === 'market' ||
                  condition.attribute === 'low' ||
                  condition.attribute === 'average' ||
                  condition.attribute === 'high' ||
                  condition.attribute === 'foil'
                    ? '0.00'
                    : '0'
                }
                value={condition.value}
                onChange={(e) => handleStatConditionChange(index, 'value', e.target.value)}
                sx={{ width: '25%', minWidth: '25%' }}
              />
            </Box>
          ))}

          {shouldNameCurrency(ruleCurrency, shownCurrency) && (
            <Typography variant="caption" color="text.secondary" data-testid="price-amounts-note">
              {priceAmountsNote(ruleCurrency!)}
            </Typography>
          )}

          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px' }}>
            <Typography
              variant="body2"
              sx={{
                color: 'text.secondary',
                fontStyle: 'italic',
                marginRight: 'auto',
                fontSize: '0.875rem',
              }}
            >
              Add or remove stat filters:
            </Typography>
            <IconButton size="small" onClick={() => handleRemoveStatCondition(statConditions.length - 1)}>
              <RemoveIcon />
            </IconButton>
            <IconButton size="small" onClick={handleAddStatCondition}>
              <AddIcon />
            </IconButton>
          </Box>
        </Stack>
      )}

      <Popover
        open={Boolean(oracleInfoAnchorEl)}
        anchorEl={oracleInfoAnchorEl}
        onClose={() => setOracleInfoAnchorEl(null)}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'center',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'center',
        }}
      >
        <Box sx={{ p: 2, maxWidth: 300 }}>
          <Typography variant="body2" component="div">
            Search for text that appears in the card&apos;s rules box
          </Typography>
        </Box>
      </Popover>

      <Popover
        open={Boolean(reservedListInfoAnchorEl)}
        anchorEl={reservedListInfoAnchorEl}
        onClose={() => setReservedListInfoAnchorEl(null)}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'center',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'center',
        }}
      >
        <Box sx={{ p: 2, maxWidth: 300 }}>
          <Typography variant="body2" component="div" sx={{ mb: 1 }}>
            The Reserved List is a set of cards that will never be reprinted by Wizards of the Coast.
          </Typography>
          <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
            • <strong>Include all cards:</strong> No filter applied, show all cards regardless of Reserved List status
          </Typography>
          <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
            • <strong>Reserved List only:</strong> Show only cards that are on the Reserved List
          </Typography>
          <Typography variant="body2" component="div">
            • <strong>Exclude Reserved List:</strong> Hide all Reserved List cards from results
          </Typography>
        </Box>
      </Popover>

      <Popover
        open={Boolean(fullArtInfoAnchorEl)}
        anchorEl={fullArtInfoAnchorEl}
        onClose={() => setFullArtInfoAnchorEl(null)}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'center',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'center',
        }}
      >
        <Box sx={{ p: 2, maxWidth: 300 }}>
          <Typography variant="body2" sx={{ mb: 1 }}>
            Full art cards use artwork that fills the whole card, with no standard art box.
          </Typography>
          <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
            • <strong>Include all cards:</strong> No filter applied, show all cards regardless of full art status
          </Typography>
          <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
            • <strong>Full Art only:</strong> Show only full art cards
          </Typography>
          <Typography variant="body2" component="div">
            • <strong>Exclude Full Art:</strong> Hide all full art cards from results
          </Typography>
        </Box>
      </Popover>

      <Dialog open={printingScopePromptOpen} onClose={() => setPrintingScopePromptOpen(false)} maxWidth="xs">
        <DialogTitle>Count every full art printing?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Full art cards share very few distinct card names — every full art basic land, for example, is one of just
            12 names. This goal currently counts any one printing of each name, so it would ask for a handful of cards
            rather than every full art printing.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPrintingScopePromptOpen(false)}>Keep any printing</Button>
          <Button
            variant="contained"
            onClick={() => {
              onOnePrintingPerPureNameChange(false);
              if (includeSetsOutsideGoal && onIncludeSetsOutsideGoalChange) {
                onIncludeSetsOutsideGoalChange(false);
              }
              setPrintingScopePromptOpen(false);
            }}
          >
            Count every printing
          </Button>
        </DialogActions>
      </Dialog>

      <Popover
        open={Boolean(printingsInfoAnchorEl)}
        anchorEl={printingsInfoAnchorEl}
        onClose={() => setPrintingsInfoAnchorEl(null)}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'center',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'center',
        }}
      >
        <Box sx={{ p: 2, maxWidth: 350 }}>
          <Typography variant="body2" component="div" sx={{ mb: 1 }}>
            This setting controls how multiple printings of the same card are counted.
          </Typography>
          <Typography variant="body2" component="div" sx={{ mb: 1, fontWeight: 'bold' }}>
            Example: Giant Spider
          </Typography>
          <Typography variant="body2" component="div" sx={{ mb: 1 }}>
            Giant Spider has been printed in over 20 different sets (Alpha, Beta, 4th Edition, etc.).
          </Typography>
          <Typography variant="body2" component="div" sx={{ mb: 0.5 }}>
            • <strong>Any printing:</strong> Having any version of Giant Spider counts as 1 towards your goal -- you
            only need one copy of any Giant Spider for that card to be considered collected across all sets.
          </Typography>
          <Typography variant="body2" component="div" sx={{ mb: 1 }}>
            • <strong>Every printing:</strong> Each different set&apos;s Giant Spider counts separately -- you&apos;ll
            need a copy of each printing of Giant Spider, one for each set it was printed in.
          </Typography>
          <Typography variant="body2" component="div">
            <em>(Note: Specific cards you include or exclude will always override this setting.)</em>
          </Typography>
        </Box>
      </Popover>
    </Box>
  );
}

type ColorCondition = CardApiParams['colors_array'];

function hasColorCondition(condition: ColorCondition): boolean {
  return Boolean(condition?.exactly || condition?.atLeast || condition?.atMost);
}

function toColorState(condition: ColorCondition): ColorState {
  if (condition?.exactly?.length === 0) {
    return { colors: [], matchType: 'exactly', includeColorless: true };
  } else if (condition?.exactly) {
    return { colors: condition.exactly, matchType: 'exactly', includeColorless: false };
  } else if (condition?.atLeast) {
    return { colors: condition.atLeast, matchType: 'atLeast', includeColorless: false };
  } else if (condition?.atMost) {
    return { colors: condition.atMost, matchType: 'atMost', includeColorless: false };
  }
  return { colors: [], matchType: 'exactly', includeColorless: false };
}

function toColorStateSetter(setState: (state: ColorState) => void) {
  return (value: ColorFilter) =>
    setState({ colors: value.colors, matchType: value.matchType, includeColorless: Boolean(value.includeColorless) });
}
