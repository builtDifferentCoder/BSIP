'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, TextField } from '@/components/ui';
import { FieldMessage, FileField, Required, removedMessage } from '@/components/ui/FileField';
import { ApplicationRequestError, requestJson, type FormFieldError } from '@/features/application/client-api';
import { clearSavedFiles, readPickedFiles, writeFiles } from '@/features/application/local-backup/storage';
import type { FileRef } from '@/features/application/schema/file-ref';
import { paymentChannels, receiptSchema, type ReceiptConfig } from '@/features/application/schema/receipt';
import { registerLogoutCleanup } from '@/features/auth/logout';
import { pickedFileError, uploadDocument, uploadSizeError } from '@/features/uploads/client';
import { fileIdentity } from '@/features/application/schema/file-ref';
import { prepareDocument } from '@/features/uploads/compress';
import { publicEnv } from '@/lib/env';

const receiptPath = 'receipt';

export function ReceiptForm({ userId, config }: { userId: string; config: ReceiptConfig }) {
  const router = useRouter();
  const [pending, setPending] = useState<File>();
  const [preparing, setPreparing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [notice, setNotice] = useState('');
  const [status, setStatus] = useState<{ text: string; error?: boolean }>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [expired, setExpired] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const preparedWrite = useRef<Promise<void> | undefined>(undefined);
  const uploaded = useRef<FileRef | undefined>(undefined);
  const saving = useRef(false);

  useEffect(() => {
    let mounted = true;
    void readPickedFiles(userId, receiptPath).then(([file]) => {
      if (mounted && !controller.current && file) setPending(file);
    }).catch(() => {});
    return () => { mounted = false; controller.current?.abort(); };
  }, [userId]);

  useEffect(() => registerLogoutCleanup(async () => {
    controller.current?.abort();
    await preparedWrite.current?.catch(() => {});
  }), []);

  async function pick([selected]: File[]) {
    if (!selected || saving.current || complete) return;
    const reason = pickedFileError(selected, config);
    if (reason) { setStatus({ text: reason, error: true }); return; }
    controller.current?.abort();
    const next = new AbortController();
    controller.current = next;
    const { signal } = next;
    setPreparing(true);
    setErrors((previous) => ({ ...previous, receipt: '' }));
    setStatus(selected.type === 'application/pdf' ? undefined : { text: 'Compressing…' });
    try {
      const file = await prepareDocument(selected, {
        maxEdge: publicEnv.NEXT_PUBLIC_IMAGE_MAX_PX_DOC, targetKB: publicEnv.NEXT_PUBLIC_IMAGE_TARGET_KB,
      }, signal);
      signal.throwIfAborted();
      const sizeError = uploadSizeError(file.size, config.maxUploadBytes);
      if (sizeError) throw new Error(sizeError);
      uploaded.current = undefined;
      setPending(file);
      setStatus(undefined);
      const writing = (preparedWrite.current ?? Promise.resolve()).catch(() => {}).then(() => writeFiles(userId, receiptPath, [file]));
      preparedWrite.current = writing;
      await writing;
    } catch (error) {
      if (!signal.aborted) setStatus({
        text: error instanceof Error ? error.message : 'Could not prepare this file.', error: true,
      });
    } finally {
      if (!signal.aborted) setPreparing(false);
    }
  }

  function remove() {
    if (saving.current || complete) return;
    controller.current?.abort();
    controller.current = new AbortController();
    uploaded.current = undefined;
    setPending(undefined);
    setPreparing(false);
    setStatus({ text: removedMessage });
    const writing = (preparedWrite.current ?? Promise.resolve()).catch(() => {}).then(() => writeFiles(userId, receiptPath, []));
    preparedWrite.current = writing;
    void writing.catch(() => setStatus({ text: 'Could not update the receipt backup on this device.', error: true }));
  }

  function highlight(fields: FormFieldError[]) {
    const mapped = Object.fromEntries(fields.map(({ path, message }) => [path.split('.')[0], message]));
    setErrors(mapped);
    const first = Object.keys(mapped)[0];
    if (first) requestAnimationFrame(() => document.getElementById(first)?.focus());
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current || preparing || complete) return;
    setErrors({});
    setNotice('');
    setStatus(undefined);
    const schema = receiptSchema(config);
    const details = schema.omit({ receipt: true }).safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!details.success || !pending) {
      const fields = !details.success ? details.error.issues.map(({ path, message }) => ({ path: path.join('.'), message })) : [];
      if (!pending) fields.push({ path: receiptPath, message: 'Attach your payment receipt.' });
      highlight(fields);
      return;
    }
    saving.current = true;
    setBusy(true);
    const operation = new AbortController();
    controller.current = operation;
    try {
      const receipt = uploaded.current ?? await uploadDocument(receiptPath, pending, config.maxUploadBytes,
        (percent) => setStatus({ text: 'Uploading ' + percent + '%' }), operation.signal);
      uploaded.current = receipt;
      const parsed = schema.safeParse({ ...details.data, receipt });
      if (!parsed.success) {
        highlight(parsed.error.issues.map(({ path, message }) => ({ path: path.join('.'), message })));
        return;
      }
      setStatus(undefined);
      await requestJson('/api/vouchers/me/receipt', 'POST', { ...parsed.data, receipt: fileIdentity(receipt) }, operation.signal);
      setComplete(true);
      await clearPending(pending);
      router.refresh();
    } catch (error) {
      if (operation.signal.aborted) return;
      if (error instanceof ApplicationRequestError) {
        if (error.status === 401) setExpired(true);
        if (error.code === 'INVALID_FILE') uploaded.current = undefined;
        if (error.code === 'RECEIPT_ALREADY_SUBMITTED' || error.code === 'RECEIPT_UNAVAILABLE') {
          setComplete(true);
          await clearPending(pending);
          router.refresh();
          return;
        }
        highlight(error.fields);
      }
      setStatus(undefined);
      setNotice(error instanceof Error ? error.message : 'Could not submit the receipt. Try again.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function clearPending(file: File) {
    await preparedWrite.current?.catch(() => {});
    await clearSavedFiles(userId, { [receiptPath]: [file] }).catch(() => {});
  }

  const disabled = busy || complete;
  return <Card id="payment-receipt">
    <h2>Upload Payment Receipt</h2>
    {complete ? <div className="result warn" role="status">Receipt received — waiting for verification.</div> : <form noValidate onSubmit={(event) => void submit(event)}>
      {notice && <div className="result no" role="alert">{notice}{expired && <> <a href="/login?next=/voucher">Log in again</a>.</>}</div>}
      <TextField id="transactionRef" name="transactionRef" label="Transaction / reference no." required
        disabled={disabled} maxLength={40} error={errors.transactionRef} />
      <div className="row2">
        <TextField id="paidAmount" name="paidAmount" label="Amount paid" required disabled={disabled}
          type="number" min={config.voucherAmount} max={2_147_483_647} error={errors.paidAmount} />
        <TextField id="paidOn" name="paidOn" label="Date paid" required disabled={disabled}
          type="date" min={config.issuedOn} max={config.today} error={errors.paidOn} />
      </div>
      <label htmlFor="paymentChannel">Payment channel <Required /></label>
      <select id="paymentChannel" name="paymentChannel" required disabled={disabled}
        aria-invalid={!!errors.paymentChannel} aria-describedby={errors.paymentChannel ? 'paymentChannel-error' : undefined}>
        <option value="">— Select —</option>
        {paymentChannels.map((channel) => <option key={channel}>{channel}</option>)}
      </select>
      <FieldMessage path="paymentChannel" message={errors.paymentChannel} />
      <FileField path={receiptPath} label="Payment receipt" required accept={config.allowedUploadTypes.join(',')}
        disabled={disabled} remove={remove} pick={(files) => void pick(files)} pending={pending ? [pending] : []} status={status}
        message={errors.receipt} />
      <Button type="submit" disabled={disabled || preparing || expired}>{busy ? 'Submitting…' : 'Submit receipt'}</Button>
    </form>}
  </Card>;
}
