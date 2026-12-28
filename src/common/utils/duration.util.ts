export function parseDurationToSeconds(raw: string, fallbackSeconds: number): number {
  const value = raw.trim().toLowerCase();
  const match = /^(\d+)(s|m|h|d)?$/.exec(value);
  if (!match) {
    return fallbackSeconds;
  }
  const amount = Number(match[1]);
  const unit = match[2] ?? 's';
  switch (unit) {
    case 's':
      return amount;
    case 'm':
      return amount * 60;
    case 'h':
      return amount * 3600;
    case 'd':
      return amount * 86400;
    default:
      return fallbackSeconds;
  }
}
