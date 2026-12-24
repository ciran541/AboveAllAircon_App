"use server";

import * as SalaryService from "@/app/services/salaryService";
import { getAuthUser } from "@/lib/auth";
import type { TimeOffKind } from "@/lib/timeOff";

// ── Workers ───────────────────────────────────────────────────────────────────

export async function getWorkers() {
  return SalaryService.getWorkers();
}

export async function createWorker(data: {
  name: string;
  wp_number?: string;
  basic_salary: number;
  bank_account?: string;
  fin_no?: string;
  levy?: number;
  sunday_ot_multiplier?: number;
}) {
  const user = await getAuthUser();
  if (user.role !== "admin") return { error: "Unauthorized" };
  return SalaryService.createWorker(data);
}

export async function updateWorker(
  id: string,
  updates: Partial<{
    name: string;
    wp_number: string;
    basic_salary: number;
    bank_account: string;
    fin_no: string;
    levy: number;
    sunday_ot_multiplier: number;
  }>
) {
  const user = await getAuthUser();
  if (user.role !== "admin") return { error: "Unauthorized" };
  return SalaryService.updateWorker(id, updates);
}

export async function deleteWorker(id: string) {
  const user = await getAuthUser();
  if (user.role !== "admin") return { error: "Unauthorized" };
  return SalaryService.deleteWorker(id);
}

// ── OT Entries ────────────────────────────────────────────────────────────────

export async function getOtEntries(month: number, year: number) {
  return SalaryService.getOtEntries(month, year);
}

export async function addOtEntry(entry: {
  worker_id: string;
  entry_date: string;
  hours: number;
  notes?: string;
}) {
  const user = await getAuthUser();
  return SalaryService.addOtEntry(entry, user.id);
}

export async function addBulkOtEntries(entries: Array<{
  worker_id: string;
  entry_date: string;
  hours: number;
  notes?: string;
}>) {
  const user = await getAuthUser();
  return SalaryService.addBulkOtEntries(entries, user.id);
}

export async function deleteOtEntry(id: string) {
  return SalaryService.deleteOtEntry(id);
}

// ── Bonus Entries ─────────────────────────────────────────────────────────────

export async function getBonusEntries(month: number, year: number) {
  return SalaryService.getBonusEntries(month, year);
}

export async function addBonusEntry(entry: {
  worker_id: string;
  entry_date: string;
  amount: number;
  notes?: string;
}) {
  const user = await getAuthUser();
  return SalaryService.addBonusEntry(entry, user.id);
}

export async function addBulkBonusEntries(entries: Array<{
  worker_id: string;
  entry_date: string;
  amount: number;
  notes?: string;
}>) {
  const user = await getAuthUser();
  return SalaryService.addBulkBonusEntries(entries, user.id);
}

export async function deleteBonusEntry(id: string) {
  return SalaryService.deleteBonusEntry(id);
}

// ── Leave and MC ──────────────────────────────────────────────────────────────

export async function getTimeOffEntries(month: number, year: number) {
  await getAuthUser();
  return SalaryService.getTimeOffEntries(month, year);
}

export async function addBulkTimeOffEntries(kind: TimeOffKind, entries: Array<{
  worker_id: string;
  entry_date: string;
  days: number;
  notes?: string;
}>) {
  const user = await getAuthUser();
  return SalaryService.addBulkTimeOffEntries(kind, entries, user.id);
}

export async function deleteTimeOffEntry(id: string) {
  await getAuthUser();
  return SalaryService.deleteTimeOffEntry(id);
}

// ── Payslips ──────────────────────────────────────────────────────────────────

export async function getPayslips(month: number, year: number) {
  return SalaryService.getPayslips(month, year);
}

export async function createMonthlyPayslips(
  month: number,
  year: number,
  workingDaysByWorker?: Record<string, number>
) {
  const user = await getAuthUser();
  if (user.role !== "admin") return { error: "Unauthorized" };
  return SalaryService.createMonthlyPayslips(month, year, workingDaysByWorker);
}

export async function signPayslip(payslipId: string, signatureData?: string) {
  return SalaryService.signPayslip(payslipId, signatureData);
}
