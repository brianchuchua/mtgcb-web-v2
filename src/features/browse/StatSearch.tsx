'use client';

import AddIcon from '@mui/icons-material/Add';
import FilterListIcon from '@mui/icons-material/FilterList';
import RemoveIcon from '@mui/icons-material/Remove';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { Box, Button, IconButton, MenuItem, Paper, Select, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { styled } from '@mui/material/styles';
import { useSnackbar } from 'notistack';
import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { CardSelectSetting } from '@/components/cards/CardSettingsPanel';
import { useCardSettingGroups } from '@/hooks/useCardSettingGroups';
import { useIsCollectionContext } from '@/hooks/useIsCollectionContext';
import { usePriceType } from '@/hooks/usePriceType';
import { selectStats, setStats } from '@/redux/slices/browse';
import { StatCondition, StatFilters } from '@/types/browse';
import { PriceType } from '@/types/pricing';
import { priceAmountsNote } from '@/features/currency/currencyText';
import {
  currencyForAmounts,
  hasPriceStat,
  isPriceAttribute,
  shouldNameCurrency,
  statsPriceCurrency,
  withPriceCurrency,
} from '@/features/currency/priceFilterCurrency';
import { useShownCurrency } from '@/hooks/useMoney';

const BASE_STAT_ATTRIBUTES = [
  { label: 'Mana Value', value: 'convertedManaCost' },
  { label: 'Power', value: 'powerNumeric' },
  { label: 'Toughness', value: 'toughnessNumeric' },
  { label: 'Loyalty', value: 'loyaltyNumeric' },
  { label: 'Price (Market)', value: 'market' },
  { label: 'Price (Low)', value: 'low' },
  { label: 'Price (Average)', value: 'average' },
  { label: 'Price (High)', value: 'high' },
  { label: 'Price (Foil)', value: 'foil' },
];

const COLLECTION_STAT_ATTRIBUTES = [
  { label: 'Quantity (Regular)', value: 'quantityReg' },
  { label: 'Quantity (Foil)', value: 'quantityFoil' },
  { label: 'Quantity (Total)', value: 'quantityAll' },
];

const OPERATORS = [
  { label: '>=', value: 'gte' },
  { label: '>', value: 'gt' },
  { label: '<=', value: 'lte' },
  { label: '<', value: 'lt' },
  { label: '=', value: 'eq' },
  { label: '≠', value: 'not' },
];

const DEFAULT_CONDITION: StatCondition = {
  attribute: 'convertedManaCost',
  operator: 'gte',
  value: '',
};

const parseReduxStats = (reduxStats: StatFilters | undefined): StatCondition[] => {
  if (!reduxStats) return [];

  const parsed = Object.entries(reduxStats)
    .flatMap(([attribute, conditions]) =>
      conditions.map((condition) => {
        for (const op of ['gte', 'gt', 'lte', 'lt', 'eq', 'not']) {
          if (condition.startsWith(op)) {
            const value = condition.slice(op.length);
            return { attribute, operator: op, value };
          }
        }
        return null;
      }),
    )
    .filter((condition): condition is StatCondition => condition !== null);

  return parsed.length > 0 ? parsed : [];
};

// Helper function to check if we have any non-empty stat conditions in Redux
const hasActiveStatFilters = (stats: StatFilters | undefined): boolean => {
  if (!stats) return false;

  // Check if there's at least one condition with a non-empty value
  return Object.values(stats).some((conditions) =>
    conditions.some((condition) => {
      for (const op of ['gte', 'gt', 'lte', 'lt', 'eq', 'not']) {
        if (condition.startsWith(op)) {
          const value = condition.slice(op.length);
          return value.trim() !== '';
        }
      }
      return false;
    }),
  );
};

// Helper to determine if an attribute is a quantity attribute
const isQuantityAttribute = (attribute: string): boolean => {
  return ['quantityReg', 'quantityFoil', 'quantityAll'].includes(attribute);
};

interface StatSearchProps {
  resetTrigger?: number;
}

const StatSearch: React.FC<StatSearchProps> = ({ resetTrigger }) => {
  const dispatch = useDispatch();
  const { enqueueSnackbar } = useSnackbar();
  const reduxStats = useSelector(selectStats);
  const userModified = useRef(false);
  const [conditions, setConditions] = useState<StatCondition[]>(() => parseReduxStats(reduxStats));
  const prevDisplayPriceType = useRef<string | null>(null);

  // Price amounts keep the currency they were typed in. Ones that came with the page (a shared
  // link) keep theirs; the first one typed here takes the currency prices are shown in.
  const shownCurrency = useShownCurrency();
  const keptCurrency = useRef<string | null>(hasPriceStat(reduxStats) ? statsPriceCurrency(reduxStats) : null);
  const hasPriceAmounts = conditions.some((condition) => isPriceAttribute(condition.attribute));
  const amountCurrency = currencyForAmounts(keptCurrency.current, hasPriceAmounts, shownCurrency);

  const isCollectionPage = useIsCollectionContext();

  // Get the available stat attributes based on whether we're on a collection page
  const STAT_ATTRIBUTES = isCollectionPage 
    ? [...BASE_STAT_ATTRIBUTES, ...COLLECTION_STAT_ATTRIBUTES]
    : BASE_STAT_ATTRIBUTES;

  // Get the current display price type
  const displayPriceType = usePriceType();

  // Get the settings to be able to change display price type
  const cardSettings = useCardSettingGroups();
  const priceSettings = cardSettings?.[1]?.settings?.[0] as CardSelectSetting | undefined;
  const setDisplayPriceType = priceSettings?.setValue;

  // Only consider filters active if there are any conditions in Redux
  // This ensures consistency with page refreshes/URL changes
  const [filtersActive, setFiltersActive] = useState(() => {
    const parsedConditions = parseReduxStats(reduxStats);
    return parsedConditions.length > 0;
  });

  // Reset when resetTrigger changes
  useEffect(() => {
    if (resetTrigger && resetTrigger > 0) {
      userModified.current = false;
      setConditions([]);
      setFiltersActive(false);
    }
  }, [resetTrigger]);

  // Track last conditions we sent to Redux to detect external changes
  const lastSentToRedux = useRef<string>('');

  // Sync with Redux state when it changes
  useEffect(() => {
    if (!userModified.current) {
      // Normal sync when not user-modified
      keptCurrency.current = hasPriceStat(reduxStats) ? statsPriceCurrency(reduxStats) : null;
      const parsedConditions = parseReduxStats(reduxStats);
      setConditions(parsedConditions);
      setFiltersActive(parsedConditions.length > 0);
    } else {
      // Check if Redux changed to something different than what we last sent
      const reduxStr = JSON.stringify(reduxStats);
      if (reduxStr !== lastSentToRedux.current) {
        // Redux was changed externally (e.g., from QuantitySelector)
        userModified.current = false;
        keptCurrency.current = hasPriceStat(reduxStats) ? statsPriceCurrency(reduxStats) : null;
        const parsedConditions = parseReduxStats(reduxStats);
        setConditions(parsedConditions);
        setFiltersActive(parsedConditions.length > 0);
      }
    }
  }, [reduxStats]);

  // When display price type changes, update any price filters to match
  useEffect(() => {
    // Skip during initial render
    if (prevDisplayPriceType.current === null) {
      prevDisplayPriceType.current = displayPriceType;
      return;
    }

    // If display price type changed and we have active filters
    if (prevDisplayPriceType.current !== displayPriceType && filtersActive && conditions.length > 0) {
      let hasChangedFilters = false;

      // Update any price filter conditions to match the new display price type
      const updatedConditions = conditions.map((condition) => {
        if (
          isPriceAttribute(condition.attribute) &&
          condition.attribute !== displayPriceType &&
          condition.attribute !== 'foil'
        ) {
          hasChangedFilters = true;

          // Return updated condition
          return {
            ...condition,
            attribute: displayPriceType,
          };
        }
        return condition;
      });

      // If we made changes, update conditions and show notification
      if (hasChangedFilters) {
        setConditions(updatedConditions);
        userModified.current = true;

        enqueueSnackbar(
          `Updated your price filters to use ${displayPriceType} prices to match your display settings.`,
          {
            variant: 'info',
          },
        );
      }

      // Update previous value
      prevDisplayPriceType.current = displayPriceType;
    }
  }, [displayPriceType, conditions, filtersActive, enqueueSnackbar]);

  // Update Redux when local state changes
  useEffect(() => {
    if (!userModified.current) return;

    // If filters are not active, ensure we clear any existing stats from redux
    if (!filtersActive) {
      keptCurrency.current = null;
      const emptyStats = {};
      lastSentToRedux.current = JSON.stringify(emptyStats);
      dispatch(setStats(emptyStats));
      return;
    }

    const statFilters: StatFilters = {};

    conditions.forEach(({ attribute, operator, value }) => {
      // Always create entries for the attribute, even for empty values
      if (!statFilters[attribute]) {
        statFilters[attribute] = [];
      }
      // Always include the condition, even with empty value
      statFilters[attribute].push(`${operator}${value}`);
    });

    keptCurrency.current = currencyForAmounts(
      keptCurrency.current,
      conditions.some((condition) => isPriceAttribute(condition.attribute)),
      shownCurrency,
    );
    const withCurrency = keptCurrency.current ? withPriceCurrency(statFilters, keptCurrency.current) : statFilters;

    lastSentToRedux.current = JSON.stringify(withCurrency);
    dispatch(setStats(withCurrency));
    // shownCurrency is left out on purpose: changing the currency prices are shown in does not
    // change what amounts already typed mean.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conditions, dispatch, filtersActive]);

  // Helper function to convert string price type to enum value
  const getPriceTypeEnum = (priceType: string): number => {
    switch (priceType) {
      case 'market':
        return PriceType.Market as unknown as number;
      case 'low':
        return PriceType.Low as unknown as number;
      case 'average':
        return PriceType.Average as unknown as number;
      case 'high':
        return PriceType.High as unknown as number;
      default:
        return PriceType.Market as unknown as number;
    }
  };

  const handleAttributeChange = (index: number, newValue: string) => {
    userModified.current = true;

    // Check if changing to a price attribute that doesn't match display price
    if (isPriceAttribute(newValue) && newValue !== displayPriceType && newValue !== 'foil' && setDisplayPriceType) {
      // Update display price type to match filter
      const priceTypeValue = getPriceTypeEnum(newValue);
      setDisplayPriceType(priceTypeValue);

      // Show notification
      enqueueSnackbar(`Changed your display price setting to ${newValue} to match your filter selection.`, {
        variant: 'info',
      });
    }

    const newConditions = [...conditions];
    newConditions[index].attribute = newValue;
    setConditions(newConditions);
  };

  const handleOperatorChange = (index: number, newValue: string) => {
    userModified.current = true;
    const newConditions = [...conditions];
    newConditions[index].operator = newValue;
    setConditions(newConditions);
  };

  const handleValueChange = (index: number, newValue: string) => {
    userModified.current = true;
    const newConditions = [...conditions];
    newConditions[index].value = newValue;
    setConditions(newConditions);
  };

  const addCondition = () => {
    userModified.current = true;
    setConditions([...conditions, { ...DEFAULT_CONDITION }]);
  };

  const removeCondition = () => {
    userModified.current = true;
    if (conditions.length > 1) {
      setConditions(conditions.slice(0, -1));
    } else if (conditions.length === 1) {
      setConditions([]);
      setFiltersActive(false);
    }
  };

  const activateFilters = () => {
    userModified.current = true;
    setFiltersActive(true);
    setConditions([{ ...DEFAULT_CONDITION }]);
  };

  // Helper to determine if input should be a number with decimal places (prices)
  const isDecimalNumberInput = (attribute: string) => {
    return isPriceAttribute(attribute);
  };

  // Helper to get a placeholder based on attribute
  const getPlaceholder = (attribute: string) => {
    if (isDecimalNumberInput(attribute)) {
      return '0.00';
    }
    if (isQuantityAttribute(attribute)) {
      return '0';
    }
    return '';
  };

  // Helper to configure input props based on attribute type
  const getInputProps = (attribute: string) => {
    if (isDecimalNumberInput(attribute)) {
      return {
        min: '0',
        step: 'any', // Disables step arrows
      };
    }
    // For quantities and other numeric attributes
    return {
      min: '0',
      step: '1',
    };
  };

  // Function to determine if a price option is mismatched with the display setting
  const isPriceMismatched = (priceAttribute: string): boolean => {
    return isPriceAttribute(priceAttribute) && priceAttribute !== displayPriceType && priceAttribute !== 'foil';
  };

  // Special component to make tooltips work with disabled MenuItems
  const WarningTooltip = ({ priceType }: { priceType: string }) => (
    <Box
      component="span"
      onClick={(e) => e.stopPropagation()}
      sx={{
        display: 'inline-flex',
        marginLeft: 1,
        // This makes the span still interactive even when parent is disabled
        pointerEvents: 'auto',
      }}
    >
      <Tooltip title={`Selecting this will change your display price setting to ${priceType}`}>
        <WarningAmberIcon color="warning" fontSize="small" />
      </Tooltip>
    </Box>
  );

  return (
    <>
      {!filtersActive ? (
        <Button variant="outlined" startIcon={<FilterListIcon />} onClick={activateFilters} fullWidth sx={{ mt: 1 }}>
          Add Stat Filters
        </Button>
      ) : (
        <Stack spacing={1.5}>
          {conditions.map((condition, index) => (
            <StatRow key={index}>
              <AttributeSelect
                size="small"
                value={condition.attribute}
                onChange={(e) => handleAttributeChange(index, e.target.value as string)}
              >
                {STAT_ATTRIBUTES.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                    {isPriceMismatched(option.value) && (
                      <WarningTooltip priceType={option.label.split(' ')[1].slice(1, -1)} />
                    )}
                  </MenuItem>
                ))}
              </AttributeSelect>

              <OperatorSelect
                size="small"
                value={condition.operator}
                onChange={(e) => handleOperatorChange(index, e.target.value as string)}
              >
                {OPERATORS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </OperatorSelect>

              <ValueInput
                size="small"
                type="number"
                inputProps={getInputProps(condition.attribute)}
                placeholder={getPlaceholder(condition.attribute)}
                value={condition.value}
                onChange={(e) => handleValueChange(index, e.target.value as string)}
              />
            </StatRow>
          ))}

          {shouldNameCurrency(amountCurrency, shownCurrency) && (
            <Typography variant="caption" color="text.secondary" data-testid="price-amounts-note">
              {priceAmountsNote(amountCurrency!)}
            </Typography>
          )}

          <Actions>
            <InstructionText>Add or remove stat filters:</InstructionText>
            <IconButton size="small" onClick={removeCondition}>
              <RemoveIcon />
            </IconButton>
            <IconButton size="small" onClick={addCondition}>
              <AddIcon />
            </IconButton>
          </Actions>
        </Stack>
      )}
    </>
  );
};

const StatRow = styled('div')({
  display: 'flex',
  gap: '7px',
  width: '100%',
});

const AttributeSelect = styled(Select)({
  width: '45%',
  minWidth: '45%',
});

const OperatorSelect = styled(Select)({
  width: '25%',
  minWidth: '25%',
});

const ValueInput = styled(TextField)({
  width: '25%',
  minWidth: '25%',
});

const Actions = styled('div')({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: '4px',
});

const InstructionText = styled('span')(({ theme }) => ({
  color: theme.palette.text.secondary,
  fontStyle: 'italic',
  marginRight: 'auto',
  fontSize: '0.875rem',
}));

export default StatSearch;
