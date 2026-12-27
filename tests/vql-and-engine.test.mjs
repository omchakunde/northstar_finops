import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";

// Direct verification of node:sqlite + VQL grammar behavior via built output or TS
test("node:sqlite DatabaseSync works cleanly", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE t (id INTEGER PRIMARY KEY, val TEXT)");
  db.prepare("INSERT INTO t (val) VALUES (?)").run("ok");
  const row = db.prepare("SELECT val FROM t WHERE id = 1").get();
  assert.equal(row.val, "ok");
});
