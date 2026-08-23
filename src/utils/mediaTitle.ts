export function pickMediaTitle(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === 'string') {
      const trimmed = value.replace(/\\[ntr]/g, ' ').replace(/\s+/g, ' ').trim();
      if (trimmed) return trimmed;
    }
  }
  return '';
}

export function stripEpisodeSuffix(title: string): string {
  return title
    .replace(/[\s._-]*s\d{1,2}[\s._-]*e\d{1,2}.*$/i, '')
    .replace(/[\s._-]*e\d{1,3}.*$/i, '')
    .trim();
}
