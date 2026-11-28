export const PUBLIC_STYLE_GROUPS = ['friends', 'article'];

const paths = new Map(PUBLIC_STYLE_GROUPS.filter(group => group !== 'article').map(group => ['/' + group, group]));

/** Use exact page paths, not a substring that could match an article slug. */
export function publicStyleGroup(pathname) {
  const neutral = pathname.replace(/^\/en(?=\/|$)/, '') || '/';
  if (/^\/blog\/[^/]+\/?$/.test(neutral)) return 'article';
  return paths.get(neutral.replace(/\/+$/, '')) || null;
}
