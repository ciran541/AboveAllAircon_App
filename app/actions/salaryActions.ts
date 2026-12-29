"use server";

import * as SalaryService from "@/app/services/salaryService";
import { getAuthUser } from "@/lib/auth";

const NOT_ALLOWED = { error: "Only an admin can do this." };

/** Runs for admins only. */
async function asAdmin<T>(run: () => Promise<T>): Promise<T | typeof NOT_ALLOWED> {
  const user = await getAuthUser();
  return user.role === "admin" ? run() : NOT_ALLOWED;
}

// ── Reading ───────────────────────────────────────────────────────────────────

export async function getPayrollMonth(month: number, year: number) {
  await getAuthUser();
  return SalaryService.getPayrollMonth(month, year);
}

export async function getTimeOffYear(year: number) {
  await getAuthUser();
  return SalaryService.getTimeOffYear(year);
}

// ── Time, bonuses and deductions ──────────────────────────────────────────────

export async function saveDays(days: SalaryService.DayChange[]) {
  await getAuthUser();
  return SalaryService.saveDays(days);
}

export async function addPayItems(kind: SalaryService.PayItemKind, items: { worker_id: string; amount: number }[], date: string, notes: string) {
  const user = await getAuthUser();
  if (user.role !== "admin") return NOT_ALLOWED;
  return SalaryService.addPayItems(kind, items, date, notes, user.id);
}

export async function deletePayItem(kind: SalaryService.PayItemKind, id: string) {
  return asAdmin(() => SalaryService.deletePayItem(kind, id));
}

// ── Payslips ──────────────────────────────────────────────────────────────────

export async function approvePayslips(month: number, year: number, seen: { worker_id: string; total: number }[]) {
  return asAdmin(() => SalaryService.approvePayslips(month, year, seen));
}

export async function setWorkingDays(workerId: string, month: number, year: number, days: number) {
  return asAdmin(() => SalaryService.setWorkingDays(workerId, month, year, days));
}

export async function setPaid(ids: string[], paidOn: string | null) {
  return asAdmin(() => SalaryService.setPaid(ids, paidOn));
}

export async function signPayslip(id: string, signatureData: string) {
  await getAuthUser();
  return SalaryService.signPayslip(id, signatureData);
}

export async function reopenPayslip(id: string, reason: string) {
  return asAdmin(() => SalaryService.reopenPayslip(id, reason));
}

// ── Workers ───────────────────────────────────────────────────────────────────

export async function createWorker(details: SalaryService.WorkerDetails, pay: SalaryService.WorkerPay) {
  return asAdmin(() => SalaryService.createWorker(details, pay));
}

export async function updateWorker(id: string, details: SalaryService.WorkerDetails, pay?: SalaryService.WorkerPay & { fromMonth: string }) {
  return asAdmin(() => SalaryService.updateWorker(id, details, pay));
}

export async function setWorkerActive(id: string, active: boolean) {
  return asAdmin(() => SalaryService.setWorkerActive(id, active));
}
