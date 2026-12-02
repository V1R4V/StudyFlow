// "claude-sonnet-5-5" -> "Sonnet 5.5". An id in a shape we don't know is shown as it is.
export function modelLabel(id) {
  const match = /^claude-([a-z]+)-(\d+)-(\d+)(?:-\d{8})?$/.exec(id || '');
  return match ? `${match[1][0].toUpperCase()}${match[1].slice(1)} ${match[2]}.${match[3]}` : id || '';
}
