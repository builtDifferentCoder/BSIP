import 'server-only';
import { sql } from 'drizzle-orm';
import { districts } from '@/features/application/data/districts';
import { requiresStreams } from '@/features/application/data/post-streams';
import { postFor, postKeys } from '@/features/application/data/posts';
import { testCentres } from '@/features/application/test-centers';
import { applicantStatuses, statusColors } from '@/features/admin/status-colors';
import type { StatsQuery } from '@/features/admin/stats';
import { loadAppTimezone } from '@/lib/env';
import type { Database, Transaction } from '../db/connection';
import { overallApplicantStatus } from './applicant-status';

type Count = { label: string; count: number };
export type StatsAggregate = {
  statuses: Record<string, number>;
  submitted: number;
  centres: Record<string, number>;
  posts: Record<string, number>;
  postReceipts: Record<string, number>;
  postStreams?: Record<string, { B1: number; B2: number }>;
  provinces: Record<string, number>;
  districts: Array<{ province: string; district: string; count: number }>;
  registrations: Count[];
};

export function statsStatement(query: StatsQuery, timezone: string, now: Date) {
  const instant = now.toISOString();
  const daysBefore = query.range === '7d' ? 6 : 29;
  const timeFloor = query.range === 'all'
    ? sql`coalesce((timezone(${timezone}, (SELECT min(created_at) FROM users)))::date, today)`
    : sql`today - ${daysBefore}::integer`;
  const interval = query.granularity === 'day' ? sql`interval '1 day'` : sql`interval '1 week'`;
  return sql`
    WITH status_summary AS (
      ${overallApplicantStatus}
    ), submitted AS (
      SELECT applications.test_centre, applications.province, applications.district, applications.posts,
        applications.data->'postLicenceStreams' AS streams, vouchers.status AS voucher_status
      FROM applications LEFT JOIN vouchers ON vouchers.application_id = applications.id
      WHERE applications.status = 'submitted'
    ), location_counts AS (
      SELECT province, district, test_centre, grouping(province, district, test_centre) AS grouping_id, count(*)::int AS count
      FROM submitted GROUP BY GROUPING SETS ((province), (province, district), (test_centre))
    ), post_counts AS (
      SELECT selections.post AS label, count(*)::int AS count,
        count(*) FILTER (WHERE submitted.voucher_status IN ('unverified', 'verified'))::int AS receipts,
        count(*) FILTER (WHERE (submitted.streams->selections.post) ? 'B1')::int AS b1,
        count(*) FILTER (WHERE (submitted.streams->selections.post) ? 'B2')::int AS b2
      FROM submitted
      CROSS JOIN LATERAL (SELECT DISTINCT post FROM unnest(submitted.posts) AS selected(post)) AS selections
      GROUP BY 1
    ), district_counts AS (
      SELECT province, district, count FROM location_counts
      WHERE grouping_id = 1 AND nullif(btrim(district), '') IS NOT NULL AND province IS NOT NULL
      ORDER BY count DESC, province, district LIMIT 10
    ), local_today AS (
      SELECT timezone(${timezone}, ${instant}::timestamptz)::date AS today
    ), bounds AS (
      SELECT ${timeFloor} AS start_day, today FROM local_today
    ), registrations AS (
      SELECT date_trunc(${query.granularity}, timezone(${timezone}, users.created_at)) AS bucket, count(*)::int AS count
      FROM users CROSS JOIN bounds
      WHERE users.created_at >= (bounds.start_day::timestamp AT TIME ZONE ${timezone})
        AND users.created_at <= ${instant}::timestamptz
      GROUP BY 1
    ), registration_series AS (
      SELECT to_char(series.bucket, 'YYYY-MM-DD') AS label, coalesce(registrations.count, 0) AS count
      FROM bounds CROSS JOIN LATERAL generate_series(
        date_trunc(${query.granularity}, bounds.start_day::timestamp),
        date_trunc(${query.granularity}, bounds.today::timestamp), ${interval}
      ) AS series(bucket)
      LEFT JOIN registrations ON registrations.bucket = series.bucket
    )
    SELECT
      jsonb_build_object('not_submitted', registered - submitted, 'pending', submitted - unverified - verified - rejected,
        'unverified', unverified, 'verified', verified, 'rejected', rejected) AS statuses,
      submitted::int AS submitted,
      coalesce((SELECT jsonb_object_agg(test_centre, count) FROM location_counts
        WHERE grouping_id = 6 AND test_centre IS NOT NULL), '{}'::jsonb) AS centres,
      coalesce((SELECT jsonb_object_agg(label, count) FROM post_counts), '{}'::jsonb) AS posts,
      coalesce((SELECT jsonb_object_agg(label, receipts) FROM post_counts), '{}'::jsonb) AS "postReceipts",
      coalesce((SELECT jsonb_object_agg(label, jsonb_build_object('B1', b1, 'B2', b2)) FROM post_counts), '{}'::jsonb) AS "postStreams",
      coalesce((SELECT jsonb_object_agg(province, count) FROM location_counts
        WHERE grouping_id = 3 AND province IS NOT NULL), '{}'::jsonb) AS provinces,
      coalesce((SELECT jsonb_agg(to_jsonb(district_counts) ORDER BY count DESC, province, district) FROM district_counts), '[]'::jsonb) AS districts,
      coalesce((SELECT jsonb_agg(to_jsonb(registration_series) ORDER BY label) FROM registration_series), '[]'::jsonb) AS registrations
    FROM status_summary
  `;
}

export async function loadStats(db: Database | Transaction, query: StatsQuery, now = new Date(), timezone = loadAppTimezone()) {
  const { rows: [data] } = await db.execute<StatsAggregate>(statsStatement(query, timezone, now));
  return formatStats(data, now, timezone);
}

export function formatStats(data: StatsAggregate, now: Date, timezone: string) {
  const statusCounts = applicantStatuses.map((key) => ({
    key, label: statusColors[key].label, count: data.statuses[key] ?? 0,
  }));
  const registered = statusCounts.reduce((total, row) => total + row.count, 0);
  const knownCentres = testCentres.map(({ id, label, province }) => ({ id, label, province, count: data.centres[id] ?? 0 }));
  const knownIds = new Set(knownCentres.map(({ id }) => id));
  const olderCentres = Object.entries(data.centres).filter(([id]) => !knownIds.has(id))
    .map(([id, count]) => ({ id, label: id, province: 'Older centres', count }));
  const centres = [...knownCentres, ...olderCentres].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const centreProvinces = [...new Set(centres.map(({ province }) => province))].sort()
    .map((label) => ({ label, count: centres.filter(({ province }) => province === label).reduce((sum, row) => sum + row.count, 0) }));
  return {
    generatedAt: now.toISOString(), timezone,
    totals: { registered, submitted: data.submitted, unverified: data.statuses.unverified ?? 0, verified: data.statuses.verified ?? 0 },
    statuses: statusCounts,
    centres, centreProvinces,
    posts: postKeys.map((key) => {
      const { label, bps, seats } = postFor(key);
      return { key, label, bps, seats, count: data.posts[key] ?? 0, receipts: data.postReceipts[key] ?? 0,
        streams: requiresStreams(key) ? data.postStreams?.[key] ?? { B1: 0, B2: 0 } : undefined };
    }).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    provinces: Object.keys(districts).map((label) => ({ label, count: data.provinces[label] ?? 0 })),
    districts: data.districts,
    registrations: data.registrations,
  };
}
export type AdminStats = Awaited<ReturnType<typeof loadStats>>;
