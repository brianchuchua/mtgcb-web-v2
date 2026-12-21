'use client';

import {
  Article as ArticleIcon,
  BarChart as BarChartIcon,
  ContactSupport as ContactIcon,
  Dashboard as DashboardIcon,
  Analytics as DraftHelperIcon,
  Launch as ExportIcon,
  HelpOutline as FAQIcon,
  Favorite as FavoriteIcon,
  FlagOutlined as RoadmapIcon,
  History as HistoryIcon,
  Home as HomeIcon,
  SaveAlt as ImportIcon,
  Iso as IsoIcon,
  ImportContacts as LibraryIcon,
  ListAlt as ListAltIcon,
  Newspaper as NewsIcon,
  DeleteForever as ResetIcon,
  PublishedWithChanges as PublishedWithChangesIcon,
  Style as StyleIcon,
  Storage as TemplateIcon,
  Timeline as TimelineIcon,
  Tune as TuneIcon,
  ViewModule,
  Warning as WarningIcon,
} from '@mui/icons-material';
import { AutoStories as BinderIcon, SportsEsports as GameIcon } from '@mui/icons-material';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulleted';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import {
  Box,
  Collapse,
  Divider,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
} from '@mui/material';
import { styled } from '@mui/material/styles';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { SearchForms } from '@/components/layout/Dashboard/components/shared/SearchForms';
import { useDashboardContext } from '@/components/layout/Dashboard/context/DashboardContext';
import { Link } from '@/components/ui/link';
import { useAuth } from '@/hooks/useAuth';

interface SidenavItemsProps {
  onNavigate?: () => void;
}

export const SidenavItems = ({ onNavigate }: SidenavItemsProps) => {
  const pathname = usePathname();
  const { isAuthenticated, user } = useAuth();
  const { isMainSectionExpanded, setMainSectionExpanded } = useDashboardContext();
  const [isCollectionMenuOpen, setIsCollectionMenuOpen] = useState(false);
  const [isResourcesMenuOpen, setIsResourcesMenuOpen] = useState(false);
  const [isDangerZoneOpen, setIsDangerZoneOpen] = useState(false);

  const toggleNavExpanded = () => {
    setMainSectionExpanded(!isMainSectionExpanded);
  };

  const handleClick = () => {
    if (onNavigate) {
      onNavigate();
    }
  };

  const handleHomeClick = () => {
    setIsCollectionMenuOpen(false);
    setIsResourcesMenuOpen(false);
    handleClick();
  };

  const handleCollectionClick = () => {
    setIsCollectionMenuOpen(false);
    setIsResourcesMenuOpen(false);
    handleClick();
  };

  const handleBrowseClick = () => {
    setIsCollectionMenuOpen(false);
    setIsResourcesMenuOpen(false);
    handleClick();
  };

  const handleResourceClick = () => {
    // Don't close the menu when clicking items inside it
    handleClick();
  };

  // Auto-open collection menu when on collection-related pages
  useEffect(() => {
    const isOnCollectionPage =
      pathname === '/goals' ||
      pathname?.startsWith('/goals/') ||
      pathname === '/lists' ||
      pathname?.startsWith('/lists/') ||
      pathname?.startsWith('/locations') ||
      pathname === '/export' ||
      pathname === '/import' ||
      pathname === '/history' ||
      /^\/collections\/\d+\/migrate$/.test(pathname ?? '') ||
      pathname === '/reset-collection';

    const isOnResourcesPage =
      pathname === '/news' ||
      pathname === '/roadmap' ||
      pathname === '/changelog' ||
      pathname === '/faq' ||
      pathname === '/contact' ||
      pathname === '/binder-templates' ||
      pathname === '/draft-helper' ||
      pathname === '/draft-cubes' ||
      pathname === '/iconic-impact';

    if (isOnCollectionPage && isAuthenticated && user?.userId) {
      setIsCollectionMenuOpen(true);
    }

    if (isOnResourcesPage) {
      setIsResourcesMenuOpen(true);
    }
  }, [pathname, isAuthenticated, user?.userId]);

  return (
    <SidenavContainer>
      <ScrollableContent>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            px: 2,
            py: 1,
            cursor: 'pointer',
            backgroundColor: (theme) => theme.palette.background.paper,
            minHeight: '64px',
            height: '64px',
          }}
          onClick={toggleNavExpanded}
        >
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <ListAltIcon color="primary" sx={{ mr: 1.5 }} />
            <Typography variant="subtitle1" fontWeight="medium">
              Main Menu
            </Typography>
          </Box>
          <IconButton
            onClick={(e) => {
              e.stopPropagation(); // Prevent the Box onClick from firing
              toggleNavExpanded();
            }}
            size="small"
            aria-label={isMainSectionExpanded ? 'Collapse navigation' : 'Expand navigation'}
          >
            {isMainSectionExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          </IconButton>
        </Box>
        <Divider />
        {/* Collapsible navigation menu */}
        <Collapse in={isMainSectionExpanded} timeout="auto">
          <List disablePadding>
            <ListItem disablePadding>
              <ListItemButton component={Link} href="/" selected={pathname === '/'} onClick={handleHomeClick}>
                <ListItemIcon>
                  <HomeIcon />
                </ListItemIcon>
                <ListItemText primary="Home" />
              </ListItemButton>
            </ListItem>

            <ListItem disablePadding>
              <ListItemButton
                component={Link}
                href="/browse"
                selected={pathname.startsWith('/browse')}
                onClick={handleBrowseClick}
              >
                <ListItemIcon>
                  <DashboardIcon />
                </ListItemIcon>
                <ListItemText primary="Browse" />
              </ListItemButton>
            </ListItem>

            {isAuthenticated && user?.userId && (
              <>
                <ListItem disablePadding>
                  <ListItemButton
                    component={Link}
                    href={`/collections/${user.userId}`}
                    selected={pathname?.startsWith(`/collections/${user.userId}`)}
                    onClick={handleCollectionClick}
                  >
                    <ListItemIcon>
                      <LibraryIcon />
                    </ListItemIcon>
                    <ListItemText primary="Collection" />
                  </ListItemButton>
                </ListItem>

                <ListItem disablePadding>
                  <ListItemButton
                    component={Link}
                    href="/collections/edit-cards"
                    selected={pathname?.startsWith('/collections/edit-cards')}
                    onClick={handleClick}
                  >
                    <ListItemIcon>
                      <IsoIcon />
                    </ListItemIcon>
                    <ListItemText primary="Add or Remove Cards" />
                  </ListItemButton>
                </ListItem>

                <ListItem disablePadding>
                  <ListItemButton
                    onClick={() => setIsCollectionMenuOpen(!isCollectionMenuOpen)}
                    selected={
                      pathname === '/goals' ||
                      pathname?.startsWith('/goals/') ||
                      pathname === '/lists' ||
                      pathname?.startsWith('/lists/') ||
                      pathname?.startsWith('/locations') ||
                      pathname === '/export' ||
                      pathname === '/import' ||
                      pathname === '/history' ||
                      /^\/collections\/\d+\/migrate$/.test(pathname ?? '') ||
                      pathname === '/reset-collection'
                    }
                  >
                    <ListItemIcon>
                      <TuneIcon />
                    </ListItemIcon>
                    <ListItemText primary="Manage Collection" />
                    {isCollectionMenuOpen ? (
                      <ExpandLessIcon sx={{ mr: '5px' }} />
                    ) : (
                      <ExpandMoreIcon sx={{ mr: '5px' }} />
                    )}
                  </ListItemButton>
                </ListItem>
              </>
            )}

            {isAuthenticated && user?.userId && (
              <Collapse in={isCollectionMenuOpen} timeout="auto">
                <List component="div" disablePadding>
                  <ListItem disablePadding>
                    <ListItemButton
                      component={Link}
                      href="/goals"
                      selected={pathname === '/goals' || pathname?.startsWith('/goals/')}
                      onClick={handleClick}
                      sx={{ pl: 4 }}
                    >
                      <ListItemIcon>
                        <BarChartIcon />
                      </ListItemIcon>
                      <ListItemText primary="Goals" />
                    </ListItemButton>
                  </ListItem>
                  <ListItem disablePadding>
                    <ListItemButton
                      component={Link}
                      href="/locations"
                      selected={pathname === '/locations' || pathname?.startsWith('/locations/')}
                      onClick={handleClick}
                      sx={{ pl: 4 }}
                    >
                      <ListItemIcon>
                        <BinderIcon />
                      </ListItemIcon>
                      <ListItemText primary="Locations" />
                    </ListItemButton>
                  </ListItem>
                  <ListItem disablePadding>
                    <ListItemButton
                      component={Link}
                      href="/lists"
                      selected={pathname === '/lists' || pathname?.startsWith('/lists/')}
                      onClick={handleClick}
                      sx={{ pl: 4 }}
                      data-testid="sidenav-lists"
                    >
                      <ListItemIcon>
                        <FormatListBulletedIcon />
                      </ListItemIcon>
                      <ListItemText primary="Lists" />
                    </ListItemButton>
                  </ListItem>
                  {/* <ListItem disablePadding>
                    <ListItemButton disabled sx={{ pl: 4 }}>
                      <ListItemIcon>
                        <StyleIcon
                          sx={{
                            transform: 'scaleY(-1)',
                            transformOrigin: 'center',
                          }}
                        />
                      </ListItemIcon>
                      <ListItemText primary="Decks (In Development)" />
                    </ListItemButton>
                  </ListItem> */}
                  <ListItem disablePadding>
                    <ListItemButton
                      component={Link}
                      href="/import"
                      selected={pathname === '/import'}
                      onClick={handleClick}
                      sx={{ pl: 4 }}
                    >
                      <ListItemIcon>
                        <ImportIcon />
                      </ListItemIcon>
                      <ListItemText primary="Import" />
                    </ListItemButton>
                  </ListItem>
                  <ListItem disablePadding>
                    <ListItemButton
                      component={Link}
                      href="/export"
                      selected={pathname === '/export'}
                      onClick={handleClick}
                      sx={{ pl: 4 }}
                    >
                      <ListItemIcon>
                        <ExportIcon />
                      </ListItemIcon>
                      <ListItemText primary="Export" />
                    </ListItemButton>
                  </ListItem>
                  <ListItem disablePadding>
                    <ListItemButton
                      component={Link}
                      href="/history"
                      selected={pathname === '/history'}
                      onClick={handleClick}
                      sx={{ pl: 4 }}
                    >
                      <ListItemIcon>
                        <HistoryIcon />
                      </ListItemIcon>
                      <ListItemText primary="History" />
                    </ListItemButton>
                  </ListItem>
                  <ListItem disablePadding>
                    <ListItemButton
                      component={Link}
                      href={`/collections/${user.userId}/migrate`}
                      selected={pathname === `/collections/${user.userId}/migrate`}
                      onClick={handleClick}
                      sx={{ pl: 4 }}
                    >
                      <ListItemIcon>
                        <PublishedWithChangesIcon />
                      </ListItemIcon>
                      <ListItemText primary="Update Cards" />
                    </ListItemButton>
                  </ListItem>
                  <ListItem disablePadding>
                    <ListItemButton onClick={() => setIsDangerZoneOpen(!isDangerZoneOpen)} sx={{ pl: 4 }}>
                      <ListItemIcon>
                        <WarningIcon />
                      </ListItemIcon>
                      <ListItemText primary="Danger Zone" />
                      {isDangerZoneOpen ? <ExpandLessIcon sx={{ mr: '5px' }} /> : <ExpandMoreIcon sx={{ mr: '5px' }} />}
                    </ListItemButton>
                  </ListItem>
                  <Collapse in={isDangerZoneOpen} timeout="auto">
                    <List component="div" disablePadding>
                      <ListItem disablePadding>
                        <ListItemButton
                          component={Link}
                          href="/reset-collection"
                          selected={pathname === '/reset-collection'}
                          onClick={handleClick}
                          sx={{ pl: 6 }}
                        >
                          <ListItemIcon>
                            <ResetIcon />
                          </ListItemIcon>
                          <ListItemText primary="Reset Collection" />
                        </ListItemButton>
                      </ListItem>
                    </List>
                  </Collapse>
                </List>
              </Collapse>
            )}

            <ListItem disablePadding>
              <ListItemButton
                onClick={() => setIsResourcesMenuOpen(!isResourcesMenuOpen)}
                selected={
                  pathname === '/news' ||
                  pathname === '/roadmap' ||
                  pathname === '/changelog' ||
                  pathname === '/faq' ||
                  pathname === '/contact' ||
                  pathname === '/binder-templates' ||
                  pathname === '/draft-helper' ||
                  pathname === '/draft-cubes' ||
                  pathname === '/iconic-impact'
                }
              >
                <ListItemIcon>
                  <ArticleIcon />
                </ListItemIcon>
                <ListItemText primary="Resources" />
                {isResourcesMenuOpen ? <ExpandLessIcon sx={{ mr: '5px' }} /> : <ExpandMoreIcon sx={{ mr: '5px' }} />}
              </ListItemButton>
            </ListItem>

            <Collapse in={isResourcesMenuOpen} timeout="auto">
              <List component="div" disablePadding>
                <ListItem disablePadding>
                  <ListItemButton
                    component={Link}
                    href="/news"
                    selected={pathname === '/news'}
                    onClick={handleResourceClick}
                    sx={{ pl: 4 }}
                  >
                    <ListItemIcon>
                      <NewsIcon />
                    </ListItemIcon>
                    <ListItemText primary="News" />
                  </ListItemButton>
                </ListItem>
                <ListItem disablePadding>
                  <ListItemButton
                    component={Link}
                    href="/roadmap"
                    selected={pathname === '/roadmap'}
                    onClick={handleResourceClick}
                    sx={{ pl: 4 }}
                  >
                    <ListItemIcon>
                      <RoadmapIcon />
                    </ListItemIcon>
                    <ListItemText primary="Roadmap" />
                  </ListItemButton>
                </ListItem>
                <ListItem disablePadding>
                  <ListItemButton
                    component={Link}
                    href="/changelog"
                    selected={pathname === '/changelog'}
                    onClick={handleResourceClick}
                    sx={{ pl: 4 }}
                  >
                    <ListItemIcon>
                      <TimelineIcon />
                    </ListItemIcon>
                    <ListItemText primary="Changelog" />
                  </ListItemButton>
                </ListItem>
                <ListItem disablePadding>
                  <ListItemButton
                    component={Link}
                    href="/faq"
                    selected={pathname === '/faq'}
                    onClick={handleResourceClick}
                    sx={{ pl: 4 }}
                  >
                    <ListItemIcon>
                      <FAQIcon />
                    </ListItemIcon>
                    <ListItemText primary="FAQ" />
                  </ListItemButton>
                </ListItem>
                <ListItem disablePadding>
                  <ListItemButton
                    component={Link}
                    href="/contact"
                    selected={pathname === '/contact'}
                    onClick={handleResourceClick}
                    sx={{ pl: 4 }}
                  >
                    <ListItemIcon>
                      <ContactIcon />
                    </ListItemIcon>
                    <ListItemText primary="Contact" />
                  </ListItemButton>
                </ListItem>
                <ListItem disablePadding>
                  <ListItemButton
                    component={Link}
                    href="/binder-templates"
                    selected={pathname === '/binder-templates'}
                    onClick={handleResourceClick}
                    sx={{ pl: 4 }}
                  >
                    <ListItemIcon>
                      <TemplateIcon />
                    </ListItemIcon>
                    <ListItemText primary="Binder Templates" />
                  </ListItemButton>
                </ListItem>
                <ListItem disablePadding>
                  <ListItemButton
                    component={Link}
                    href="/draft-helper"
                    selected={pathname === '/draft-helper'}
                    onClick={handleResourceClick}
                    sx={{ pl: 4 }}
                  >
                    <ListItemIcon>
                      <DraftHelperIcon />
                    </ListItemIcon>
                    <ListItemText primary="Draft Helper" />
                  </ListItemButton>
                </ListItem>
                <ListItem disablePadding>
                  <ListItemButton
                    component={Link}
                    href="/draft-cubes"
                    selected={pathname === '/draft-cubes'}
                    onClick={handleResourceClick}
                    sx={{ pl: 4 }}
                  >
                    <ListItemIcon>
                      <ViewModule />
                    </ListItemIcon>
                    <ListItemText primary="Draft Cubes" />
                  </ListItemButton>
                </ListItem>
                <ListItem disablePadding>
                  <ListItemButton
                    component={Link}
                    href="/iconic-impact"
                    selected={pathname === '/iconic-impact'}
                    onClick={handleResourceClick}
                    sx={{ pl: 4 }}
                  >
                    <ListItemIcon>
                      <GameIcon />
                    </ListItemIcon>
                    <ListItemText primary="Iconic Impact" />
                  </ListItemButton>
                </ListItem>
              </List>
            </Collapse>

            <ListItem disablePadding>
              <ListItemButton component={Link} href="/patrons" selected={pathname === '/patrons'} onClick={handleClick}>
                <ListItemIcon>
                  <FavoriteIcon />
                </ListItemIcon>
                <ListItemText primary="Support Us" />
              </ListItemButton>
            </ListItem>
          </List>
        </Collapse>

        <Divider />
        <SearchForms />
      </ScrollableContent>
    </SidenavContainer>
  );
};

// Create a container for the entire sidenav content
const SidenavContainer = styled(Box)(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  height: '100vh', // Take full viewport height
  position: 'relative',
  overflow: 'hidden',
}));

// Create a scrollable container for the content
const ScrollableContent = styled(Box)(({ theme }) => ({
  flexGrow: 1,
  overflow: 'auto',
  height: '100%',
  // Default scrollbar is shown
}));
