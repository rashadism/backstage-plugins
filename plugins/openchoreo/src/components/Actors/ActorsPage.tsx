import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  InputAdornment,
  MenuItem,
  TextField,
  Typography,
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import SearchIcon from '@material-ui/icons/Search';
import { Alert } from '@material-ui/lab';
import { useApi } from '@backstage/core-plugin-api';
import { ResponseError } from '@backstage/errors';
import { useEntity } from '@backstage/plugin-catalog-react';
import { useSearchParams } from 'react-router-dom';
import {
  MultiSelectFilter,
  PageLoader,
} from '@openchoreo/backstage-design-system';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  useAteSessionPermissions,
} from '@openchoreo/backstage-plugin-react';
import type {
  AteSession,
  AteSessionList,
  AteTemplateStatus,
} from '@openchoreo/backstage-plugin-common';
import { openChoreoClientApiRef } from '../../api/OpenChoreoClientApi';
import { getErrorMessage } from '../../utils/errorUtils';
import {
  type ActorAction,
  type ActorFilter,
  actionBlocked,
  countActors,
  filterActors,
} from './actorState';
import { ActorsTable } from './ActorsTable';
import { RefreshControl } from './RefreshControl';
import { type StateTile, StateTiles } from './StateTiles';
import { TemplateSummary } from './TemplateSummary';
import { useAteApi } from './useAteApi';
import { usePolledData } from './usePolledData';

const BULK_CONCURRENCY = 4;

const useStyles = makeStyles(theme => ({
  root: { display: 'flex', flexDirection: 'column', gap: theme.spacing(2) },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing(2),
  },
  environment: { minWidth: 200 },
  search: { width: 320 },
  bulk: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    marginLeft: 'auto',
  },
  confirmDelete: {
    color: theme.palette.error.main,
    borderColor: theme.palette.error.main,
  },
}));

interface Binding {
  name: string;
  environment: string;
}

interface ActorsData {
  sessions: AteSessionList;
  /** Absent when only the template could not be read. */
  template?: AteTemplateStatus;
}

interface Outcome {
  severity: 'success' | 'warning' | 'error';
  text: string;
  details: string[];
}

const PAST: Record<ActorAction, string> = {
  wake: 'Woke',
  suspend: 'Suspended',
  delete: 'Deleted',
};

const shortId = (id: string) => id.slice(0, 8);

function summarize(
  action: ActorAction,
  done: number,
  failed: { id: string; reason: string }[],
  skipped: number,
): Outcome {
  const parts = [`${PAST[action]} ${done} ${done === 1 ? 'actor' : 'actors'}`];
  if (skipped > 0) {
    parts.push(`skipped ${skipped} that could not take the action`);
  }
  if (failed.length > 0) {
    parts.push(`${failed.length} failed`);
  }
  let severity: Outcome['severity'] = 'success';
  if (failed.length > 0) {
    severity = done > 0 ? 'warning' : 'error';
  }
  return {
    severity,
    text: `${parts.join(', ')}.`,
    details: failed.map(f => `${shortId(f.id)}: ${f.reason}`),
  };
}

/** The Actors tab of a component that runs on Agent Substrate: one actor per session, per environment. */
export const ActorsPage = () => {
  const classes = useStyles();
  const { entity } = useEntity();
  const client = useApi(openChoreoClientApiRef);
  const api = useAteApi();
  const [searchParams, setSearchParams] = useSearchParams();

  const [bindings, setBindings] = useState<Binding[]>();
  const [bindingsError, setBindingsError] = useState<Error>();
  useEffect(() => {
    let cancelled = false;
    client
      .fetchReleaseBindings(entity)
      .then(response => {
        if (!cancelled) {
          setBindings(
            (response.data?.items ?? []).map(b => ({
              name: b.name,
              environment: b.environment,
            })),
          );
        }
      })
      .catch(e => !cancelled && setBindingsError(e));
    return () => {
      cancelled = true;
    };
  }, [client, entity]);

  const requested = searchParams.get('env');
  const binding =
    bindings?.find(b => b.environment === requested) ?? bindings?.[0];
  const namespaceName = entity.metadata.namespace ?? 'default';
  const bindingName = binding?.name;

  const load = useMemo(() => {
    if (!bindingName) {
      return undefined;
    }
    const ref = { namespaceName, releaseBindingName: bindingName };
    return async (): Promise<ActorsData> => {
      const [sessions, template] = await Promise.allSettled([
        api.fetchSessions(ref),
        api.fetchTemplate(ref),
      ]);
      if (sessions.status === 'rejected') {
        throw sessions.reason;
      }
      return {
        sessions: sessions.value,
        template: template.status === 'fulfilled' ? template.value : undefined,
      };
    };
  }, [api, namespaceName, bindingName]);
  const { data, error, loading, refreshing, updatedAt, refresh } =
    usePolledData(load);

  const permissions = useAteSessionPermissions(binding?.environment);

  const [state, setState] = useState<ActorFilter>('all');
  const [search, setSearch] = useState('');
  const [revisions, setRevisions] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [outcome, setOutcome] = useState<Outcome>();
  const [confirm, setConfirm] = useState<AteSession[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const askDelete = (targets: AteSession[]) => {
    setConfirm(targets);
    setConfirmOpen(true);
  };
  const shownBinding = useRef(bindingName);
  shownBinding.current = bindingName;

  useEffect(() => {
    setState('all');
    setSearch('');
    setRevisions(new Set());
    setSelected(new Set());
    setOutcome(undefined);
  }, [bindingName]);

  const actors = useMemo(() => data?.sessions.items ?? [], [data]);
  const counts = useMemo(() => countActors(actors), [actors]);
  const revisionNames = useMemo(
    () => [...new Set(actors.map(a => a.revision))],
    [actors],
  );
  const shown = useMemo(
    () => filterActors(actors, { state, search, revisions }),
    [actors, state, search, revisions],
  );
  const picked = useMemo(
    () => actors.filter(a => selected.has(a.id)),
    [actors, selected],
  );

  const run = useCallback(
    async (action: ActorAction, targets: AteSession[]) => {
      if (!bindingName) {
        return;
      }
      const ref = { namespaceName, releaseBindingName: bindingName };
      const able = targets.filter(a => !actionBlocked(action, a));
      const failed: { id: string; reason: string }[] = [];
      let done = 0;
      const ids = able.map(a => a.id);
      setBusy(prev => new Set([...prev, ...ids]));
      const queue = [...able];
      const worker = async () => {
        for (let actor = queue.shift(); actor; actor = queue.shift()) {
          try {
            if (action === 'delete') {
              await api.remove(ref, actor.id);
            } else {
              await api[action](ref, actor.id);
            }
            done++;
          } catch (e) {
            failed.push({ id: actor.id, reason: getErrorMessage(e) });
          }
        }
      };
      await Promise.all(Array.from({ length: BULK_CONCURRENCY }, worker));
      const without = (prev: Set<string>) =>
        new Set([...prev].filter(id => !ids.includes(id)));
      setBusy(without);
      if (shownBinding.current !== bindingName) {
        return;
      }
      setSelected(without);
      setOutcome(summarize(action, done, failed, targets.length - able.length));
      await refresh();
    },
    [api, namespaceName, bindingName, refresh],
  );

  const onAction = (action: ActorAction, actor: AteSession) => {
    if (action === 'delete') {
      askDelete([actor]);
    } else {
      run(action, [actor]);
    }
  };

  const logsHref = (actor: AteSession) =>
    `../runtime-logs?env=${encodeURIComponent(
      binding?.environment ?? '',
    )}&actor=${encodeURIComponent(actor.id)}&timeRange=1h`;

  if (bindingsError) {
    return (
      <ErrorState
        title="Could not load the component's deployments"
        message={getErrorMessage(bindingsError)}
      />
    );
  }
  if (!bindings) {
    return <PageLoader />;
  }
  if (!binding) {
    return (
      <EmptyState
        title="Not deployed yet"
        description="Actors run in an environment. Deploy this component from the Deploy tab, and its actors show up here."
      />
    );
  }

  const tiles: StateTile<ActorFilter>[] = [
    { key: 'all', label: 'All', count: counts.all, tone: 'neutral' },
    {
      key: 'running',
      label: 'Running',
      count: counts.running,
      tone: 'success',
    },
    {
      key: 'suspended',
      label: 'Suspended',
      count: counts.suspended,
      tone: 'muted',
    },
    { key: 'failed', label: 'Failed', count: counts.failed, tone: 'error' },
    { key: 'other', label: 'In transition', count: counts.other, tone: 'info' },
  ];

  const body = () => {
    if (loading && !data) {
      return <PageLoader />;
    }
    if (!data) {
      const status =
        error instanceof ResponseError ? error.statusCode : undefined;
      const message = error ? getErrorMessage(error) : '';
      if (status === 403) {
        return (
          <ForbiddenState
            message={`You do not have permission to view actors in ${binding.environment}.`}
            onRetry={refresh}
          />
        );
      }
      if (status === 501) {
        return (
          <EmptyState
            title="Agent Substrate is not available here"
            description={message}
          />
        );
      }
      if (status === 409) {
        return (
          <EmptyState
            title={`Not running in ${binding.environment} yet`}
            description={message}
          />
        );
      }
      return (
        <ErrorState
          title="Could not load actors"
          message={message}
          onRetry={refresh}
        />
      );
    }

    return (
      <>
        {data.template && <TemplateSummary template={data.template} />}
        <StateTiles
          ariaLabel="Filter actors by state"
          tiles={tiles}
          selected={state}
          onSelect={setState}
        />
        {outcome && (
          <Alert
            severity={outcome.severity}
            onClose={() => setOutcome(undefined)}
          >
            {outcome.text}
            {outcome.details.map(line => (
              <div key={line}>{line}</div>
            ))}
          </Alert>
        )}
        {data.sessions.truncated && (
          <Alert severity="info">
            Showing the {actors.length} newest actors. Older ones are not
            listed.
          </Alert>
        )}
        {actors.length === 0 ? (
          <EmptyState
            title="No actors yet"
            description="An actor starts when a component of this project opens a session with this one."
          />
        ) : (
          <>
            <Box className={classes.toolbar}>
              <TextField
                className={classes.search}
                variant="outlined"
                size="small"
                placeholder="Find an actor by id"
                value={search}
                onChange={e => setSearch(e.target.value)}
                inputProps={{ 'aria-label': 'Find an actor by id' }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" color="disabled" />
                    </InputAdornment>
                  ),
                }}
              />
              {revisionNames.length > 1 && (
                <MultiSelectFilter
                  label="Revision"
                  groups={[
                    {
                      options: revisionNames.map(r => ({
                        value: r,
                        label:
                          r === data.template?.readyRevision
                            ? `${r} (current)`
                            : r,
                        count: actors.filter(a => a.revision === r).length,
                      })),
                    },
                  ]}
                  allValues={revisionNames}
                  selected={revisions}
                  onChange={setRevisions}
                />
              )}
              {picked.length > 0 && (
                <Box className={classes.bulk}>
                  <Typography variant="body2">
                    {picked.length} selected
                  </Typography>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={!permissions.canUpdate || busy.size > 0}
                    onClick={() => run('wake', picked)}
                  >
                    Wake
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={!permissions.canUpdate || busy.size > 0}
                    onClick={() => run('suspend', picked)}
                  >
                    Suspend
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    className={classes.confirmDelete}
                    disabled={!permissions.canDelete || busy.size > 0}
                    onClick={() => askDelete(picked)}
                  >
                    Delete
                  </Button>
                  <Button size="small" onClick={() => setSelected(new Set())}>
                    Clear
                  </Button>
                </Box>
              )}
            </Box>
            {shown.length === 0 ? (
              <EmptyState
                title="No actors match"
                description="Change or clear the filters to see more."
                action={{
                  label: 'Clear filters',
                  onClick: () => {
                    setState('all');
                    setSearch('');
                    setRevisions(new Set());
                  },
                }}
              />
            ) : (
              <ActorsTable
                actors={shown}
                readyRevision={data.template?.readyRevision}
                selected={selected}
                onSelectedChange={setSelected}
                busy={busy}
                canUpdate={permissions.canUpdate}
                canDelete={permissions.canDelete}
                permissionsLoading={permissions.loading}
                onAction={onAction}
                logsHref={logsHref}
              />
            )}
          </>
        )}
      </>
    );
  };

  return (
    <Box className={classes.root}>
      <Box className={classes.toolbar}>
        <TextField
          select
          className={classes.environment}
          variant="outlined"
          size="small"
          label="Environment"
          value={binding.environment}
          onChange={e => {
            const next = new URLSearchParams(searchParams);
            next.set('env', e.target.value);
            setSearchParams(next, { replace: true });
          }}
        >
          {bindings.map(b => (
            <MenuItem key={b.name} value={b.environment}>
              {b.environment}
            </MenuItem>
          ))}
        </TextField>
        <RefreshControl
          updatedAt={updatedAt}
          refreshing={refreshing || loading}
          error={data && error ? getErrorMessage(error) : undefined}
          onRefresh={refresh}
        />
      </Box>
      {body()}

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)}>
        <DialogTitle>
          {confirm.length === 1
            ? `Delete actor ${shortId(confirm[0].id)}?`
            : `Delete ${confirm.length} actors?`}
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            The saved state goes with {confirm.length === 1 ? 'it' : 'them'},
            and the session{confirm.length === 1 ? '' : 's'} can no longer be
            called. This cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)}>Cancel</Button>
          <Button
            variant="outlined"
            className={classes.confirmDelete}
            onClick={() => {
              setConfirmOpen(false);
              run('delete', confirm);
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
