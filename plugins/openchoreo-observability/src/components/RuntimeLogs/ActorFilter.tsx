import { Grid, TextField } from '@material-ui/core';
import { Autocomplete } from '@material-ui/lab';
import type { LogEntry } from './types';

/** The actors that wrote the given lines. An actor's lines carry its id as the container name. */
export function actorsOf(logs: LogEntry[]): string[] {
  const ids = new Set<string>();
  for (const log of logs) {
    if (log.metadata?.containerName) {
      ids.add(log.metadata.containerName);
    }
  }
  return [...ids].sort();
}

// TODO: must fix. Filter by actor in the observer query, so paging and the total are right.
export function filterByActor(logs: LogEntry[], actor?: string): LogEntry[] {
  return actor
    ? logs.filter(log => log.metadata?.containerName === actor)
    : logs;
}

interface ActorFilterProps {
  /** Actors seen in the loaded lines. */
  options: string[];
  value?: string;
  onChange: (actor?: string) => void;
  disabled?: boolean;
}

/** Picks one actor of a component that runs on Agent Substrate. An id can also be pasted. */
export const ActorFilter = ({
  options,
  value,
  onChange,
  disabled,
}: ActorFilterProps) => (
  <Grid item xs={12} md={3}>
    <Autocomplete
      freeSolo
      autoSelect
      fullWidth
      disabled={disabled}
      options={options}
      value={value ?? null}
      onChange={(_, next) => onChange(next?.trim() || undefined)}
      noOptionsText="No actors in the loaded lines"
      renderInput={params => (
        <TextField
          {...params}
          variant="outlined"
          label="Actor"
          placeholder="All actors"
          InputLabelProps={{ ...params.InputLabelProps, shrink: true }}
        />
      )}
    />
  </Grid>
);
