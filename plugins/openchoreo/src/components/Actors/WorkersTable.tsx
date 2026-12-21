import {
  LinearProgress,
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
import {
  StatusBadge,
  type StatusType,
} from '@openchoreo/backstage-design-system';
import { formatRelativeTime } from '@openchoreo/backstage-plugin-react';
import type { AteWorker } from '@openchoreo/backstage-plugin-common';

const useStyles = makeStyles(theme => ({
  mono: {
    fontFamily: 'monospace',
    fontSize: '0.8125rem',
    whiteSpace: 'nowrap',
  },
  secondary: { color: theme.palette.text.secondary },
  node: { display: 'block', color: theme.palette.text.secondary },
  usage: { minWidth: 120 },
  usageText: { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' },
  bar: { height: 4, borderRadius: 2, marginTop: theme.spacing(0.5) },
}));

const STATES: Record<string, { label: string; status: StatusType }> = {
  active: { label: 'Active', status: 'success' },
  draining: { label: 'Draining', status: 'warning' },
  unavailable: { label: 'Unavailable', status: 'error' },
};

export function formatCpu(millicores: number): string {
  if (millicores === 0 || millicores % 1000 === 0) {
    return `${millicores / 1000}`;
  }
  return millicores < 1000 ? `${millicores}m` : (millicores / 1000).toFixed(1);
}

export function formatMemory(bytes: number): string {
  const gi = bytes / 1024 ** 3;
  if (gi >= 1) {
    return `${Number(gi.toFixed(1))} Gi`;
  }
  return `${Math.round(bytes / 1024 ** 2)} Mi`;
}

interface UsageProps {
  label: string;
  allocated: number;
  capacity: number;
  format: (value: number) => string;
  unit?: string;
}

/** What is placed on a worker against what it can hold. A capacity of 0 means the worker reports no limit. */
const Usage = ({ label, allocated, capacity, format, unit }: UsageProps) => {
  const classes = useStyles();
  if (capacity <= 0) {
    return <span className={classes.usageText}>{format(allocated)}</span>;
  }
  const text = `${format(allocated)} / ${format(capacity)}${
    unit ? ` ${unit}` : ''
  }`;
  return (
    <div className={classes.usage}>
      <span className={classes.usageText}>{text}</span>
      <LinearProgress
        className={classes.bar}
        variant="determinate"
        value={Math.min(100, (allocated / capacity) * 100)}
        aria-label={`${label}: ${text}`}
      />
    </div>
  );
};

/** The workers of one pool, with what Agent Substrate has placed on each. */
export const WorkersTable = ({ workers }: { workers: AteWorker[] }) => {
  const classes = useStyles();
  const sorted = [...workers].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <TableContainer component={Paper} variant="outlined">
      <Table size="small" aria-label="Workers">
        <TableHead>
          <TableRow>
            <TableCell>Worker</TableCell>
            <TableCell>State</TableCell>
            <TableCell>Actors</TableCell>
            <TableCell>CPU</TableCell>
            <TableCell>Memory</TableCell>
            <TableCell>Pod</TableCell>
            <TableCell>Age</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {sorted.map(worker => {
            const state = STATES[worker.state] ?? {
              label: worker.state || 'Unknown',
              status: 'unknown' as StatusType,
            };
            return (
              <TableRow key={worker.name} hover>
                <TableCell>
                  <span className={classes.mono} title={worker.name}>
                    {worker.name.slice(0, 8)}
                  </span>
                </TableCell>
                <TableCell>
                  <StatusBadge status={state.status} label={state.label} />
                </TableCell>
                <TableCell>
                  <Usage
                    label="Actors"
                    allocated={worker.allocated.actors}
                    capacity={worker.capacity.actors}
                    format={String}
                  />
                </TableCell>
                <TableCell>
                  <Usage
                    label="CPU"
                    allocated={worker.allocated.cpuMillicores}
                    capacity={worker.capacity.cpuMillicores}
                    format={formatCpu}
                    unit="cores"
                  />
                </TableCell>
                <TableCell>
                  <Usage
                    label="Memory"
                    allocated={worker.allocated.memoryBytes}
                    capacity={worker.capacity.memoryBytes}
                    format={formatMemory}
                  />
                </TableCell>
                <TableCell>
                  <span className={classes.mono}>{worker.pod}</span>
                  <Typography variant="caption" className={classes.node}>
                    on {worker.node}
                  </Typography>
                </TableCell>
                <TableCell className={classes.secondary}>
                  {formatRelativeTime(worker.createdAt)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
};
