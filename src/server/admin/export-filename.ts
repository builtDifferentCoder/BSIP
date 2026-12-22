const stamp = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** Names a staff download after its Asia/Karachi creation time, for example BASIP-stats-2026-12-24-0930.pdf. */
export function exportFilename(name: string, extension: string, now: Date) {
  const values = Object.fromEntries(stamp.formatToParts(now).map(({ type, value }) => [type, value]));
  return `BASIP-${name}-${values.year}-${values.month}-${values.day}-${values.hour}${values.minute}.${extension}`;
}
