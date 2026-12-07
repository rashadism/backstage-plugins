import { Box, ButtonBase, Typography } from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import clsx from 'clsx';

export type TileTone = 'neutral' | 'success' | 'muted' | 'error' | 'info';

export interface StateTile<K extends string = string> {
  key: K;
  label: string;
  count: number;
  tone: TileTone;
}

const useStyles = makeStyles(theme => ({
  row: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(132px, 1fr))',
    gap: theme.spacing(1.5),
  },
  tile: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    padding: theme.spacing(1.5, 2),
    borderRadius: theme.shape.borderRadius,
    border: `1px solid ${theme.palette.divider}`,
    backgroundColor: theme.palette.background.paper,
    textAlign: 'left',
    transition: 'border-color 0.15s ease, background-color 0.15s ease',
  },
  clickable: {
    '&:hover': { borderColor: theme.palette.text.secondary },
    '&:focus-visible': {
      outline: `2px solid ${theme.palette.primary.main}`,
      outlineOffset: 2,
    },
  },
  selected: {
    borderColor: theme.palette.primary.main,
    boxShadow: `inset 0 0 0 1px ${theme.palette.primary.main}`,
  },
  label: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.75),
    color: theme.palette.text.secondary,
    fontSize: '0.8125rem',
    fontWeight: 500,
  },
  dot: { width: 8, height: 8, borderRadius: '50%', flexShrink: 0 },
  success: { backgroundColor: theme.palette.success.main },
  muted: { backgroundColor: theme.palette.text.disabled },
  error: { backgroundColor: theme.palette.error.main },
  info: { backgroundColor: theme.palette.info.main },
  count: {
    fontSize: '1.5rem',
    fontWeight: 600,
    lineHeight: 1.3,
    fontVariantNumeric: 'tabular-nums',
  },
  zero: { color: theme.palette.text.disabled },
}));

interface StateTilesProps<K extends string> {
  tiles: StateTile<K>[];
  /** With `onSelect`, tiles are buttons that pick one filter. Without it they only show numbers. */
  selected?: K;
  onSelect?: (key: K) => void;
  ariaLabel: string;
}

export function StateTiles<K extends string>({
  tiles,
  selected,
  onSelect,
  ariaLabel,
}: StateTilesProps<K>) {
  const classes = useStyles();
  return (
    <Box className={classes.row} role="group" aria-label={ariaLabel}>
      {tiles.map(tile => {
        const body = (
          <>
            <span className={classes.label}>
              {tile.tone !== 'neutral' && (
                <span
                  className={clsx(classes.dot, classes[tile.tone])}
                  aria-hidden="true"
                />
              )}
              {tile.label}
            </span>
            <Typography
              component="span"
              className={clsx(classes.count, tile.count === 0 && classes.zero)}
            >
              {tile.count}
            </Typography>
          </>
        );
        if (!onSelect) {
          return (
            <Box key={tile.key} className={classes.tile}>
              {body}
            </Box>
          );
        }
        return (
          <ButtonBase
            key={tile.key}
            className={clsx(
              classes.tile,
              classes.clickable,
              selected === tile.key && classes.selected,
            )}
            aria-pressed={selected === tile.key}
            onClick={() => onSelect(tile.key)}
          >
            {body}
          </ButtonBase>
        );
      })}
    </Box>
  );
}
