// The operator's page (lot 7): the server, its accounts and the reports of published pages.

import { useQuery } from '@tanstack/react-query';
import type { ReportReason } from '@paperclip/core/moderation';
import { client, unwrap, type Schemas } from './client.ts';
import { keys, queryClient } from './query-client.ts';

export type AdminAccount = Schemas['AdminAccountListDto']['accounts'][number];
export type AdminReport = Schemas['AdminReportListDto']['reports'][number];

export const useAdminOverview = () => useQuery({ queryKey: keys.admin('overview'), queryFn: () => unwrap(client.GET('/api/admin/overview')) });

export const useAdminAccounts = (q: string) =>
  useQuery({ queryKey: keys.admin('accounts', q), queryFn: () => unwrap(client.GET('/api/admin/accounts', { params: { query: { q } } })) });

export const useAdminReports = (all: boolean) =>
  useQuery({ queryKey: keys.admin('reports', all ? 'all' : 'open'), queryFn: () => unwrap(client.GET('/api/admin/reports', { params: { query: { all: all ? 'true' : undefined } } })) });

/** Every admin list may change after an action: they are refetched together. */
const done = () => queryClient.invalidateQueries({ queryKey: keys.admin() });

export async function removePage(id: string) {
  await unwrap(client.POST('/api/admin/pages/{id}/remove', { params: { path: { id } } }));
  await done();
}

export async function restorePage(id: string) {
  await unwrap(client.POST('/api/admin/pages/{id}/restore', { params: { path: { id } } }));
  await done();
}

export async function dismissReport(id: string) {
  await unwrap(client.POST('/api/admin/reports/{id}/dismiss', { params: { path: { id } } }));
  await done();
}

export async function suspendAccount(id: string, reason: string) {
  const r = await unwrap(client.POST('/api/admin/accounts/{id}/suspend', { params: { path: { id } }, body: { reason } }));
  await done();
  return r;
}

export async function liftSuspension(id: string) {
  await unwrap(client.POST('/api/admin/accounts/{id}/unsuspend', { params: { path: { id } } }));
  await done();
}

/** Anyone reports a published page (no sign-in needed). */
export async function reportPage(body: { page: string; reason: ReportReason; details?: string; email?: string }) {
  await unwrap(client.POST('/api/reports', { body }));
}
