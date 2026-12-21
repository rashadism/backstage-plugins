import { useEffect, useMemo, useState } from 'react';
import { Box, Typography } from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import { Alert } from '@material-ui/lab';
import { useEntity } from '@backstage/plugin-catalog-react';
import {
  MultiSelectFilter,
  PageLoader,
} from '@openchoreo/backstage-design-system';
import { EmptyState, ErrorState } from '@openchoreo/backstage-plugin-react';
import {
  CHOREO_ANNOTATIONS,
  type AteProjectTemplate,
  type AteProjectWorkerPools,
  type AteWorkerPool,
} from '@openchoreo/backstage-plugin-common';
import { getErrorMessage } from '../../utils/errorUtils';
import { RefreshControl } from './RefreshControl';
import { type StateTile, StateTiles } from './StateTiles';
import { countSessions, TemplatesTable } from './TemplatesTable';
import { useAteApi } from './useAteApi';
import { usePolledData } from './usePolledData';
import { WorkersTable } from './WorkersTable';

const useStyles = makeStyles(theme => ({
  root: { display: 'flex', flexDirection: 'column', gap: theme.spacing(2) },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing(2),
  },
  environment: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1.5),
    marginTop: theme.spacing(1),
  },
  heading: {
    display: 'flex',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: theme.spacing(1.5),
  },
  mono: { fontFamily: 'monospace', fontSize: '0.8125rem' },
  secondary: { color: theme.palette.text.secondary },
}));

interface SubstrateData {
  pools: AteProjectWorkerPools[];
  templates: AteProjectTemplate[];
}

const isReady = (worker: { state: string }) => worker.state === 'active';

function describePool(pool: AteWorkerPool): string {
  const ready = pool.workers.filter(isReady).length;
  const actors = pool.workers.reduce((sum, w) => sum + w.allocated.actors, 0);
  return `${ready} of ${pool.replicas} ${
    pool.replicas === 1 ? 'worker' : 'workers'
  } ready, ${actors} ${actors === 1 ? 'actor' : 'actors'} placed`;
}

/** The Substrate tab of a project: its worker pools and actor templates, by environment. */
export const ProjectSubstratePage = () => {
  const classes = useStyles();
  const api = useAteApi();
  const { entity } = useEntity();
  const namespace =
    entity.metadata.annotations?.[CHOREO_ANNOTATIONS.NAMESPACE] ??
    entity.metadata.namespace ??
    'default';
  const projectName = entity.metadata.name;

  const load = useMemo(
    () => async (): Promise<SubstrateData> => {
      const [pools, templates] = await Promise.all([
        api.fetchProjectWorkerPools(namespace, projectName),
        api.fetchProjectTemplates(namespace, projectName),
      ]);
      return { pools, templates };
    },
    [api, namespace, projectName],
  );
  const { data, error, loading, refreshing, updatedAt, refresh } =
    usePolledData(load);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => setSelected(new Set()), [namespace, projectName]);

  const environments = useMemo(
    () =>
      [
        ...new Set([
          ...(data?.pools ?? []).map(p => p.environment),
          ...(data?.templates ?? []).map(t => t.environment),
        ]),
      ].sort(),
    [data],
  );
  const shown = environments.filter(
    e => selected.size === 0 || selected.has(e),
  );

  const tiles = useMemo((): StateTile[] => {
    const sum = { workers: 0, running: 0, suspended: 0, failed: 0 };
    for (const row of data?.pools ?? []) {
      if (!shown.includes(row.environment)) {
        continue;
      }
      for (const pool of row.pools ?? []) {
        sum.workers += pool.workers.filter(isReady).length;
      }
    }
    for (const row of data?.templates ?? []) {
      if (!shown.includes(row.environment)) {
        continue;
      }
      const sessions = countSessions(row);
      sum.running += sessions.awake;
      sum.suspended += sessions.suspended;
      sum.failed += sessions.failed;
    }
    return [
      {
        key: 'workers',
        label: 'Workers ready',
        count: sum.workers,
        tone: 'neutral',
      },
      {
        key: 'running',
        label: 'Running actors',
        count: sum.running,
        tone: 'success',
      },
      {
        key: 'suspended',
        label: 'Suspended actors',
        count: sum.suspended,
        tone: 'muted',
      },
      {
        key: 'failed',
        label: 'Failed actors',
        count: sum.failed,
        tone: 'error',
      },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, shown.join(',')]);

  if (loading && !data) {
    return <PageLoader />;
  }
  if (!data) {
    return (
      <ErrorState
        title="Could not load the project's worker pools"
        message={error ? getErrorMessage(error) : ''}
        onRetry={refresh}
      />
    );
  }
  if (environments.length === 0) {
    return (
      <EmptyState
        title="Not deployed yet"
        description="This project is not deployed to an environment. Its worker pool and actor templates appear here once it is."
      />
    );
  }

  return (
    <Box className={classes.root}>
      <Box className={classes.toolbar}>
        {environments.length > 1 && (
          <MultiSelectFilter
            label="Environment"
            groups={[
              { options: environments.map(e => ({ value: e, label: e })) },
            ]}
            allValues={environments}
            selected={selected}
            onChange={setSelected}
          />
        )}
        <RefreshControl
          updatedAt={updatedAt}
          refreshing={refreshing || loading}
          error={error ? getErrorMessage(error) : undefined}
          onRefresh={refresh}
        />
      </Box>
      <StateTiles ariaLabel="Totals for the environments shown" tiles={tiles} />
      {shown.map(environment => {
        const poolRows = data.pools.filter(p => p.environment === environment);
        const pools = poolRows.flatMap(p => p.pools ?? []);
        const poolError = poolRows.find(p => p.error)?.error;
        const templates = data.templates.filter(
          t => t.environment === environment,
        );
        return (
          <Box
            key={environment}
            component="section"
            className={classes.environment}
            aria-label={`Environment ${environment}`}
          >
            <Typography variant="h6" component="h2">
              {environment}
            </Typography>
            {poolError && (
              <Alert severity="warning">
                The worker pools could not be read. {poolError}
              </Alert>
            )}
            {!poolError && pools.length === 0 && (
              <Typography variant="body2" className={classes.secondary}>
                No worker pool in this environment.
              </Typography>
            )}
            {pools.map(pool => (
              <Box
                key={`${pool.namespace}/${pool.name}`}
                className={classes.environment}
              >
                <Box className={classes.heading}>
                  <Typography variant="subtitle2" component="h3">
                    Worker pool{' '}
                    <span className={classes.mono}>{pool.name}</span>
                  </Typography>
                  <Typography variant="body2" className={classes.secondary}>
                    {describePool(pool)}
                  </Typography>
                </Box>
                {pool.workers.length === 0 ? (
                  <Typography variant="body2" className={classes.secondary}>
                    No worker has registered with Agent Substrate yet.
                  </Typography>
                ) : (
                  <WorkersTable workers={pool.workers} />
                )}
              </Box>
            ))}
            <Typography variant="subtitle2" component="h3">
              Actor templates
            </Typography>
            {templates.length === 0 ? (
              <Typography variant="body2" className={classes.secondary}>
                No agent component is deployed to this environment.
              </Typography>
            ) : (
              <TemplatesTable namespace={namespace} rows={templates} />
            )}
          </Box>
        );
      })}
    </Box>
  );
};
