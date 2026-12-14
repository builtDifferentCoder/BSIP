import Image from 'next/image';
import { site } from '@/config/site';
import { voucherCopy, voucherPostColumns } from '@/features/voucher/presentation';
import type { VoucherField, VoucherView } from '@/server/voucher/build';

export function VoucherDetails({ fields }: { fields: VoucherField[] }) {
  return <dl className="row3 voucher-details">
    {fields.map(({ label, value }) => <div key={label}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>)}
  </dl>;
}

export function VoucherImportantNote({ note }: { note: VoucherView['importantNote'] }) {
  return <section className="voucher-note" aria-label="Important note">
    <strong className="voucher-note-heading">{note.heading}</strong>
    <ol>{note.points.map((point) => <li key={point}>{point}</li>)}</ol>
  </section>;
}

export function VoucherPreview({ view, compact = false }: { view: VoucherView; compact?: boolean }) {
  const columns = voucherPostColumns(view.posts);
  return <div className={compact ? "paybox voucher-preview voucher-compact" : "paybox voucher-preview"}>
    <div className="voucher-heading">
      <Image src="/logos/ntas-voucher.jpg" alt={site.logos.agency.alt} width={64} height={64} className="voucher-heading-logo" />
      <strong>{view.agency}</strong>
      <div>{view.organisation}</div>
      <div>{view.screeningTest}</div>
      <h3>{voucherCopy.title}</h3>
    </div>
    <div className="voucher">Voucher ID {view.voucherNo}</div>
    <VoucherDetails fields={view.details} />
    <h3>{voucherCopy.candidate}</h3>
    <VoucherDetails fields={view.candidate} />
    <h3>{voucherCopy.posts}</h3>
    {view.feeByCategory && <><p>{view.selectedPosts.join('; ')}</p><h3>Fee by category</h3></>}
    <div className={columns.length > 1 ? 'row2' : undefined}>{columns.map((posts, index) => <table className="acad" key={index}>
      <thead><tr><th scope="col">{view.feeByCategory ? 'Category' : voucherCopy.post}</th><th scope="col">{voucherCopy.fee}</th></tr></thead>
      <tbody>{posts.map((post) => <tr key={post.key}><td>{post.label}</td><td>{post.fee}</td></tr>)}</tbody>
    </table>)}</div>
    <p><b>{voucherCopy.total} {view.total}</b></p>
    <p className="muted">{view.amountInWords}</p>
    <h3>{voucherCopy.deposit}</h3>
    <VoucherDetails fields={view.bank} />
    {!compact && <>
      <h3>{voucherCopy.instructions}</h3>
      {view.instructions.map((line) => <p key={line} className="hint">{line}</p>)}
    </>}
    <VoucherImportantNote note={view.importantNote} />
  </div>;
}
