import test from "node:test";
import assert from "node:assert/strict";
import { AgentOrchestrator } from "../src/agents/orchestrator.js";
import { classInsightsAgents } from "../src/agents/classInsights.js";

test("measures attendance against enrolled students", async () => {
  const [, analysis, quality] = classInsightsAgents;
  const context = {
    class: { id: "c1" },
    attendance: [{ joinedAt: 1 }],
    basis: "enrolled",
    expectedStudents: 4,
    notEnrolled: 1,
  };
  const report = await quality.execute({ previous: await analysis.execute({ previous: context }) });
  assert.equal(report.metrics.attendanceRate, 25);
  assert.equal(report.notes.length, 2);

  const empty = await analysis.execute({ previous: { ...context, attendance: [], expectedStudents: 0 } });
  assert.equal(empty.metrics.attendanceRate, null);
});

function memoryRunStore() {
  const records = [];
  return {
    records,
    async create(data) {
      const record = { ...data, _id: `run-${records.length + 1}`, async save() {} };
      records.push(record);
      return record;
    },
    async save(record) {
      const index = records.findIndex((item) => item._id === record._id);
      records[index] = record;
    },
  };
}

test("runs allow-listed agents sequentially and passes prior output", async () => {
  const store = memoryRunStore();
  const seen = [];
  const orchestrator = new AgentOrchestrator({
    runStore: store,
    agents: [
      { name: "first", async execute() { seen.push("first"); return { value: 4 }; } },
      { name: "second", async execute(ctx) { seen.push("second"); return { doubled: ctx.previous.value * 2 }; } },
    ],
  });
  const run = await orchestrator.run({ type: "test", requestedBy: "u1", classId: "c1", plan: ["first", "second"] });
  assert.deepEqual(seen, ["first", "second"]);
  assert.equal(run.status, "completed");
  assert.deepEqual(run.result, { doubled: 8 });
  assert.equal(run.steps.length, 2);
});

test("retries a transient agent failure", async () => {
  const store = memoryRunStore();
  let attempts = 0;
  const orchestrator = new AgentOrchestrator({
    runStore: store,
    maxRetries: 2,
    baseDelayMs: 0,
    agents: [{ name: "flaky", async execute() { attempts += 1; if (attempts === 1) throw new Error("temporary"); return "ok"; } }],
  });
  const run = await orchestrator.run({ type: "test", requestedBy: "u1", classId: "c1", plan: ["flaky"] });
  assert.equal(attempts, 2);
  assert.equal(run.steps[0].attempts, 2);
  assert.equal(run.status, "completed");
});

test("rejects plans containing an unregistered agent", async () => {
  const store = memoryRunStore();
  const orchestrator = new AgentOrchestrator({ runStore: store, agents: [{ name: "safe", async execute() {} }] });
  await assert.rejects(() => orchestrator.run({ type: "test", requestedBy: "u1", classId: "c1", plan: ["untrusted"] }), /Invalid or unregistered agent plan/);
  assert.equal(store.records.length, 0);
});

test("stops retrying non-retryable failures and records failed state", async () => {
  const store = memoryRunStore();
  let attempts = 0;
  const orchestrator = new AgentOrchestrator({
    runStore: store,
    maxRetries: 3,
    baseDelayMs: 0,
    agents: [{ name: "invalid", async execute() { attempts += 1; throw Object.assign(new Error("bad input"), { retryable: false }); } }],
  });
  await assert.rejects(() => orchestrator.run({ type: "test", requestedBy: "u1", classId: "c1", plan: ["invalid"] }), /bad input/);
  assert.equal(attempts, 1);
  assert.equal(store.records[0].status, "failed");
  assert.equal(store.records[0].steps[0].status, "failed");
});
