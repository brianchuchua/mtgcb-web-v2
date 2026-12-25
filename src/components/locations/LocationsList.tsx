import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import VisibilityIcon from '@mui/icons-material/Visibility';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DeleteLocationDialog } from './DeleteLocationDialog';
import { Location, LocationWithCount } from '@/api/locations/types';
import { useDeleteLocation } from '@/hooks/locations/useDeleteLocation';
import { useAuth } from '@/hooks/useAuth';
import { useMoney } from '@/hooks/useMoney';
import { formatDate } from '@/utils/dateUtils';
import { getCollectionUrl } from '@/utils/collectionUrls';

interface LocationsListProps {
  locations: (Location | LocationWithCount)[];
}

export default function LocationsList({ locations }: LocationsListProps) {
  const router = useRouter();
  const money = useMoney();
  const { user } = useAuth();
  const {
    deleteDialogOpen,
    locationToDelete,
    handleDeleteClick,
    handleConfirmDelete,
    handleCancelDelete,
  } = useDeleteLocation();

  const userId = user?.userId;

  const handleEditClick = (locationId: number) => {
    router.push(`/locations/edit/${locationId}`);
  };

  return (
    <>
      <Grid container spacing={2}>
        {locations.map((location) => (
          <Grid item xs={12} md={6} lg={4} key={location.id}>
            <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <CardContent sx={{ '&:last-child': { pb: 2 }, flex: 1, display: 'flex', flexDirection: 'column' }}>
                <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={1}>
                  <Box sx={{ flex: 1 }}>
                    {userId ? (
                      <Link
                        href={`${getCollectionUrl({ userId, contentType: 'cards' })}&locationId=${location.id}`}
                        style={{ textDecoration: 'none' }}
                      >
                        <Typography
                          variant="h6"
                          sx={{
                            color: 'inherit',
                            '&:hover': {
                              textDecoration: 'underline',
                            },
                          }}
                        >
                          {location.name}
                        </Typography>
                      </Link>
                    ) : (
                      <Typography variant="h6" component="h2">
                        {location.name}
                      </Typography>
                    )}
                  </Box>
                  <Stack direction="row" spacing={0.5}>
                    {userId && (
                      <Tooltip title="View location">
                        <Link
                          href={`${getCollectionUrl({ userId, contentType: 'cards' })}&locationId=${location.id}`}
                        >
                          <IconButton size="small">
                            <VisibilityIcon fontSize="small" />
                          </IconButton>
                        </Link>
                      </Tooltip>
                    )}
                    <Tooltip title="Edit location">
                      <IconButton size="small" onClick={() => handleEditClick(location.id)}>
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Delete location">
                      <IconButton size="small" color="error" onClick={() => handleDeleteClick(location)}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                </Box>

                {location.description && (
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    {location.description}
                  </Typography>
                )}

                <Stack spacing={0.5} sx={{ mt: 'auto', pt: 1 }}>
                  <Stack direction="row" spacing={2}>
                    {'totalValue' in location && location.totalValue !== undefined && (
                      <Box>
                        <Typography variant="caption" color="text.secondary">
                          Location Value
                        </Typography>
                        <Typography variant="body2" color="success.main" fontWeight="medium">
                          {money(location.totalValue)}
                        </Typography>
                      </Box>
                    )}
                    {'totalCards' in location && (
                      <Box>
                        <Typography variant="caption" color="text.secondary">
                          Card Count
                        </Typography>
                        <Typography variant="body2" color="text.primary">
                          {location.totalCards} {location.totalCards === 1 ? 'card' : 'cards'}
                        </Typography>
                      </Box>
                    )}
                    <Box sx={{ flex: 1, textAlign: 'right' }}>
                      {location.updatedAt && location.updatedAt !== location.createdAt ? (
                        <Tooltip title={`Created ${formatDate(location.createdAt)}`} placement="bottom-end">
                          <Box>
                            <Typography variant="caption" color="text.secondary">
                              Edited
                            </Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ cursor: 'help' }}>
                              {formatDate(location.updatedAt)}
                            </Typography>
                          </Box>
                        </Tooltip>
                      ) : (
                        <Box>
                          <Typography variant="caption" color="text.secondary">
                            Created
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            {formatDate(location.createdAt)}
                          </Typography>
                        </Box>
                      )}
                    </Box>
                  </Stack>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      <DeleteLocationDialog
        open={deleteDialogOpen}
        locationName={locationToDelete?.name || ''}
        onConfirm={handleConfirmDelete}
        onCancel={handleCancelDelete}
      />
    </>
  );
}
