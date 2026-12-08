import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { fileRef } from '@/features/application/__tests__/fixtures';
import { FileField } from './FileField';

const props = {
  path: 'certificate', label: 'Experience certificate', accept: '.jpg,.png,.pdf',
  pick: vi.fn(), remove: vi.fn(),
};
const viewable = (name: string) => ({ ...fileRef(name, 'pdf'), viewUrl: 'https://example.invalid/view' });

it('shows a custom picker and the allowed formats when no file is attached', () => {
  const html = renderToStaticMarkup(createElement(FileField, props));
  expect(html).toContain('class="sr-only"');
  expect(html).toContain('>Choose file</button>');
  expect(html).toContain('JPG, PNG or PDF, up to');
  expect(html).not.toContain('No file chosen');
});

it('shows the attached file, size and View, Replace and Delete actions', () => {
  const html = renderToStaticMarkup(createElement(FileField, { ...props, files: [viewable('work')] }));
  expect(html).toContain('work.pdf · 1 KB');
  expect(html).toContain('>View</a>');
  expect(html).toContain('>Replace</button>');
  expect(html).toContain('Delete work.pdf');
  expect(html).not.toContain('No file chosen');
});

it('lists multiple files with Delete and Add another, and keeps locked files viewable', () => {
  const files = [viewable('first'), viewable('second')];
  const editable = renderToStaticMarkup(createElement(FileField, { ...props, files, multiple: true }));
  expect(editable).toContain('Delete first.pdf');
  expect(editable).toContain('Delete second.pdf');
  expect(editable).toContain('+ Add another certificate');
  expect(editable).not.toContain('Replace');

  const locked = renderToStaticMarkup(createElement(FileField, { ...props, files, multiple: true, lockedNote: 'Locked' }));
  expect(locked.match(/>View<\/a>/g)).toHaveLength(2);
  expect(locked).not.toContain('type="file"');
  expect(locked).not.toContain('Delete');
  expect(locked).not.toContain('Add another');
});

it('shows a migration status in place of a legacy file link', () => {
  const html = renderToStaticMarkup(createElement(FileField, { ...props,
    files: [{ ...fileRef('legacy', 'pdf'), storageLegacy: true }], lockedNote: 'Locked',
  }));
  expect(html).toContain('File is being moved — check back later');
  expect(html).not.toContain('>View</a>');
});
