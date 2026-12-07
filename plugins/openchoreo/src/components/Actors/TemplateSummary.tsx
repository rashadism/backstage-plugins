import { Box, Typography } from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import { StatusBadge } from '@openchoreo/backstage-design-system';
import type { AteTemplateStatus } from '@openchoreo/backstage-plugin-common';
import { describeSleep, describeTemplate } from './actorState';

const useStyles = makeStyles(theme => ({
  root: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing(1, 2),
    padding: theme.spacing(1.5, 2),
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadius,
    backgroundColor: theme.palette.background.paper,
  },
  item: { display: 'flex', alignItems: 'baseline', gap: theme.spacing(0.75) },
  label: { color: theme.palette.text.secondary, fontSize: '0.8125rem' },
  mono: {
    fontFamily: 'monospace',
    fontSize: '0.8125rem',
    whiteSpace: 'nowrap',
  },
  message: { flexBasis: '100%' },
  failed: { color: theme.palette.error.main },
}));

/** One line on the actor template: whether it is ready, its revision and when actors sleep. */
export const TemplateSummary = ({
  template,
}: {
  template: AteTemplateStatus;
}) => {
  const classes = useStyles();
  const display = describeTemplate(template);
  const serving =
    template.revisions.find(r => r.revision === template.readyRevision) ??
    template.revisions[0];
  const onOlder = template.revisions
    .filter(r => r.revision !== template.readyRevision)
    .reduce((sum, r) => sum + r.sessions.total, 0);

  return (
    <Box className={classes.root}>
      <StatusBadge
        status={display.status}
        label={`Template ${display.label.toLowerCase()}`}
      />
      {display.revision && (
        <span className={classes.item}>
          <span className={classes.label}>Revision</span>
          <span className={classes.mono}>{display.revision}</span>
        </span>
      )}
      {serving && (
        <Typography variant="body2" color="textSecondary">
          {describeSleep(serving.sleepTrigger, serving.idleAfterSeconds)}
        </Typography>
      )}
      {template.readyRevision && onOlder > 0 && (
        <Typography variant="body2" color="textSecondary">
          {onOlder} {onOlder === 1 ? 'actor is' : 'actors are'} on an older
          revision
        </Typography>
      )}
      {display.message && (
        <Typography
          variant="body2"
          className={`${classes.message} ${
            display.label === 'Failed' ? classes.failed : ''
          }`}
        >
          {display.message}
        </Typography>
      )}
    </Box>
  );
};
