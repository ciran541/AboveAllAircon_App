/**
 * Deposit invoices: the customer must see one amount to pay, and the right one.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { depositStatus, depositToAsk, invoiceMoney, sgd, withoutPrices } from "@/lib/depositInvoice";

test("the deposit asked for is the agreed one first", () => {
  assert.equal(depositToAsk({ agreed: 1500, collected: 0, payable: 4180 }), 1500);
  assert.equal(depositToAsk({ agreed: null, collected: 1000, payable: 4180 }), 1000);
  assert.equal(depositToAsk({ agreed: 0, collected: 0, payable: 4180 }), 1672);
});

test("it stays pending until money comes in", () => {
  assert.deepEqual(depositStatus(1672, 0), { state: "pending", label: "PENDING", stillToPay: 1672 });
  assert.deepEqual(depositStatus(1672, 500), { state: "part", label: "PART PAID", stillToPay: 1172 });
  assert.equal(depositStatus(1672, 1672).label, "PAID");
  assert.equal(depositStatus(1672.4, 1672.4).label, "PAID");
  assert.equal(depositStatus(1672, 2000).stillToPay, 0);
  assert.equal(depositStatus(0, 0).state, "pending");
});

test("a full invoice shows part payments and what is left", () => {
  const money = (agreed: number | null, depositReceived: number, balanceReceived: number, payable = 4000) => invoiceMoney({ payable, agreed, depositReceived, balanceReceived });
  // Nothing in yet, or the whole deposit: no extra lines.
  assert.deepEqual(money(1600, 0, 0), { deposit: 0, partDeposit: false, balance: 4000, partBalance: false, stillToPay: 4000 });
  assert.deepEqual(money(1600, 1600, 0), { deposit: 1600, partDeposit: false, balance: 2400, partBalance: false, stillToPay: 2400 });
  // No agreed amount on record: what came in is the deposit.
  assert.deepEqual(money(null, 500, 0), { deposit: 500, partDeposit: false, balance: 3500, partBalance: false, stillToPay: 3500 });
  assert.deepEqual(money(1600, 500, 0), { deposit: 1600, partDeposit: true, balance: 2400, partBalance: false, stillToPay: 3500 });
  assert.deepEqual(money(1600, 1600, 1000), { deposit: 1600, partDeposit: false, balance: 2400, partBalance: true, stillToPay: 1400 });
  assert.deepEqual(money(1600, 500, 1000), { deposit: 1600, partDeposit: true, balance: 2400, partBalance: true, stillToPay: 2500 });
  // Cents add up, and paying too much never shows a minus.
  assert.equal(money(null, 1672.4, 100.1, 4181).stillToPay, 2408.5);
  assert.equal(money(1600, 1600, 3000).stillToPay, 0);
  assert.equal(money(9000, 500, 0).balance, 0);
});

test("cents show only when there are some", () => {
  assert.equal(sgd(1672), "S$1672");
  assert.equal(sgd(1672.4), "S$1672.40");
});

test("prices come out of the description, the units stay", () => {
  assert.deepEqual(
    withoutPrices(["Mitsubishi R32 5ticks", "", "SCM40YS-W (Outdoor Unit)", "12k, 12k, 12k BTU - $4,000", "System 3", "", "21swg copper material - $60", "", "Total $4,180"]),
    ["Mitsubishi R32 5ticks", "", "SCM40YS-W (Outdoor Unit)", "12k, 12k, 12k BTU", "System 3", "", "21swg copper material"]
  );
  assert.deepEqual(withoutPrices(["System 3 - $3000nett", "S$2,500.50", "Upgrade (+$120)", "Total: 4180", "  Indented x2"]), ["System 3", "Upgrade", "  Indented x2"]);
  assert.deepEqual(withoutPrices(["Total heat exchanger", "22swg copper pipings"]), ["Total heat exchanger", "22swg copper pipings"]);
});
