const timestamp = new Intl.DateTimeFormat('en-PK', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi',
});

export function adminDate(value: string | null | undefined) {
  return value ? timestamp.format(new Date(value)) : '—';
}
