'use client';

import { Box, Card, CardContent, Skeleton, Typography } from '@mui/material';
import CachedIcon from '@mui/icons-material/Cached';
import { styled } from '@mui/material/styles';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';
import AddCardLocationsDialog from './AddCardLocationsDialog';
import { BuyOptionsMenu } from './BuyOptionsMenu';
import CardLocationPills from './CardLocationPills';
import CardPrice from './CardPrice';
import { EditableCardQuantity } from './EditableCardQuantity';
import { GoalStatusDisplay } from './GoalStatusDisplay';
import type { CardListMembership } from '@/api/lists/types';
import { DeprecatedUpdateIndicator } from '@/components/collections/DeprecatedUpdateIndicator';
import { CardListsControl } from '@/features/lists/components/CardListsControl';
import { useListsDisplay } from '@/features/lists/useListsDisplay';
import { PriceType } from '@/types/pricing';
import { generateTCGPlayerLink } from '@/utils/affiliateLinkBuilder';
import { getCollectionSetUrl } from '@/utils/collectionUrls';
import { safeSessionStorage } from '@/utils/browser/safeStorage';
import { useLongPressReveal } from './useLongPressReveal';

export interface CardItemProps {
  id: string;
  name: string;
  setCode?: string;
  setName?: string;
  setSlug?: string;
  tcgplayerId?: number | string;
  collectorNumber?: string;
  mtgcbCollectorNumber?: string;
  rarity?: string;
  type?: string;
  artist?: string;
  manaCost?: string;
  convertedManaCost?: string;
  powerNumeric?: string;
  toughnessNumeric?: string;
  loyaltyNumeric?: string;
  prices?: {
    normal?: {
      market?: number | null;
      low?: number | null;
      average?: number | null;
      high?: number | null;
    } | null;
    foil?: {
      market?: number | null;
      low?: number | null;
      average?: number | null;
      high?: number | null;
    } | null;
  };
  // Raw price data from API
  low?: string | null;
  average?: string | null;
  high?: string | null;
  market?: string | null;
  foil?: string | null;
  // Card Kingdom buy-link inputs (optional). When present, the buy menu adds a
  // "Buy on Card Kingdom" item alongside the existing TCGPlayer item.
  cardKingdomUrl?: string | null;
  cardKingdomFoilUrl?: string | null;
  // Journey's End buy-link inputs (optional). Same behavior as Card Kingdom, including a
  // name-search fallback when no JE URLs exist.
  journeysEndUrl?: string | null;
  journeysEndFoilUrl?: string | null;
  // Collection quantities
  quantityReg?: number;
  quantityFoil?: number;
  // Card capabilities
  canBeFoil?: boolean;
  canBeNonFoil?: boolean;
  // Goal progress fields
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
  goalContributingVersions?: {
    cardId: string;
    setId: string;
    setName?: string;
    quantityReg: number;
    quantityFoil: number;
  }[];
  // Location fields
  locations?: {
    locationId: number;
    locationName: string;
    description: string | null;
    quantityReg: number;
    quantityFoil: number;
  }[];
  // The logged-in user's lists this card is on, most recently added first. Undefined when the
  // search did not ask for them.
  lists?: CardListMembership[];
  display?: {
    nameIsVisible?: boolean;
    setIsVisible?: boolean;
    priceIsVisible?: boolean;
    quantityIsVisible?: boolean;
    goalProgressIsVisible?: boolean;
    locationsIsVisible?: boolean;
  };
  priceType?: PriceType; // Price type to display
  onClick?: () => void;
  href?: string; // For Link-based navigation (makes image/name right-clickable)
  isOwnCollection?: boolean;
  goalId?: string;
  imageLinksToTCGPlayer?: boolean; // New prop to enable TCGPlayer link on image
  /**
   * If true (and imageLinksToTCGPlayer is false), clicking the image opens a buy-options
   * menu with TCGPlayer + Card Kingdom entries — used on the card detail page where we
   * don't want one source to have visual priority.
   */
  imageOpensBuyMenu?: boolean;
  /** Hides the "View Card Page" item on the buy menu (detail-page usage). */
  hideViewCardOption?: boolean;
  directPriceToTCGPlayer?: boolean; // If true, clicking price goes directly to TCGPlayer (no menu)
  hasLocations?: boolean; // Whether the user has any locations created
  /**
   * If true, the card has been deprecated. The API only returns deprecated cards to a viewer
   * who owns a nonzero quantity, so this implicitly only appears on owned-but-deprecated cards.
   */
  deprecated?: boolean;
  /**
   * Truthy when the card has a back-face image at R2's `{cardId}b.jpg` (DSTs, transform,
   * modal DFC, reversible_card, etc.). When set, a flip-card button overlays the image.
   */
  backScryfallId?: string | null;
  /**
   * The printing whose picture is shown, when it is not this card's own. A list's "any printing"
   * card shows its cheapest printing, the one its price and Buy button mean.
   */
  imageId?: string;
  /**
   * True for the placeholder rows a controller renders while the cards query is in flight.
   * These carry a synthetic id, so there is no image to request for them.
   */
  isLoadingSkeleton?: boolean;
  /**
   * Shown in place of the set name and collector number. A list uses it for a card that stands
   * for any printing, where naming one set would be wrong.
   */
  setLabel?: string;
  /**
   * Shown at the bottom of the tile in place of the locations and "Add to..." row. A list page
   * puts the card's place on that list here.
   */
  footer?: React.ReactNode;
}

/**
 * A reusable card component that displays an MTG card with image, name, set, and price information
 */
const CardItemComponent = ({
  id,
  imageId,
  name,
  setCode,
  setName,
  setSlug,
  tcgplayerId,
  collectorNumber,
  rarity,
  type,
  artist,
  prices,
  low,
  average,
  high,
  market,
  foil,
  cardKingdomUrl,
  cardKingdomFoilUrl,
  journeysEndUrl,
  journeysEndFoilUrl,
  quantityReg,
  quantityFoil,
  canBeFoil,
  canBeNonFoil,
  goalTargetQuantityReg,
  goalTargetQuantityFoil,
  goalTargetQuantityAll,
  goalRegMet,
  goalFoilMet,
  goalAllMet,
  goalFullyMet,
  goalRegNeeded,
  goalFoilNeeded,
  goalAllNeeded,
  goalMetByOtherSets,
  goalContributingVersions,
  locations,
  lists,
  display = {
    nameIsVisible: true,
    setIsVisible: true,
    priceIsVisible: true,
    quantityIsVisible: false,
    goalProgressIsVisible: false,
    locationsIsVisible: true,
  },
  priceType = PriceType.Market,
  onClick,
  href,
  isOwnCollection = false,
  goalId,
  imageLinksToTCGPlayer = false,
  imageOpensBuyMenu = false,
  hideViewCardOption = false,
  directPriceToTCGPlayer = false,
  hasLocations = false,
  deprecated = false,
  backScryfallId,
  isLoadingSkeleton = false,
  setLabel,
  footer,
}: CardItemProps) => {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [isFlipped, setIsFlipped] = useState(false);
  const hasBackFace = Boolean(backScryfallId);
  // Back image is only requested on first flip — avoids bandwidth on grids of DFCs the
  // user never inspects. Once mounted, it stays so subsequent flips are instant.
  const [backRequested, setBackRequested] = useState(false);
  const [backImageLoaded, setBackImageLoaded] = useState(false);
  const [backImageError, setBackImageError] = useState(false);
  const [locationDialogOpen, setLocationDialogOpen] = useState(false);
  const [buyMenuAnchorEl, setBuyMenuAnchorEl] = useState<HTMLElement | null>(null);
  const buyMenuOpen = Boolean(buyMenuAnchorEl);
  const imageRef = useRef<HTMLImageElement>(null);
  const pathname = usePathname();
  const { isLoggedIn, showListPills, showAddTo } = useListsDisplay();

  // Both image URLs are derived from `id`, and React reuses this component when a grid row
  // is handed a different card (a placeholder row swapped for the real one, a page change).
  // Without this the previous card's loaded/errored state latches onto the new image and it
  // never appears. Guarded on the id actually changing so a mount doesn't clobber a load
  // event that already fired.
  const pictureId = imageId ?? id;
  const renderedIdRef = useRef(pictureId);
  useEffect(() => {
    if (renderedIdRef.current === pictureId) return;
    renderedIdRef.current = pictureId;
    setImageLoaded(false);
    setImageError(false);
    setIsFlipped(false);
    setBackRequested(false);
    setBackImageLoaded(false);
    setBackImageError(false);
  }, [pictureId]);
  // Buy-menu mode is mutually exclusive with imageLinksToTCGPlayer; the latter wins to
  // preserve the legacy direct-link behavior for callers that still want it.
  const buyMenuActive = imageOpensBuyMenu && !imageLinksToTCGPlayer;
  const handleImageBuyMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    if (!buyMenuActive) return;
    event.preventDefault();
    event.stopPropagation();
    setBuyMenuAnchorEl(event.currentTarget);
  };
  const handleBuyMenuClose = () => setBuyMenuAnchorEl(null);
  // Per-finish TCG price availability for the BuyOptionsMenu split.
  const hasNormalTcgPrice = Boolean(
    prices?.normal &&
      (prices.normal.market != null ||
        prices.normal.low != null ||
        prices.normal.average != null ||
        prices.normal.high != null),
  );
  const hasFoilTcgPrice = Boolean(
    prices?.foil &&
      (prices.foil.market != null ||
        prices.foil.low != null ||
        prices.foil.average != null ||
        prices.foil.high != null),
  );

  const handleAddLocation = () => {
    if (quantityReg || quantityFoil) {
      setLocationDialogOpen(true);
    }
  };

  const {
    nameIsVisible,
    setIsVisible,
    priceIsVisible,
    quantityIsVisible = false,
    goalProgressIsVisible = false,
    locationsIsVisible = true,
  } = display;

  const hasLocationPills = quantityIsVisible && locationsIsVisible && Boolean(locations && locations.length > 0);
  // The Location item of the "Add to..." menu shows on your own collection, with or without a
  // location made: the dialog can make one (Brian, 2026-12-18, to mirror lists).
  const canAddLocation = isOwnCollection && quantityIsVisible && locationsIsVisible;
  const hasListPills = showListPills && Boolean(lists && lists.length > 0);

  // A goal's missing cards are faded. Hover (desktop) or a long-press (touch) shows them at full brightness.
  const isFaded = goalProgressIsVisible && goalFullyMet === false;
  const longPress = useLongPressReveal(isFaded);

  // Check if we're in a collection view
  // Could be /collections/[userId] or /shared/[token]
  const isCollectionView = pathname?.startsWith('/collections/') || pathname?.startsWith('/shared/');
  
  // Extract userId for /collections/[userId] pattern
  const collectionMatch = pathname?.match(/^\/collections\/(\d+)/);
  const directUserId = collectionMatch ? collectionMatch[1] : null;
  
  // For shared URLs, get userId from sessionStorage (set by SharedCollectionPage)
  const sharedUserId = pathname?.startsWith('/shared/') ? safeSessionStorage.getItem('mtgcb_share_user') : null;
  
  // Use whichever userId is available
  const userId = directUserId || sharedUserId;

  // Create structured price data from the raw API values if not already provided
  const priceData = prices || {
    normal: {
      market: market ? parseFloat(market) : null,
      low: low ? parseFloat(low) : null,
      average: average ? parseFloat(average) : null,
      high: high ? parseFloat(high) : null,
    },
    foil: foil
      ? {
          market: parseFloat(foil),
          low: null,
          average: null,
          high: null,
        }
      : null,
  };

  // Get image URL with cache busting
  const getImageUrl = () => {
    return `https://r2.mtgcollectionbuilder.com/cards/images/normal/${pictureId}.jpg?v=${process.env.NEXT_PUBLIC_IMAGE_CACHE_DATE || '20241220'}`;
  };
  const getBackImageUrl = () => {
    return `https://r2.mtgcollectionbuilder.com/cards/images/normal/${pictureId}b.jpg?v=${process.env.NEXT_PUBLIC_IMAGE_CACHE_DATE || '20241220'}`;
  };

  const handleFlipCard = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setBackRequested(true);
    setIsFlipped((prev) => !prev);
  };

  // Get TCGPlayer affiliate link for this card
  const getTCGPlayerLink = () => {
    // Always generate a link to TCGPlayer - use direct product link if we have tcgplayerId,
    // otherwise search for the card by name
    return generateTCGPlayerLink(tcgplayerId, name);
  };

  // Determine the border radius based on set name
  const getBorderRadius = () => {
    return setName === 'Limited Edition Alpha' ? '7%' : '5%';
  };

  // Handle element click for card navigation
  const handleCardElementClick = (e: React.MouseEvent) => {
    // Stop event from bubbling up to parent elements
    e.stopPropagation();

    if (onClick) {
      onClick();
    }
  };

  const imageAlt = imageLinksToTCGPlayer ? `${name} - Buy on TCGPlayer` : name;

  // Placeholder rows carry a synthetic id, so `${id}.jpg` would 404 and latch the "Image not
  // available" fallback on for whichever real card replaces the row.
  const frontImageContent = isLoadingSkeleton ? (
    <Skeleton
      variant="rectangular"
      width="100%"
      height="100%"
      animation="wave"
      sx={{
        position: 'absolute',
        top: 0,
        left: 0,
        borderRadius: getBorderRadius(),
        backgroundColor: '#22262c',
      }}
    />
  ) : (
    <>
      {!imageLoaded && !imageError && (
        <Skeleton
          variant="rectangular"
          width="100%"
          height="100%"
          animation="wave"
          sx={{
            position: 'absolute',
            top: 0,
            left: 0,
            borderRadius: getBorderRadius(),
            backgroundColor: '#22262c',
          }}
        />
      )}
      {!imageError ? (
        <CardImage
          ref={imageRef}
          src={getImageUrl()}
          loading="lazy"
          alt={imageAlt}
          title={imageAlt}
          setName={setName}
          onLoad={() => setImageLoaded(true)}
          onError={() => setImageError(true)}
          style={{ opacity: imageLoaded ? 1 : 0 }}
        />
      ) : (
        <MissingImageFallback setName={setName}>
          <Typography variant="subtitle2">{name}</Typography>
          <Typography variant="caption">Image not available</Typography>
        </MissingImageFallback>
      )}
    </>
  );

  return (
    <StyledCard
      sx={{
        borderRadius: getBorderRadius(),
      }}
      setName={setName}
      data-testid="card-item"
    >
      <CardImageContainer
        onClick={!imageLinksToTCGPlayer && !href && onClick ? handleCardElementClick : undefined}
        {...longPress.handlers}
        sx={{
          cursor: imageLinksToTCGPlayer ? 'default' : (href || onClick) ? 'pointer' : 'default',
          opacity: isFaded && !longPress.revealed ? 0.5 : 1,
          transition: 'opacity 0.2s ease-in-out',
          position: 'relative',
          // 3D context for the card-flip animation. `perspective` only affects direct
          // descendants, so the rotating wrapper inherits a real 3D space and the flip
          // doesn't collapse into a 2D scale-skew.
          perspective: '1200px',
          // Only real hover devices use :hover. Phones fake it on every tap, which flashed the
          // card bright before opening it; touch uses the long-press above instead.
          '@media (hover: hover)': {
            '&:hover': {
              opacity: 1,
            },
            ...(isFaded && {
              '&:hover::after': {
                opacity: 0,
              },
            }),
          },
          // Add diagonal stripes overlay for incomplete goals
          ...(isFaded && {
              '&::after': {
                content: '""',
                opacity: longPress.revealed ? 0 : 1,
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundImage: `repeating-linear-gradient(
                  45deg,
                  transparent,
                  transparent 10px,
                  rgba(255, 152, 0, 0.2) 10px,
                  rgba(255, 152, 0, 0.2) 20px
                )`,
                pointerEvents: 'none',
                borderRadius: 'inherit',
                transition: 'opacity 0.2s ease-in-out',
              },
            }),
        }}
      >
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            transformStyle: 'preserve-3d',
            transition: 'transform 0.55s cubic-bezier(.4, 0, .2, 1)',
            transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
            willChange: 'transform',
          }}
        >
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
          >
        {isLoadingSkeleton ? (
          frontImageContent
        ) : imageLinksToTCGPlayer ? (
          <Box
            component="a"
            href={getTCGPlayerLink()}
            target="_blank"
            rel="noreferrer"
            title={imageAlt}
            sx={{
              display: 'block',
              width: '100%',
              height: '100%',
              position: 'absolute',
              top: 0,
              left: 0,
              textDecoration: 'none',
              cursor: 'pointer',
            }}
          >
            {frontImageContent}
          </Box>
        ) : buyMenuActive ? (
          <Box
            onClick={handleImageBuyMenuOpen}
            data-testid="card-image-buy-menu-trigger"
            sx={{
              display: 'block',
              width: '100%',
              height: '100%',
              position: 'absolute',
              top: 0,
              left: 0,
              cursor: 'pointer',
            }}
          >
            {frontImageContent}
          </Box>
        ) : href ? (
          <Link
            href={href}
            style={{
              display: 'block',
              width: '100%',
              height: '100%',
              position: 'absolute',
              top: 0,
              left: 0,
              textDecoration: 'none',
            }}
          >
            {frontImageContent}
          </Link>
        ) : (
          frontImageContent
        )}
          </Box>
          {hasBackFace && (
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
                transform: 'rotateY(180deg)',
              }}
            >
              {backRequested && !backImageLoaded && !backImageError && (
                <Skeleton
                  variant="rectangular"
                  width="100%"
                  height="100%"
                  animation="wave"
                  sx={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    borderRadius: getBorderRadius(),
                    backgroundColor: '#22262c',
                  }}
                />
              )}
              {backRequested && !backImageError ? (
                <CardImage
                  src={getBackImageUrl()}
                  loading="lazy"
                  alt={`${name} (back face)`}
                  title={`${name} (back face)`}
                  setName={setName}
                  onLoad={() => setBackImageLoaded(true)}
                  onError={() => setBackImageError(true)}
                  style={{ opacity: backImageLoaded ? 1 : 0 }}
                />
              ) : backImageError ? (
                <MissingImageFallback setName={setName}>
                  <Typography variant="subtitle2">{name}</Typography>
                  <Typography variant="caption">Back face not available</Typography>
                </MissingImageFallback>
              ) : null}
            </Box>
          )}
        </Box>
        {hasBackFace && !imageError && (
          <Box
            component="button"
            type="button"
            onClick={handleFlipCard}
            aria-label={isFlipped ? `Show front of ${name}` : `Show back of ${name}`}
            title={isFlipped ? 'Show front face' : 'Show back face'}
            data-testid="card-flip-button"
            sx={{
              position: 'absolute',
              top: '12%',
              right: '6%',
              zIndex: 2,
              width: 32,
              height: 32,
              minWidth: 32,
              minHeight: 32,
              borderRadius: '50%',
              border: 'none',
              padding: 0,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              backgroundColor: 'rgba(0, 0, 0, 0.55)',
              backdropFilter: 'blur(2px)',
              transition: 'background-color 0.15s ease-in-out, transform 0.15s ease-in-out',
              '&:hover': {
                backgroundColor: 'rgba(0, 0, 0, 0.75)',
                transform: 'scale(1.08)',
              },
              '&:focus-visible': {
                outline: '2px solid #ffffff',
                outlineOffset: 2,
              },
            }}
          >
            <CachedIcon
              sx={{
                fontSize: 18,
                transition: 'transform 0.25s ease-in-out',
                transform: isFlipped ? 'rotate(180deg)' : 'rotate(0deg)',
              }}
            />
          </Box>
        )}
      </CardImageContainer>

      {(nameIsVisible || setIsVisible || priceIsVisible || quantityIsVisible || goalProgressIsVisible || footer) && (
        <CardContent
          sx={{
            p: 1,
            '&:last-child': { pb: 1 },
            flexGrow: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-start',
          }}
        >
          {quantityIsVisible && (quantityReg !== undefined || quantityFoil !== undefined) && (
            <Box sx={{ mb: 1 }}>
              <EditableCardQuantity
                cardId={parseInt(id)}
                cardName={name}
                quantityReg={quantityReg || 0}
                quantityFoil={quantityFoil || 0}
                canBeFoil={canBeFoil}
                canBeNonFoil={canBeNonFoil}
                readOnly={!isOwnCollection}
              />
            </Box>
          )}

          {goalProgressIsVisible && (goalTargetQuantityReg || goalTargetQuantityFoil || goalTargetQuantityAll) && (
            <Box sx={{ mt: -0.5, mb: 0.5, display: 'flex', justifyContent: 'center' }}>
              <GoalStatusDisplay
                card={
                  {
                    id,
                    name,
                    goalTargetQuantityReg,
                    goalTargetQuantityFoil,
                    goalTargetQuantityAll,
                    goalRegNeeded,
                    goalFoilNeeded,
                    goalAllNeeded,
                    goalFullyMet,
                    goalMetByOtherSets,
                    goalContributingVersions,
                  } as any
                }
              />
            </Box>
          )}

          {nameIsVisible && (
            href ? (
              <Link href={href} style={{ textDecoration: 'none', color: 'inherit' }}>
                <Typography
                  variant="h6"
                  noWrap
                  title={name}
                  data-testid="card-name"
                  sx={{
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    maxWidth: '100%',
                    cursor: 'pointer',
                    '&:hover': {
                      textDecoration: 'underline',
                    },
                    fontSize: '1.25rem',
                    '@container card (max-width: 300px)': {
                      fontSize: '1.125rem',
                    },
                    '@container card (max-width: 250px)': {
                      fontSize: '1.0625rem',
                    },
                    '@container card (max-width: 200px)': {
                      fontSize: '1rem',
                    },
                  }}
                >
                  {name}
                </Typography>
              </Link>
            ) : (
              <Typography
                variant="h6"
                noWrap
                title={name}
                onClick={onClick ? handleCardElementClick : undefined}
                data-testid="card-name"
                sx={{
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: '100%',
                  cursor: onClick ? 'pointer' : 'default',
                  '&:hover': {
                    textDecoration: onClick ? 'underline' : 'none',
                  },
                  fontSize: '1.25rem',
                  '@container card (max-width: 300px)': {
                    fontSize: '1.125rem',
                  },
                  '@container card (max-width: 250px)': {
                    fontSize: '1.0625rem',
                  },
                  '@container card (max-width: 200px)': {
                    fontSize: '1rem',
                  },
                }}
              >
                {name}
              </Typography>
            )
          )}

          {deprecated && (
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 0.5 }}>
              <DeprecatedUpdateIndicator userId={userId} cardId={id} />
            </Box>
          )}

          {setIsVisible && (
            <Typography
              variant="body2"
              noWrap
              display="block"
              sx={{
                opacity: 0.8,
                fontStyle: 'italic',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: '100%',
                fontSize: '0.875rem',
                '@container card (max-width: 300px)': {
                  fontSize: '0.8125rem',
                },
                '@container card (max-width: 250px)': {
                  fontSize: '0.8125rem',
                },
                '@container card (max-width: 200px)': {
                  fontSize: '0.8125rem',
                },
              }}
            >
              {setLabel ? (
                setLabel
              ) : setName && setSlug ? (
                <Link
                  href={isCollectionView && userId ? getCollectionSetUrl(parseInt(userId), setSlug, goalId) : `/browse/sets/${setSlug}`}
                  style={{
                    color: 'inherit',
                    textDecoration: 'none',
                  }}
                  onClick={(e) => e.stopPropagation()} // Prevent card click when clicking set link
                >
                  <Box
                    component="span"
                    sx={{
                      '&:hover': {
                        textDecoration: 'underline',
                        color: (theme) => theme.palette.primary.main,
                      },
                      cursor: 'pointer',
                    }}
                  >
                    {setName}
                  </Box>
                </Link>
              ) : (
                setName || 'Unknown Set'
              )}
              {!setLabel && ` #${collectorNumber || '??'}`}
            </Typography>
          )}

          {priceIsVisible && (
            <Box sx={{ mt: 0.5 }}>
              <CardPrice
                prices={priceData}
                isLoading={false}
                priceType={priceType}
                cardId={id}
                cardName={name}
                tcgplayerId={tcgplayerId}
                directToTCGPlayer={directPriceToTCGPlayer}
                cardKingdomUrl={cardKingdomUrl}
                cardKingdomFoilUrl={cardKingdomFoilUrl}
                journeysEndUrl={journeysEndUrl}
                journeysEndFoilUrl={journeysEndFoilUrl}
                hideViewCardOption={hideViewCardOption}
              />
            </Box>
          )}

          {footer}

          {!footer && !isLoadingSkeleton && (hasLocationPills || hasListPills || showAddTo) && (
            <Box
              data-testid="card-add-to-row"
              sx={{ mt: 1, display: 'flex', flexWrap: 'wrap', gap: 0.5, justifyContent: 'center' }}
            >
              {hasLocationPills && (
                <CardLocationPills
                  cardId={parseInt(id)}
                  cardName={name}
                  setName={setName}
                  totalQuantityReg={quantityReg || 0}
                  totalQuantityFoil={quantityFoil || 0}
                  canBeFoil={canBeFoil}
                  canBeNonFoil={canBeNonFoil}
                  locations={locations}
                  align="center"
                  isOwnCollection={isOwnCollection}
                  inline
                />
              )}
              {isLoggedIn && (
                <CardListsControl
                  card={{ id: parseInt(id), name, setName, collectorNumber, canBeFoil, canBeNonFoil }}
                  lists={lists}
                  showPills={showListPills}
                  showAdd={showAddTo}
                  addLabel="Add to..."
                  hasOtherPills={hasLocationPills}
                  onAddLocation={canAddLocation ? handleAddLocation : undefined}
                  locationDisabled={!quantityReg && !quantityFoil}
                />
              )}
            </Box>
          )}

        </CardContent>
      )}

      {locationDialogOpen && (
        <AddCardLocationsDialog
          open={locationDialogOpen}
          onClose={() => setLocationDialogOpen(false)}
          cardId={parseInt(id)}
          cardName={name}
          setName={setName}
          totalQuantityReg={quantityReg || 0}
          totalQuantityFoil={quantityFoil || 0}
          canBeFoil={canBeFoil}
          canBeNonFoil={canBeNonFoil}
        />
      )}
      {buyMenuActive && (
        <BuyOptionsMenu
          anchorEl={buyMenuAnchorEl}
          open={buyMenuOpen}
          onClose={handleBuyMenuClose}
          cardId={id}
          cardName={name}
          tcgplayerId={tcgplayerId}
          tcgHasRegular={hasNormalTcgPrice}
          tcgHasFoil={hasFoilTcgPrice}
          cardKingdomUrl={cardKingdomUrl}
          cardKingdomFoilUrl={cardKingdomFoilUrl}
          journeysEndUrl={journeysEndUrl}
          journeysEndFoilUrl={journeysEndFoilUrl}
          hideViewCardOption={hideViewCardOption}
        />
      )}
    </StyledCard>
  );
};

const CardItem = React.memo(CardItemComponent, (prevProps, nextProps) => {
  // Skip re-render if all relevant props are the same

  // Compare locations array if locations are visible
  const locationsEqual =
    !prevProps.display?.locationsIsVisible ||
    JSON.stringify(prevProps.locations) === JSON.stringify(nextProps.locations);
  const listsEqual = JSON.stringify(prevProps.lists) === JSON.stringify(nextProps.lists);

  return (
    prevProps.id === nextProps.id &&
    prevProps.imageId === nextProps.imageId &&
    prevProps.name === nextProps.name &&
    prevProps.quantityReg === nextProps.quantityReg &&
    prevProps.quantityFoil === nextProps.quantityFoil &&
    prevProps.isOwnCollection === nextProps.isOwnCollection &&
    prevProps.priceType === nextProps.priceType &&
    locationsEqual &&
    listsEqual &&
    prevProps.hasLocations === nextProps.hasLocations &&
    prevProps.setLabel === nextProps.setLabel &&
    prevProps.footer === nextProps.footer &&
    // Deep compare display settings
    prevProps.display?.nameIsVisible === nextProps.display?.nameIsVisible &&
    prevProps.display?.setIsVisible === nextProps.display?.setIsVisible &&
    prevProps.display?.priceIsVisible === nextProps.display?.priceIsVisible &&
    prevProps.display?.quantityIsVisible === nextProps.display?.quantityIsVisible &&
    prevProps.display?.goalProgressIsVisible === nextProps.display?.goalProgressIsVisible &&
    prevProps.display?.locationsIsVisible === nextProps.display?.locationsIsVisible &&
    // Compare prices if they're visible
    (!prevProps.display?.priceIsVisible ||
      (prevProps.market === nextProps.market &&
        prevProps.low === nextProps.low &&
        prevProps.average === nextProps.average &&
        prevProps.high === nextProps.high &&
        prevProps.foil === nextProps.foil)) &&
    // Compare goal progress if visible
    (!prevProps.display?.goalProgressIsVisible ||
      (prevProps.goalTargetQuantityReg === nextProps.goalTargetQuantityReg &&
        prevProps.goalTargetQuantityFoil === nextProps.goalTargetQuantityFoil &&
        prevProps.goalTargetQuantityAll === nextProps.goalTargetQuantityAll &&
        prevProps.goalRegMet === nextProps.goalRegMet &&
        prevProps.goalFoilMet === nextProps.goalFoilMet &&
        prevProps.goalAllMet === nextProps.goalAllMet &&
        prevProps.goalFullyMet === nextProps.goalFullyMet &&
        prevProps.goalRegNeeded === nextProps.goalRegNeeded &&
        prevProps.goalFoilNeeded === nextProps.goalFoilNeeded &&
        prevProps.goalAllNeeded === nextProps.goalAllNeeded))
  );
});

// Styled components
interface CardElementProps {
  setName?: string;
}

const StyledCard = styled(Card, {
  shouldForwardProp: (prop) => prop !== 'setName',
})<CardElementProps>(({ theme, setName }) => ({
  height: '100%',
  width: '100%',
  maxWidth: '100%',
  display: 'flex',
  flexDirection: 'column',
  backgroundColor: theme.palette.background.paper,
  textAlign: 'center', // Ensure text is centered like original
  borderRadius: setName === 'Limited Edition Alpha' ? '7%' : '5%',
  overflow: 'hidden',
  boxShadow: theme.shadows[3],
  // Set as a container for container queries
  containerType: 'inline-size',
  containerName: 'card',

  // Add specific mobile constraints
  [theme.breakpoints.down('sm')]: {
    maxWidth: '100%',
    width: '100%',
  },
}));

const CardImageContainer = styled(Box)(({ theme }) => ({
  position: 'relative',
  paddingTop: '139.3%', // Aspect ratio of a magic card (680/488)
  overflow: 'hidden',

  // Add specific mobile constraint
  [theme.breakpoints.down('sm')]: {
    maxWidth: '100vw',
    width: '100%',
  },
}));

interface CardImageProps {
  setName?: string;
}

const CardImage = styled('img')<CardImageProps>(({ theme, setName }) => ({
  position: 'absolute',
  top: 0,
  left: 0,
  width: '100%',
  maxWidth: '100%',
  height: '100%',
  objectFit: 'contain',
  transition: 'opacity 0.7s ease-in-out',
  borderRadius: setName === 'Limited Edition Alpha' ? '7%' : '5%',

  // Add specific mobile constraints
  [theme.breakpoints.down('sm')]: {
    maxWidth: '100%',
    width: '100%',
  },
}));

const MissingImageFallback = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'setName',
})<CardElementProps>(({ theme, setName }) => ({
  position: 'absolute',
  top: 0,
  left: 0,
  width: '100%',
  maxWidth: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  alignItems: 'center',
  backgroundColor: theme.palette.background.default,
  border: `1px solid ${theme.palette.divider}`,
  borderRadius: setName === 'Limited Edition Alpha' ? '7%' : '5%',
  padding: theme.spacing(2),
  textAlign: 'center',
  boxSizing: 'border-box',
  overflow: 'hidden',
  '& .MuiTypography-subtitle2': {
    marginBottom: theme.spacing(1),
    fontWeight: 'bold',
    maxWidth: '90%',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  '& .MuiTypography-caption': {
    opacity: 0.7,
  },

  // Match mobile constraints
  [theme.breakpoints.down('sm')]: {
    maxWidth: '100%',
    width: '100%',
  },
}));

export default CardItem;
