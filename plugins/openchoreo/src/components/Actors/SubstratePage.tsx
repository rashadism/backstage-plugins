import { useCallback, useEffect, useMemo, useState } from 'react';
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
  TextField,
  Typography,
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import { Autocomplete } from '@material-ui/lab';
import { Content, Header, Link, Page } from '@backstage/core-components';
import { useApi, useRouteRef } from '@backstage/core-plugin-api';
import { catalogApiRef, entityRouteRef } from '@backstage/plugin-catalog-react';
import { useSearchParams } from 'react-router-dom';
import {
  MultiSelectFilter,
  PageLoader,
  StatusBadge,
} from '@openchoreo/backstage-design-system';
import { EmptyState, ErrorState } from '@openchoreo/backstage-plugin-react';
import {
  CHOREO_ANNOTATIONS,
  isAteComponent,
  type AteProjectTemplate,
} from '@openchoreo/backstage-plugin-common';
import { getErrorMessage } from '../../utils/errorUtils';
import { describeSleep, describeTemplate } from './actorState';
import { RefreshControl } from './RefreshControl';
import { type StateTile, StateTiles } from './StateTiles';
import { useAteApi } from './useAteApi';
import { usePolledData } from './usePolledData';

const useStyles = makeStyles(theme => ({
  root: { display: 'flex', flexDirection: 'column', gap: theme.spacing(2) },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing(2),
  },
  project: { width: 320 },
  option: { display: 'flex', width: '100%', alignItems: 'baseline' },
  optionCount: { marginLeft: 'auto', color: theme.palette.text.secondary },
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

interface AgentProject {
  namespace: string;
  name: string;
  agents: number;
}

const projectKey = (p: { namespace: string; name: string }) =>
  `${p.namespace}/${p.name}`;

/** Projects that have at least one component running on Agent Substrate, from the catalog. */
function useAgentProjects() {
  const catalogApi = useApi(catalogApiRef);
  const [projects, setProjects] = useState<AgentProject[]>();
  const [error, setError] = useState<Error>();

  useEffect(() => {
    let cancelled = false;
    catalogApi
      .getEntities({
        filter: { kind: 'Component' },
        fields: [
          'kind',
          'metadata.name',
          'metadata.namespace',
          'metadata.labels',
          'metadata.annotations',
        ],
      })
      .then(response => {
        if (cancelled) {
          return;
        }
        const byKey = new Map<string, AgentProject>();
        for (const entity of response.items.filter(isAteComponent)) {
          const name =
            entity.metadata.annotations?.[CHOREO_ANNOTATIONS.PROJECT];
          const namespace =
            entity.metadata.annotations?.[CHOREO_ANNOTATIONS.NAMESPACE] ??
            entity.metadata.namespace;
          if (!name || !namespace) {
            continue;
          }
          const key = projectKey({ namespace, name });
          const entry = byKey.get(key) ?? { namespace, name, agents: 0 };
          entry.agents++;
          byKey.set(key, entry);
        }
        setProjects(
          [...byKey.values()].sort((a, b) =>
            projectKey(a).localeCompare(projectKey(b)),
          ),
        );
      })
      .catch(e => !cancelled && setError(e));
    return () => {
      cancelled = true;
    };
  }, [catalogApi]);

  return { projects, error };
}

/** The Substrate page: the actor templates of a project, one per agent component and environment. */
export const SubstratePage = () => {
  const classes = useStyles();
  const api = useAteApi();
  const entityRoute = useRouteRef(entityRouteRef);
  const [searchParams, setSearchParams] = useSearchParams();
  const { projects, error: projectsError } = useAgentProjects();

  const requested = searchParams.get('project');
  const project =
    projects?.find(p => projectKey(p) === requested) ?? projects?.[0];
  const namespace = project?.namespace;
  const projectName = project?.name;

  const load = useMemo(() => {
    if (!namespace || !projectName) {
      return undefined;
    }
    return () => api.fetchProjectTemplates(namespace, projectName);
  }, [api, namespace, projectName]);
  const { data, error, loading, refreshing, updatedAt, refresh } =
    usePolledData(load);

  const [environments, setEnvironments] = useState<Set<string>>(new Set());
  useEffect(() => setEnvironments(new Set()), [namespace, projectName]);

  const rows = useMemo(() => data ?? [], [data]);
  const environmentNames = useMemo(
    () => [...new Set(rows.map(r => r.environment))].sort(),
    [rows],
  );
  const shown = useMemo(
    () =>
      rows
        .filter(r => environments.size === 0 || environments.has(r.environment))
        .sort(
          (a, b) =>
            a.componentName.localeCompare(b.componentName) ||
            a.environment.localeCompare(b.environment),
        ),
    [rows, environments],
  );

  const totals = useMemo(() => {
    const sum = { running: 0, suspended: 0, failed: 0 };
    for (const row of shown) {
      for (const revision of row.template?.revisions ?? []) {
        sum.running += revision.sessions.awake;
        sum.suspended += revision.sessions.suspended;
        sum.failed += revision.sessions.failed;
      }
    }
    return sum;
  }, [shown]);

  const actorsHref = useCallback(
    (row: AteProjectTemplate) =>
      `${entityRoute({
        kind: 'component',
        namespace: namespace ?? 'default',
        name: row.componentName,
      })}/actors?env=${encodeURIComponent(row.environment)}`,
    [entityRoute, namespace],
  );

  const tiles: StateTile[] = [
    {
      key: 'templates',
      label: 'Templates',
      count: shown.length,
      tone: 'neutral',
    },
    {
      key: 'running',
      label: 'Running actors',
      count: totals.running,
      tone: 'success',
    },
    {
      key: 'suspended',
      label: 'Suspended actors',
      count: totals.suspended,
      tone: 'muted',
    },
    {
      key: 'failed',
      label: 'Failed actors',
      count: totals.failed,
      tone: 'error',
    },
  ];

  const table = () => {
    if (loading && !data) {
      return <PageLoader />;
    }
    if (!data) {
      return (
        <ErrorState
          title="Could not load the project's actor templates"
          message={error ? getErrorMessage(error) : ''}
          onRetry={refresh}
        />
      );
    }
    if (rows.length === 0) {
      return (
        <EmptyState
          title="Nothing deployed yet"
          description="This project's agents are not deployed to an environment. A template appears here once one is."
        />
      );
    }
    return (
      <>
        <StateTiles ariaLabel="Totals for the templates shown" tiles={tiles} />
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label="Actor templates">
            <TableHead>
              <TableRow>
                <TableCell>Component</TableCell>
                <TableCell>Environment</TableCell>
                <TableCell>Template</TableCell>
                <TableCell>Revision</TableCell>
                <TableCell>Sleep</TableCell>
                <TableCell>Actors</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {shown.map(row => {
                const display = row.template
                  ? describeTemplate(row.template)
                  : undefined;
                const serving =
                  row.template?.revisions.find(
                    r => r.revision === row.template?.readyRevision,
                  ) ?? row.template?.revisions[0];
                const sessions = (row.template?.revisions ?? []).reduce(
                  (sum, r) => ({
                    total: sum.total + r.sessions.total,
                    awake: sum.awake + r.sessions.awake,
                    suspended: sum.suspended + r.sessions.suspended,
                    failed: sum.failed + r.sessions.failed,
                  }),
                  { total: 0, awake: 0, suspended: 0, failed: 0 },
                );
                const message = row.error ?? display?.message;
                return (
                  <TableRow key={row.releaseBindingName} hover>
                    <TableCell>
                      <Link to={actorsHref(row)}>{row.componentName}</Link>
                      <Chip
                        size="small"
                        variant="outlined"
                        label={row.componentType}
                        className={classes.typeChip}
                      />
                    </TableCell>
                    <TableCell>{row.environment}</TableCell>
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
      </>
    );
  };

  const body = () => {
    if (projectsError) {
      return (
        <ErrorState
          title="Could not load projects"
          message={getErrorMessage(projectsError)}
        />
      );
    }
    if (!projects) {
      return <PageLoader />;
    }
    if (!project) {
      return (
        <EmptyState
          title="No project runs on Agent Substrate yet"
          description="Create a component with an ate component type, such as ate/agent, in a project whose type supports it. The project then shows up here."
        />
      );
    }
    return (
      <Box className={classes.root}>
        <Box className={classes.toolbar}>
          <Autocomplete
            className={classes.project}
            size="small"
            disableClearable
            options={projects}
            value={project}
            getOptionLabel={projectKey}
            getOptionSelected={(a, b) => projectKey(a) === projectKey(b)}
            onChange={(_, next) => {
              const params = new URLSearchParams(searchParams);
              params.set('project', projectKey(next));
              setSearchParams(params, { replace: true });
            }}
            renderOption={option => (
              <span className={classes.option}>
                {projectKey(option)}
                <span className={classes.optionCount}>
                  {option.agents} {option.agents === 1 ? 'agent' : 'agents'}
                </span>
              </span>
            )}
            renderInput={params => (
              <TextField {...params} variant="outlined" label="Project" />
            )}
          />
          {environmentNames.length > 1 && (
            <MultiSelectFilter
              label="Environment"
              groups={[
                {
                  options: environmentNames.map(e => ({ value: e, label: e })),
                },
              ]}
              allValues={environmentNames}
              selected={environments}
              onChange={setEnvironments}
            />
          )}
          <RefreshControl
            updatedAt={updatedAt}
            refreshing={refreshing || loading}
            error={data && error ? getErrorMessage(error) : undefined}
            onRefresh={refresh}
          />
        </Box>
        {table()}
      </Box>
    );
  };

  return (
    <Page themeId="tool">
      <Header
        title="Substrate"
        subtitle="Actor templates of the components that run on Agent Substrate"
      />
      <Content>{body()}</Content>
    </Page>
  );
};
