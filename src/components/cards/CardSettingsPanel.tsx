'use client';

import SettingsIcon from '@mui/icons-material/Settings';
import {
  Box,
  Chip,
  Divider,
  FormControl,
  FormControlLabel,
  FormGroup,
  IconButton,
  Paper,
  Popover,
  Slider,
  Switch,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { alpha, styled } from '@mui/material/styles';
import React, { useState } from 'react';

export interface CardSetting {
  key: string;
  label: string;
  isVisible: boolean;
  setVisibility: (isVisible: boolean) => void;
  type?: 'toggle';
}

export interface CardSelectSetting {
  key: string;
  label: string;
  value: number;
  setValue: (value: number) => void;
  options: { value: number; label: string }[];
  type: 'select';
}

export interface CardSliderSetting {
  key: string;
  label: string;
  value: number;
  setValue: (value: number) => void;
  min: number;
  max: number;
  step: number;
  type: 'slider';
}

export type CardSettingType = CardSetting | CardSelectSetting | CardSliderSetting;

export interface CardSettingGroup {
  label: string;
  settings: CardSettingType[];
  type: 'toggle' | 'select' | 'slider';
  // Drawn under the group's settings. The price group carries the currency dropdown here.
  extra?: React.ReactNode;
}

interface CardSettingsPanelProps {
  settingGroups: CardSettingGroup[];
  panelId: string;
  panelTitle?: string;
  contentType?: 'cards' | 'sets';
}

const CardSettingsPanel: React.FC<CardSettingsPanelProps> = ({
  settingGroups,
  panelId,
  contentType = 'cards',
  panelTitle,
}) => {
  // Determine the panel title based on content type and view mode
  const derivedPanelTitle =
    panelTitle ||
    (contentType === 'cards'
      ? panelId.includes('Table')
        ? 'Card Table Settings'
        : 'Card Display Settings'
      : panelId.includes('Table')
        ? 'Set Table Settings'
        : 'Set Display Settings');
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const theme = useTheme();

  const handleSettingsButtonClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleCloseSettingsMenu = () => {
    setAnchorEl(null);
  };

  const open = Boolean(anchorEl);

  return (
    <>
      <Tooltip title={derivedPanelTitle}>
        <IconButton
          size="small"
          aria-controls={open ? panelId : undefined}
          aria-haspopup="true"
          onClick={handleSettingsButtonClick}
          sx={{
            transition: 'all 0.2s ease',
            '&:hover': {
              backgroundColor: alpha(theme.palette.primary.main, 0.1),
              transform: 'rotate(30deg)',
            },
          }}
        >
          <SettingsIcon color="action" />
        </IconButton>
      </Tooltip>
      <Popover
        id={panelId}
        open={open}
        anchorEl={anchorEl}
        onClose={handleCloseSettingsMenu}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'center',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'center',
        }}
        elevation={3}
        disableScrollLock={true}
        sx={{
          '& .MuiPaper-root': {
            overflow: 'visible',
            borderRadius: 2,
            boxShadow: `0 6px 16px 0 ${alpha(theme.palette.common.black, 0.12)}`,
            '&:before': {
              content: '""',
              display: 'block',
              position: 'absolute',
              top: -10,
              left: '50%',
              transform: 'translateX(-50%) rotate(45deg)',
              width: 20,
              height: 20,
              backgroundColor: theme.palette.background.paper,
              zIndex: 0,
            },
          },
        }}
      >
        <SettingsPanelContent>
          <SettingsHeader>
            <Typography variant="subtitle1" fontWeight={600} color="primary">
              {derivedPanelTitle}
            </Typography>
          </SettingsHeader>

          <Divider sx={{ mb: 2 }} />

          <Box
            sx={{
              maxHeight: 'calc(100vh - 200px)',
              overflowY: 'auto',
              overflowX: 'hidden',
            }}
          >
            <FormControl component="fieldset" sx={{ width: '100%' }}>
              {settingGroups.map((settingGroup) => {
              return (
                <FormGroup key={settingGroup.label}>
                  <GroupHeader>
                    <Typography variant="body2" fontWeight={500} color="text.secondary">
                      {settingGroup.label}
                    </Typography>
                  </GroupHeader>

                  <SettingsGrid>
                    {settingGroup.type === 'toggle'
                      ? // Toggle switch controls for visibility settings
                        (settingGroup.settings as CardSetting[]).map((setting) => (
                          <FormControlLabel
                            key={setting.key}
                            control={
                              <Switch
                                color="primary"
                                size="small"
                                checked={setting.isVisible}
                                onChange={() => setting.setVisibility(!setting.isVisible)}
                                sx={{
                                  '& .MuiSwitch-switchBase.Mui-checked': {
                                    color: theme.palette.primary.main,
                                  },
                                  '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                                    backgroundColor: alpha(theme.palette.primary.main, 0.5),
                                  },
                                }}
                              />
                            }
                            label={
                              <Typography variant="body2" sx={{ fontWeight: 400 }}>
                                {setting.label}
                              </Typography>
                            }
                            sx={{
                              margin: 0,
                              py: 0.75,
                              px: 1,
                              borderRadius: 1,
                              '&:hover': {
                                backgroundColor: alpha(theme.palette.primary.main, 0.04),
                              },
                            }}
                          />
                        ))
                      : settingGroup.type === 'select'
                        ? // Select controls for numeric settings
                          (settingGroup.settings as CardSelectSetting[]).map((setting) => (
                            <Box key={setting.key} sx={{ py: 0.75, px: 1 }}>
                              {/* Only render the label Typography if the label is not empty */}
                              {setting.label && (
                                <Typography variant="body2" sx={{ fontWeight: 400, mb: 0.5 }}>
                                  {setting.label}
                                </Typography>
                              )}
                              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                {setting.options.map((option) => (
                                  <Chip
                                    key={option.value}
                                    label={option.label}
                                    clickable
                                    color={setting.value === option.value ? 'primary' : 'default'}
                                    onClick={() => setting.setValue(option.value)}
                                    size="small"
                                    sx={{
                                      borderRadius: 1,
                                      fontWeight: setting.value === option.value ? 500 : 400,
                                    }}
                                  />
                                ))}
                              </Box>
                            </Box>
                          ))
                        : // Slider controls
                          (settingGroup.settings as CardSliderSetting[]).map((setting) => (
                            <Box key={setting.key} sx={{ py: 0.75, px: 1 }}>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                                <Typography variant="body2" sx={{ fontWeight: 400 }}>
                                  {setting.label}
                                </Typography>
                              </Box>
                              <Slider
                                value={setting.value}
                                onChange={(_, newValue) => setting.setValue(newValue as number)}
                                min={setting.min}
                                max={setting.max}
                                step={setting.step}
                                size="small"
                                sx={{
                                  mt: 1,
                                  '& .MuiSlider-thumb': {
                                    width: 14,
                                    height: 14,
                                  },
                                }}
                              />
                            </Box>
                          ))}
                  </SettingsGrid>
                  {settingGroup.extra && <Box sx={{ pt: 1.5, pb: 1, px: 1 }}>{settingGroup.extra}</Box>}
                </FormGroup>
              );
            })}
          </FormControl>
          </Box>
        </SettingsPanelContent>
      </Popover>
    </>
  );
};

const SettingsPanelContent = styled(Paper)(({ theme }) => ({
  padding: theme.spacing(2),
  minWidth: '240px',
  maxWidth: '300px',
  display: 'flex',
  flexDirection: 'column',
  position: 'relative',
}));

const SettingsHeader = styled(Box)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  marginBottom: theme.spacing(1),
}));

const GroupHeader = styled(Box)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  marginBottom: theme.spacing(1),
}));

const SettingsGrid = styled(Box)(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(0.5),
  marginBottom: theme.spacing(1.5),
}));

export default CardSettingsPanel;
