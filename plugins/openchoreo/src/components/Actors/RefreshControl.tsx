import { Box, IconButton, Tooltip, Typography } from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import RefreshIcon from '@material-ui/icons/Refresh';
import clsx from 'clsx';

const useStyles = makeStyles(theme => ({
  root: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
    marginLeft: 'auto',
  },
  failed: { color: theme.palette.error.main },
  '@keyframes spin': { to: { transform: 'rotate(360deg)' } },
  spinning: { animation: '$spin 0.9s linear infinite' },
}));

interface RefreshControlProps {
  updatedAt?: Date;
  refreshing: boolean;
  /** Set when the last refresh failed and the view still shows older data. */
  error?: string;
  onRefresh: () => void;
}

export const RefreshControl = ({
  updatedAt,
  refreshing,
  error,
  onRefresh,
}: RefreshControlProps) => {
  const classes = useStyles();
  let text = '';
  if (updatedAt) {
    const time = updatedAt.toLocaleTimeString();
    text = error ? `Could not refresh. Showing ${time}` : `Updated ${time}`;
  }
  return (
    <Box className={classes.root}>
      <Tooltip title={error ?? ''}>
        <Typography
          variant="caption"
          color="textSecondary"
          className={clsx(error && classes.failed)}
          aria-live="polite"
        >
          {text}
        </Typography>
      </Tooltip>
      <Tooltip title="Refresh now. Also refreshes every 15 seconds">
        <span>
          <IconButton
            size="small"
            aria-label="Refresh"
            onClick={onRefresh}
            disabled={refreshing}
          >
            <RefreshIcon
              fontSize="small"
              className={clsx(refreshing && classes.spinning)}
            />
          </IconButton>
        </span>
      </Tooltip>
    </Box>
  );
};
