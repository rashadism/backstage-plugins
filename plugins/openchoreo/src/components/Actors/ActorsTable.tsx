import { useEffect, useState } from 'react';
import {
  Box,
  Checkbox,
  Chip,
  CircularProgress,
  IconButton,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tooltip,
  Typography,
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import DeleteOutlineIcon from '@material-ui/icons/DeleteOutline';
import FileCopyOutlinedIcon from '@material-ui/icons/FileCopyOutlined';
import PauseIcon from '@material-ui/icons/Pause';
import PlayArrowIcon from '@material-ui/icons/PlayArrow';
import SubjectIcon from '@material-ui/icons/Subject';
import { Link as RouterLink } from 'react-router-dom';
import { StatusBadge } from '@openchoreo/backstage-design-system';
import { formatRelativeTime } from '@openchoreo/backstage-plugin-react';
import type {
  AteSession,
  AteSessionCreator,
} from '@openchoreo/backstage-plugin-common';
import { type ActorAction, actionBlocked, describeActor } from './actorState';

const ROWS_PER_PAGE = 25;

const useStyles = makeStyles(theme => ({
  id: {
    fontFamily: 'monospace',
    fontSize: '0.8125rem',
    whiteSpace: 'nowrap',
  },
  idCell: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
    '& $copy': { opacity: 0 },
    '&:hover $copy, & $copy:focus-visible': { opacity: 1 },
  },
  copy: { transition: 'opacity 0.15s ease' },
  message: {
    display: 'block',
    marginTop: theme.spacing(0.5),
    color: theme.palette.error.main,
    maxWidth: 360,
  },
  revision: {
    fontFamily: 'monospace',
    fontSize: '0.8125rem',
    whiteSpace: 'nowrap',
  },
  olderChip: {
    height: 20,
    fontSize: '0.6875rem',
    marginLeft: theme.spacing(1),
  },
  actions: { whiteSpace: 'nowrap' },
  danger: {
    '&:hover': { color: theme.palette.error.main },
  },
  time: { whiteSpace: 'nowrap' },
}));

const StartedBy = ({ creator }: { creator?: AteSessionCreator }) => {
  const classes = useStyles();
  if (!creator) {
    return (
      <Typography variant="body2" color="textSecondary">
        Unknown
      </Typography>
    );
  }
  if (creator.kind === 'Session') {
    return (
      <Tooltip title={`The agent of actor ${creator.id}`}>
        <span className={classes.id}>actor {creator.id.slice(0, 8)}</span>
      </Tooltip>
    );
  }
  if (creator.kind === 'Component' && !creator.name) {
    return (
      <Tooltip title={`Component ${creator.id}`}>
        <Typography variant="body2" color="textSecondary">
          Deleted component
        </Typography>
      </Tooltip>
    );
  }
  return (
    <Typography variant="body2" noWrap>
      {creator.name ?? creator.id}
    </Typography>
  );
};

export interface ActorsTableProps {
  actors: AteSession[];
  /** The revision new actors start on. */
  readyRevision?: string;
  selected: Set<string>;
  onSelectedChange: (selected: Set<string>) => void;
  /** Actors with an action under way. */
  busy: Set<string>;
  canUpdate: boolean;
  canDelete: boolean;
  permissionsLoading: boolean;
  onAction: (action: ActorAction, actor: AteSession) => void;
  logsHref: (actor: AteSession) => string;
}

export const ActorsTable = ({
  actors,
  readyRevision,
  selected,
  onSelectedChange,
  busy,
  canUpdate,
  canDelete,
  permissionsLoading,
  onAction,
  logsHref,
}: ActorsTableProps) => {
  const classes = useStyles();
  const [page, setPage] = useState(0);
  const lastPage = Math.max(0, Math.ceil(actors.length / ROWS_PER_PAGE) - 1);
  useEffect(() => {
    if (page > lastPage) {
      setPage(lastPage);
    }
  }, [page, lastPage]);

  const visible = actors.slice(
    page * ROWS_PER_PAGE,
    (page + 1) * ROWS_PER_PAGE,
  );
  const selectedHere = actors.filter(a => selected.has(a.id)).length;
  const allSelected = actors.length > 0 && selectedHere === actors.length;

  const toggleAll = () =>
    onSelectedChange(allSelected ? new Set() : new Set(actors.map(a => a.id)));
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (!next.delete(id)) {
      next.add(id);
    }
    onSelectedChange(next);
  };

  const actionButton = (
    action: ActorAction,
    actor: AteSession,
    label: string,
    icon: JSX.Element,
  ) => {
    const allowed = action === 'delete' ? canDelete : canUpdate;
    const denied =
      allowed || permissionsLoading
        ? undefined
        : `You do not have permission to ${label.toLowerCase()} actors here`;
    const blocked = denied ?? actionBlocked(action, actor);
    return (
      <Tooltip title={blocked ?? label}>
        <span>
          <IconButton
            size="small"
            aria-label={`${label} actor ${actor.id}`}
            disabled={Boolean(blocked) || !allowed || busy.has(actor.id)}
            className={action === 'delete' ? classes.danger : undefined}
            onClick={() => onAction(action, actor)}
          >
            {icon}
          </IconButton>
        </span>
      </Tooltip>
    );
  };

  return (
    <TableContainer component={Paper} variant="outlined">
      <Table size="small" aria-label="Actors">
        <TableHead>
          <TableRow>
            <TableCell padding="checkbox">
              <Checkbox
                color="primary"
                indeterminate={selectedHere > 0 && !allSelected}
                checked={allSelected}
                onChange={toggleAll}
                inputProps={{ 'aria-label': 'Select all actors shown' }}
              />
            </TableCell>
            <TableCell>Actor</TableCell>
            <TableCell>State</TableCell>
            <TableCell>Revision</TableCell>
            <TableCell>Started by</TableCell>
            <TableCell>Last active</TableCell>
            <TableCell>Started</TableCell>
            <TableCell align="right">Actions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {visible.map(actor => {
            const display = describeActor(actor);
            return (
              <TableRow key={actor.id} hover selected={selected.has(actor.id)}>
                <TableCell padding="checkbox">
                  <Checkbox
                    color="primary"
                    checked={selected.has(actor.id)}
                    onChange={() => toggle(actor.id)}
                    inputProps={{ 'aria-label': `Select actor ${actor.id}` }}
                  />
                </TableCell>
                <TableCell>
                  <Box className={classes.idCell}>
                    <span className={classes.id}>{actor.id}</span>
                    <Tooltip title="Copy the id">
                      <IconButton
                        size="small"
                        className={classes.copy}
                        aria-label={`Copy the id of actor ${actor.id}`}
                        onClick={() =>
                          window.navigator.clipboard?.writeText(actor.id)
                        }
                      >
                        <FileCopyOutlinedIcon style={{ fontSize: 14 }} />
                      </IconButton>
                    </Tooltip>
                  </Box>
                </TableCell>
                <TableCell>
                  <Box display="flex" alignItems="center" gridGap={8}>
                    <StatusBadge
                      status={display.status}
                      label={display.label}
                    />
                    {busy.has(actor.id) && <CircularProgress size={14} />}
                  </Box>
                  {actor.message && display.bucket === 'failed' && (
                    <Typography variant="caption" className={classes.message}>
                      {actor.message}
                    </Typography>
                  )}
                </TableCell>
                <TableCell>
                  <span className={classes.revision}>{actor.revision}</span>
                  {readyRevision && actor.revision !== readyRevision && (
                    <Tooltip
                      title={`New actors start on ${readyRevision}. An actor stays on the revision it started on.`}
                    >
                      <Chip
                        size="small"
                        variant="outlined"
                        label="older"
                        className={classes.olderChip}
                      />
                    </Tooltip>
                  )}
                </TableCell>
                <TableCell>
                  <StartedBy creator={actor.creator} />
                </TableCell>
                <TableCell className={classes.time}>
                  <Tooltip
                    title={new Date(actor.lastActivity).toLocaleString()}
                  >
                    <span>{formatRelativeTime(actor.lastActivity)}</span>
                  </Tooltip>
                </TableCell>
                <TableCell className={classes.time}>
                  <Tooltip title={new Date(actor.createdAt).toLocaleString()}>
                    <span>{formatRelativeTime(actor.createdAt)}</span>
                  </Tooltip>
                </TableCell>
                <TableCell align="right" className={classes.actions}>
                  {actionButton(
                    'wake',
                    actor,
                    'Wake',
                    <PlayArrowIcon fontSize="small" />,
                  )}
                  {actionButton(
                    'suspend',
                    actor,
                    'Suspend',
                    <PauseIcon fontSize="small" />,
                  )}
                  <Tooltip title="View logs">
                    <IconButton
                      size="small"
                      component={RouterLink}
                      to={logsHref(actor)}
                      aria-label={`View logs of actor ${actor.id}`}
                    >
                      <SubjectIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  {actionButton(
                    'delete',
                    actor,
                    'Delete',
                    <DeleteOutlineIcon fontSize="small" />,
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {actors.length > ROWS_PER_PAGE && (
        <TablePagination
          component="div"
          count={actors.length}
          page={Math.min(page, lastPage)}
          rowsPerPage={ROWS_PER_PAGE}
          rowsPerPageOptions={[ROWS_PER_PAGE]}
          onPageChange={(_, next) => setPage(next)}
        />
      )}
    </TableContainer>
  );
};
