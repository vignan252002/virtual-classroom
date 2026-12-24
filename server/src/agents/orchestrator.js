/** Sequential, allow-listed agent runner with bounded retries and durable run history. */
export class AgentOrchestrator {
  constructor({ agents, maxRetries = 2, baseDelayMs = 150, runStore = null }) {
    this.agents = new Map(agents.map((agent) => [agent.name, agent]));
    this.maxRetries = maxRetries;
    this.baseDelayMs = baseDelayMs;
    if (!runStore) throw new Error("A persistent runStore is required");
    this.runStore = runStore;
    if (this.agents.size !== agents.length) throw new Error("Duplicate agent name");
  }

  async run({ type, requestedBy, classId, plan, input = {} }) {
    if (!Array.isArray(plan) || !plan.length || plan.some((name) => !this.agents.has(name))) {
      throw new Error("Invalid or unregistered agent plan");
    }

    const run = await this.runStore.create({ type, requestedBy, classId, status: "running", steps: [] });
    let context = { ...input, runId: run._id.toString(), classId: classId.toString() };

    try {
      for (const name of plan) {
        const agent = this.agents.get(name);
        const startedAt = new Date();
        let output;
        let lastError;
        let attempts = 0;
        for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
          attempts += 1;
          try {
            output = await agent.execute(context);
            lastError = null;
            break;
          } catch (error) {
            lastError = error;
            if (attempt < this.maxRetries && error.retryable !== false) {
              await new Promise((resolve) => setTimeout(resolve, this.baseDelayMs * (2 ** attempt)));
            } else break;
          }
        }

        const step = lastError
          ? { agent: name, status: "failed", attempts, startedAt, finishedAt: new Date(), error: lastError.message }
          : { agent: name, status: "completed", attempts, startedAt, finishedAt: new Date(), output };
        run.steps.push(step);
        await this.runStore.save(run);
        if (lastError) throw lastError;
        context = { ...context, previous: output, [name]: output };
      }

      run.status = "completed";
      run.result = context.previous;
      run.finishedAt = new Date();
      await this.runStore.save(run);
      return run;
    } catch (error) {
      run.status = "failed";
      run.error = error.message;
      run.finishedAt = new Date();
      await this.runStore.save(run);
      throw Object.assign(error, { runId: run._id.toString() });
    }
  }
}
