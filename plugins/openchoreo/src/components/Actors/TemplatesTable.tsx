import {
  Box,
  Chip,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import { Link } from '@backstage/core-components';
import { useRouteRef } from '@backstage/core-plugin-api';
import { entityRouteRef } from '@backstage/plugin-catalog-react';
import { StatusBadge } from '@openchoreo/backstage-design-system';
import type { AteProjectTemplate } from '@openchoreo/backstage-plugin-common';
import { describeSleep, describeTemplate } from './actorState';

const useStyles = makeStyles(theme => ({
  mono: {
    fontFamily: 'monospace',
    fontSize: '0.8125rem',
    whiteSpace: 'nowrap',
  },
  secondary: { color: theme.palette.text.secondary },
  message: { display: 'block', maxWidth: 420 },
  failed: { color: theme.palette.error.main },
  counts: { display: 'flex', gap: theme.spacing(0.75), flexWrap: 'wrap' },
  countChip: { height: 22, fontSize: '0.75rem' },
  typeChip: { height: 20, fontSize: '0.6875rem', marginLeft: theme.spacing(1) },
}));

/** Every revision's sessions of one template, added up. */
export function countSessions(row: AteProjectTemplate) {
  return (row.template?.revisions ?? []).reduce(
    (sum, r) => ({
      total: sum.total + r.sessions.total,
      awake: sum.awake + r.sessions.awake,
      suspended: sum.suspended + r.sessions.suspended,
      failed: sum.failed + r.sessions.failed,
    }),
    { total: 0, awake: 0, suspended: 0, failed: 0 },
  );
}

interface TemplatesTableProps {
  namespace: string;
  /** The agent components of one environment. */
  rows: AteProjectTemplate[];
}

/** The actor templates of one environment, one per agent component, each linking to its actors. */
export const TemplatesTable = ({ namespace, rows }: TemplatesTableProps) => {
  const classes = useStyles();
  const entityRoute = useRouteRef(entityRouteRef);
  const sorted = [...rows].sort((a, b) =>
    a.componentName.localeCompare(b.componentName),
  );
  return (
    <TableContainer component={Paper} variant="outlined">
      <Table size="small" aria-label="Actor templates">
        <TableHead>
          <TableRow>
            <TableCell>Component</TableCell>
            <TableCell>Template</TableCell>
            <TableCell>Revision</TableCell>
            <TableCell>Sleep</TableCell>
            <TableCell>Actors</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {sorted.map(row => {
            const display = row.template
              ? describeTemplate(row.template)
              : undefined;
            const serving =
              row.template?.revisions.find(
                r => r.revision === row.template?.readyRevision,
              ) ?? row.template?.revisions[0];
            const sessions = countSessions(row);
            const message = row.error ?? display?.message;
            const actorsHref = `${entityRoute({
              kind: 'component',
              namespace,
              name: row.componentName,
            })}/actors?env=${encodeURIComponent(row.environment)}`;
            return (
              <TableRow key={row.releaseBindingName} hover>
                <TableCell>
                  <Link to={actorsHref}>{row.componentName}</Link>
                  <Chip
                    size="small"
                    variant="outlined"
                    label={row.componentType}
                    className={classes.typeChip}
                  />
                </TableCell>
                <TableCell>
                  {display ? (
                    <StatusBadge
                      status={display.status}
                      label={display.label}
                    />
                  ) : (
                    <StatusBadge status="unknown" label="Unavailable" />
                  )}
                  {message && (
                    <Typography
                      variant="caption"
                      className={`${classes.message} ${
                        row.error || display?.label === 'Failed'
                          ? classes.failed
                          : classes.secondary
                      }`}
                    >
                      {message}
                    </Typography>
                  )}
                </TableCell>
                <TableCell>
                  <span className={classes.mono}>
                    {display?.revision ?? '-'}
                  </span>
                </TableCell>
                <TableCell className={classes.secondary}>
                  {serving
                    ? describeSleep(
                        serving.sleepTrigger,
                        serving.idleAfterSeconds,
                      )
                    : '-'}
                </TableCell>
                <TableCell>
                  {sessions.total === 0 ? (
                    <span className={classes.secondary}>None</span>
                  ) : (
                    <Box className={classes.counts}>
                      {sessions.awake > 0 && (
                        <Chip
                          size="small"
                          className={classes.countChip}
                          label={`${sessions.awake} running`}
                        />
                      )}
                      {sessions.suspended > 0 && (
                        <Chip
                          size="small"
                          variant="outlined"
                          className={classes.countChip}
                          label={`${sessions.suspended} suspended`}
                        />
                      )}
                      {sessions.failed > 0 && (
                        <Chip
                          size="small"
                          variant="outlined"
                          className={`${classes.countChip} ${classes.failed}`}
                          label={`${sessions.failed} failed`}
                        />
                      )}
                    </Box>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
};
