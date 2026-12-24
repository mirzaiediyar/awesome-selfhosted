import test from "node:test";
import assert from "node:assert/strict";
import { validateRialAmount } from "../server.js";

test("مبالغ ریالی معتبر پذیرفته می‌شوند", () => {
  assert.equal(validateRialAmount("100000"), 100000);
});

test("مبالغ اعشاری رد می‌شوند", () => {
  assert.throws(() => validateRialAmount("100.5"), /بدون اعشار/);
});

test("مبلغ کمتر از حداقل رد می‌شود", () => {
  assert.throws(() => validateRialAmount("999"), /۱٬۰۰۰ ریال/);
});
