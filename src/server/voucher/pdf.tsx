import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Document, Image as PdfImage, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { voucherCopy, voucherPostColumns } from '@/features/voucher/presentation';
import type { VoucherField, VoucherView } from './build';

// The PDF renderer needs concrete colors because it runs outside the browser.
const theme = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
function themeColor(token: string) {
  const color = theme.match(new RegExp(`^\\s*--${token}:\\s*(#[0-9a-f]+)\\s*;`, 'im'))?.[1];
  if (!color) throw new Error('Missing PDF theme color: ' + token);
  return color;
}
const green = themeColor('brand-green');
const paper = themeColor('surface');
const ntasLogo = readFileSync(join(process.cwd(), 'public/logos/ntas-voucher.jpg'));
const styles = StyleSheet.create({
  page: { fontFamily: 'Helvetica', fontSize: 8, color: themeColor('print-ink'), padding: 24, minHeight: 841.89, maxHeight: 841.89 },
  copy: { height: 388, flexShrink: 0 },
  denseCopy: { fontSize: 7 },
  copyLabelRow: { position: 'absolute', top: 0, right: 0 },
  copyLabel: { fontSize: 8, fontWeight: 700, color: green },
  heading: { textAlign: 'center', color: green, borderBottomWidth: 1, borderBottomColor: green, paddingBottom: 3 },
  branding: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 42 },
  logo: { position: 'absolute', top: 0, left: 0, width: 36, height: 36 },
  agency: { fontWeight: 700, fontSize: 10 },
  title: { backgroundColor: green, color: paper, fontWeight: 700, fontSize: 12, marginTop: 3, flexShrink: 0 },
  voucher: { fontFamily: 'Courier', fontWeight: 700, fontSize: 13, textAlign: 'center', marginTop: 2, marginBottom: 1.5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '33.333%', paddingRight: 5, paddingBottom: 1 },
  label: { fontWeight: 700, color: green },
  section: { fontSize: 9, fontWeight: 700, color: green, borderBottomWidth: 0.6, borderBottomColor: green, marginTop: 2, paddingBottom: 1, marginBottom: 1 },
  tableColumns: { flexDirection: 'row', justifyContent: 'space-between' },
  tableHalf: { width: '49%', fontSize: 7 },
  row: { flexDirection: 'row', borderBottomWidth: 0.4, borderBottomColor: green },
  tableHead: { backgroundColor: green, color: paper, fontWeight: 700 },
  post: { width: '83%', paddingHorizontal: 3, paddingVertical: 0.8 },
  fee: { width: '17%', paddingHorizontal: 3, paddingVertical: 0.8, textAlign: 'right' },
  total: { fontWeight: 700, marginTop: 2 },
  note: { borderWidth: 0.6, borderColor: themeColor('sample-failure-border'), paddingHorizontal: 3, paddingVertical: 1, marginTop: 1.5, fontSize: 6.2, flexShrink: 0 },
  noteHeading: { fontWeight: 700, color: themeColor('sample-failure-text') },
  cut: { borderTopWidth: 0.8, borderTopColor: themeColor('sample-file-border'), borderTopStyle: 'dashed', marginBottom: 8 },
  footer: { position: 'absolute', bottom: 18, left: 24, right: 24, borderTopWidth: 0.6, borderTopColor: green, paddingTop: 3, fontSize: 7 },
});

const breakLongName = (word: string) => word.match(/.{1,24}/gu) ?? [word];

function Fields({ fields, compact }: { fields: VoucherField[]; compact: boolean }) {
  return <View style={styles.grid}>
    {fields.map(({ label, value }) => {
      const wrapName = label === 'Name' || label === 'Father / husband name' ? breakLongName : undefined;
      return <View key={label} style={styles.cell}>
        {compact ? <Text hyphenationCallback={wrapName}><Text style={styles.label}>{label}: </Text>{value}</Text> : <>
          <Text style={styles.label}>{label}</Text>
          <Text hyphenationCallback={wrapName}>{value}</Text>
        </>}
      </View>;
    })}
  </View>;
}

function PostTable({ posts, half, category }: { category?: boolean; posts: readonly VoucherView['posts'][number][]; half?: boolean }) {
  return <View style={half ? styles.tableHalf : undefined}>
    <View style={[styles.row, styles.tableHead]}>
      <Text style={styles.post}>{category ? 'Category' : voucherCopy.post}</Text>
      <Text style={styles.fee}>{voucherCopy.fee}</Text>
    </View>
    {posts.map((post) => <View key={post.key} style={styles.row}>
      <Text style={styles.post}>{post.label}</Text>
      <Text style={styles.fee}>{post.fee}</Text>
    </View>)}
  </View>;
}

function Copy({ view, label }: { view: VoucherView; label: 'CANDIDATE COPY' | 'BANK COPY' }) {
  const columns = voucherPostColumns(view.posts);
  const dense = columns.length > 1 || [...view.candidate, ...view.bank].some(({ value }) => value.length > 100);
  return <View style={dense ? [styles.copy, styles.denseCopy] : styles.copy} wrap={false}>
    <View style={styles.copyLabelRow}><Text style={styles.copyLabel}>{label}</Text></View>
    <View style={styles.heading}>
      <View style={styles.branding}>
        <PdfImage style={styles.logo} src={{ data: ntasLogo, format: 'jpg' }} />
        <Text style={styles.agency}>{view.agency}</Text>
        <Text>{view.organisation}</Text>
        <Text>{view.screeningTest}</Text>
      </View>
      <Text style={styles.title}>{voucherCopy.title}</Text>
    </View>
    <Text style={styles.voucher}>Voucher ID {view.voucherNo}</Text>
    <Fields fields={view.details} compact={dense} />
    <Text style={styles.section}>{voucherCopy.candidate}</Text>
    <Fields fields={view.candidate} compact={dense} />
    <Text style={styles.section}>{voucherCopy.posts}</Text>
    {view.feeByCategory && <>
      <Text style={{ fontSize: 6.5 }}>{view.selectedPosts.join('; ')}</Text>
      <Text style={styles.section}>Fee by category</Text>
    </>}
    {columns.length === 1 ? <PostTable posts={columns[0]} category={view.feeByCategory} /> : <View style={styles.tableColumns}>
      {columns.map((posts, index) => <PostTable key={index} posts={posts} half category={view.feeByCategory} />)}
    </View>}
    <View style={[styles.row, styles.total]}>
      <Text style={styles.post}>{voucherCopy.total}</Text>
      <Text style={styles.fee}>{view.total}</Text>
    </View>
    <Text>{view.amountInWords}</Text>
    <Text style={styles.section}>{voucherCopy.deposit}</Text>
    <Fields fields={view.bank} compact={dense} />
    <Text style={styles.section}>{voucherCopy.instructions}</Text>
    <Text>{view.instructions.join('\n')}</Text>
    <View style={styles.note}>
      <Text style={styles.noteHeading}>{view.importantNote.heading}</Text>
      {view.importantNote.points.map((point, index) => <Text key={point}>{index + 1}. {point}</Text>)}
    </View>
  </View>;
}

export function renderVoucherPdf(view: VoucherView) {
  return renderToBuffer(<Document title={voucherCopy.title} author={view.agency} language="en-PK">
    <Page size="A4" orientation="portrait" wrap={false} style={styles.page}>
      <Copy view={view} label="CANDIDATE COPY" />
      <View style={styles.cut} />
      <Copy view={view} label="BANK COPY" />
      <Text style={styles.footer}>Generated {view.generatedAt} (Pakistan time){view.demoBank ? ' | DEMO account details' : ''}</Text>
    </Page>
  </Document>);
}
