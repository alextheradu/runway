const slackIdPattern = /^[UW][A-Z0-9]{6,20}$/;

export const isSlackId = (value: string | null | undefined): value is string => !!value && slackIdPattern.test(value);

/**
 * Slack profile picture through cachet, Hack Club's public Slack avatar cache. It redirects to
 * the current picture (or Slack's default), so no bot token is needed.
 */
export const slackAvatarUrl = (slackId: string | null | undefined) =>
  isSlackId(slackId) ? `https://cachet.dunkirk.sh/users/${slackId}/r` : null;

export const initialsOf = (label: string) =>
  label
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => [...part][0]!.toUpperCase())
    .join("");
