import 'server-only';
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { site } from '@/config/site';
import { postCountLabel, postReceiptLegend, postStatsGroups, postStreamCounts, statsTiles, type StatsQuery } from '@/features/admin/stats';
import type { ApplicantStatus } from '@/features/admin/status-colors';
import type { AdminStats } from './stats';

const green = '#006017';
const darkGreen = '#003912';
const gold = '#F5BA14';
const statusColors: Record<ApplicantStatus, string> = {
  not_submitted: '#C9CFCA', pending: gold, unverified: '#C2410C', verified: darkGreen, rejected: '#B3261E',
};
const styles = StyleSheet.create({
  page: { padding: 32, paddingBottom: 45, fontSize: 9, color: '#222222' },
  header: { borderBottomWidth: 2, borderBottomColor: gold, paddingBottom: 8, marginBottom: 10 },
  title: { color: darkGreen, fontSize: 19, fontFamily: 'Helvetica-Bold', marginVertical: 5 },
  section: { fontSize: 12, fontFamily: 'Helvetica-Bold', color: green, marginTop: 12, marginBottom: 5 },
  tiles: { flexDirection: 'row', gap: 6, marginBottom: 5 },
  tile: { flex: 1, backgroundColor: '#F1F7F2', padding: 6 },
  number: { color: darkGreen, fontSize: 15, fontFamily: 'Helvetica-Bold', marginTop: 3 },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 0.5, borderBottomColor: '#C6DCCB', paddingVertical: 4 },
  columnHeader: { backgroundColor: '#F1F7F2', color: darkGreen, fontFamily: 'Helvetica-Bold' },
  label: { flexGrow: 1, flexBasis: 0, paddingHorizontal: 4 },
  value: { width: 58, paddingHorizontal: 3, textAlign: 'right' },
  scale: { width: 90, paddingHorizontal: 5 },
  labelledScale: { width: 150, paddingHorizontal: 5, flexDirection: 'row', alignItems: 'center', gap: 4 },
  note: { color: '#555555', marginBottom: 5 },
  bar: { height: 5, borderRadius: 1 },
  footer: { position: 'absolute', bottom: 22, right: 32, color: '#555555' },
});

type Row = { label: string; count: number; cells?: (number | string)[]; receipts?: number; color?: string };
type TableProps = {
  title: string; rows: Row[]; labelHeader: string; countHeader: string;
  extraHeaders?: string[]; receiptHeader?: string; note?: string; total?: Row; bookmark?: string;
};

function StatsTable({ title, rows, labelHeader, countHeader, extraHeaders = [], receiptHeader, note, total, bookmark }: TableProps) {
  const largest = rows.reduce((max, row) => Math.max(max, row.count), 1);
  const scale = receiptHeader ? styles.labelledScale : styles.scale;
  // React PDF renders Text bookmarks, but its TextProps declaration omits the property.
  const headingProps = { style: styles.section, minPresenceAhead: 35, bookmark };
  return <View>
    <Text {...headingProps}>{title}</Text>
    {note && <Text style={styles.note} minPresenceAhead={35}>{note}</Text>}
    <View style={[styles.row, styles.columnHeader]} wrap={false} minPresenceAhead={22}>
      <Text style={styles.label}>{labelHeader}</Text>
      {[...extraHeaders, countHeader, ...(receiptHeader ? [receiptHeader] : [])].map((label) => <Text key={label} style={styles.value}>{label}</Text>)}
      <Text style={scale}>Relative count</Text>
    </View>
    {!rows.length && <Text>No data yet</Text>}
    {[...rows, ...(total ? [total] : [])].map((row) => {
      const isTotal = row === total;
      return <View key={row.label} style={isTotal ? [styles.row, styles.columnHeader] : styles.row} wrap={false}>
        <Text style={styles.label}>{row.label}</Text>
        {[...(row.cells ?? []), row.count, ...(row.receipts === undefined ? [] : [row.receipts])].map((value, index) => <Text key={index} style={styles.value}>{value}</Text>)}
        <View style={scale}>
          {!isTotal && row.count > 0 && <View style={[styles.bar, { width: 80 * row.count / largest, backgroundColor: row.color ?? green }]} />}
          {row.receipts !== undefined && <Text>{postCountLabel({ count: row.count, receipts: row.receipts })}</Text>}
        </View>
      </View>;
    })}
  </View>;
}

const rangeLabels = { '7d': 'Last 7 days', '30d': 'Last 30 days', all: 'All time' };
const timeZone = 'Asia/Karachi';

export function statsPdfFilename(now: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `BASIP-stats-${values.year}-${values.month}-${values.day}-${values.hour}${values.minute}.pdf`;
}

export function renderStatsPdf(data: AdminStats, query: StatsQuery, now: Date) {
  const generated = new Intl.DateTimeFormat('en-PK', { timeZone, dateStyle: 'long', timeStyle: 'short' }).format(now);
  return renderToBuffer(<Document title="BASIP Admin statistics" author={site.agencyName}>
    <Page size="A4" style={styles.page}>
      <View style={styles.header} wrap={false}>
        <Text>{site.agencyName}</Text>
        <Text>{site.organisation} ({site.organisationShort})</Text>
        <Text style={styles.title}>Admin statistics</Text>
        <Text>Generated {generated} (Asia/Karachi)</Text>
        <Text>Registration range: {rangeLabels[query.range]} · {query.granularity === 'week' ? 'Weekly' : 'Daily'}</Text>
      </View>
      <View style={styles.tiles} wrap={false}>
        {statsTiles(data.totals).map(([label, count]) => <View key={label} style={styles.tile}>
          <Text>{label}</Text><Text style={styles.number}>{count}</Text>
        </View>)}
      </View>
      <StatsTable title="Applicants by voucher status" labelHeader="Status" countHeader="Applicants" extraHeaders={['%']}
        rows={data.statuses.map((row) => ({
          ...row, color: statusColors[row.key], cells: [`${data.totals.registered ? (100 * row.count / data.totals.registered).toFixed(1) : '0.0'}%`],
        }))} />
      <StatsTable title="Test centres by province" labelHeader="Province" countHeader="Applicants" rows={data.centreProvinces} />
      <StatsTable title="Applicants by test centre" labelHeader="Test centre" countHeader="Applicants" rows={data.centres} />
      {postStatsGroups(data.posts).map(({ label, title, rows, count, receipts, seats }) => <StatsTable key={label} title={title}
        bookmark={label + ' post statistics'} labelHeader="Post" countHeader="Applications" extraHeaders={['BPS', 'Seats']}
        receiptHeader={'Receipt\nuploaded'} note={postReceiptLegend}
        rows={rows.map((row) => ({
          label: row.streams ? row.label + '\n' + postStreamCounts(row.streams) : row.label,
          count: row.count, receipts: row.receipts, cells: [row.bps, row.seats],
        }))}
        total={{ label: 'Total', count, receipts, cells: ['—', seats] }} />)}
      <StatsTable title="Applicants by region" labelHeader="Province" countHeader="Applicants" rows={data.provinces} />
      <StatsTable title="Top 10 districts" labelHeader="District and province" countHeader="Applicants"
        rows={data.districts.map((row) => ({ label: row.district + ' (' + row.province + ')', count: row.count }))} />
      <StatsTable title="Registrations over time" labelHeader={query.granularity === 'week' ? 'Week beginning' : 'Date'}
        countHeader="Registrations" rows={data.registrations} />
      <Text style={styles.footer} fixed render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </Page>
  </Document>);
}
