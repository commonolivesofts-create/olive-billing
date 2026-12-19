import { beforeEach, describe, expect, it, vi } from "vitest";

const { query, execute } = vi.hoisted(() => ({ query: vi.fn(), execute: vi.fn() }));
vi.mock("../src/database/transaction.js", () => ({
  withTransaction: (work: (conn: unknown) => Promise<unknown>) => work({ query, execute }),
}));
vi.mock("../src/database/pool.js", () => ({ pool: { getConnection: vi.fn() } }));

import { bankWrite, deleteBank, hasBankReferences } from "../src/modules/settings/settings.repository.js";

const bank = {
  bankName: "Example Bank", accountHolder: "Olive", accountNumber: "0123456789", ifsc: "ABCD0123456",
  swift: null, branch: "Pune", upiId: null, isDefault: true,
};
const row = (id: string, isDefault: boolean, payload = bank) => ({
  id, is_default: isDefault ? 1 : 0, payload: JSON.stringify(payload),
});

beforeEach(() => {
  query.mockReset();
  execute.mockReset();
  query.mockResolvedValue([[]]);
  execute.mockResolvedValue([[]]);
});

describe("P03 bank default invariant and safeguards", () => {
  it("promotes the first bank to default even when the request omits the flag", async () => {
    execute.mockResolvedValueOnce([{ affectedRows: 0 }]).mockResolvedValueOnce([{ insertId: 5 }]);
    const created = await bankWrite({ ...bank, isDefault: false });
    expect(created).toEqual({ ...bank, isDefault: true, id: "5" });
    expect(execute).toHaveBeenNthCalledWith(1, expect.stringContaining("SET is_default=0"));
    const { isDefault: _ignored, ...stored } = bank;
    expect(execute).toHaveBeenNthCalledWith(2, expect.stringContaining("INSERT INTO bank_accounts"), [JSON.stringify(stored), 1]);
  });

  it("atomically clears the previous default when another bank is promoted", async () => {
    query.mockResolvedValueOnce([[row("1", true), row("2", false)]]);
    execute.mockResolvedValueOnce([{ affectedRows: 1 }]).mockResolvedValueOnce([{ affectedRows: 1 }]);
    const updated = await bankWrite({ ...bank, accountNumber: "9999999999", isDefault: true }, "2");
    expect(updated).toMatchObject({ id: "2", accountNumber: "9999999999", isDefault: true });
    expect(execute).toHaveBeenNthCalledWith(1, expect.stringContaining("SET is_default=0"));
    expect(execute).toHaveBeenNthCalledWith(2, expect.stringContaining("UPDATE bank_accounts SET payload=?,is_default=?"), [expect.any(String), 1, "2"]);
  });

  it("rejects demoting the current default bank while it is the only or active default", async () => {
    query.mockResolvedValueOnce([[row("1", true), row("2", false, { ...bank, accountNumber: "9999999999" })]]);
    await expect(bankWrite({ ...bank, isDefault: false }, "1")).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS" });
    expect(execute).not.toHaveBeenCalled();

    query.mockResolvedValueOnce([[row("1", true)]]);
    await expect(bankWrite({ ...bank, isDefault: false }, "1")).rejects.toMatchObject({ statusCode: 409 });
  });

  it("creates defaults for banks when repairing a legacy zero-default state", async () => {
    query.mockResolvedValueOnce([[row("1", false)]]);
    execute.mockResolvedValueOnce([{ affectedRows: 1 }]).mockResolvedValueOnce([{ insertId: 6 }]);
    const created = await bankWrite({ ...bank, accountNumber: "1111111111", isDefault: false });
    expect(created).toMatchObject({ id: "6", isDefault: true });
  });

  it("rejects duplicate bank account number and IFSC combinations", async () => {
    query.mockResolvedValueOnce([[row("1", true), row("2", false, { ...bank, bankName: "Other" })]]);
    await expect(bankWrite({ ...bank, bankName: "Duplicate" })).rejects.toMatchObject({ statusCode: 409, code: "DUPLICATE_RECORD" });
    expect(execute).not.toHaveBeenCalled();
  });

  it("maps a competing concurrent insert to a safe conflict error", async () => {
    query.mockRejectedValueOnce(Object.assign(new Error("dup"), { code: "ER_DUP_ENTRY" }));
    await expect(bankWrite(bank)).rejects.toMatchObject({ statusCode: 409, code: "DUPLICATE_RECORD" });
  });

  it("rejects deleting the default bank while other banks exist", async () => {
    query.mockResolvedValueOnce([[row("1", true), row("2", false)]]);
    await expect(deleteBank("1")).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS" });
    expect(execute).not.toHaveBeenCalled();
  });

  it("allows deleting the last bank and returns false for a missing bank", async () => {
    query.mockResolvedValueOnce([[row("1", true)]]);
    expect(await deleteBank("1")).toBe(true);
    expect(execute).toHaveBeenCalledWith("DELETE FROM bank_accounts WHERE id=?", ["1"]);

    query.mockResolvedValueOnce([[row("1", true)]]);
    expect(await deleteBank("9")).toBe(false);
  });

  it("blocks deleting a bank referenced by a historical document table", async () => {
    query.mockResolvedValueOnce([[row("1", false)]]);
    execute.mockResolvedValueOnce([[{ tableName: "invoices" }]]).mockResolvedValueOnce([[{ found: 1 }]]);
    await expect(deleteBank("1")).rejects.toMatchObject({ statusCode: 409, code: "INVALID_STATUS", message: expect.stringContaining("referenced") });
    expect(execute).toHaveBeenNthCalledWith(2, expect.stringContaining("FROM `invoices` WHERE bank_account_id=?"), ["1"]);
    expect(execute.mock.calls.some(call => String(call[0]).startsWith("DELETE"))).toBe(false);
  });

  it("ignores unsafe metadata identifiers and returns false when unreferenced", async () => {
    execute.mockResolvedValueOnce([[{ tableName: "bad;DROP TABLE bank_accounts" }, { tableName: "invoice_payments" }]]).mockResolvedValueOnce([[]]);
    expect(await hasBankReferences({ execute } as never, "1")).toBe(false);
    expect(execute).toHaveBeenNthCalledWith(2, expect.stringContaining("FROM `invoice_payments`"), ["1"]);
  });
});
