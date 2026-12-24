import AgentRun from "../models/AgentRun.js";
import { AgentOrchestrator } from "./orchestrator.js";
import { classInsightsAgents } from "./classInsights.js";

const mongoRunStore = {
  create: (data) => AgentRun.create(data),
  save: (run) => run.save(),
};

export const agentOrchestrator = new AgentOrchestrator({
  agents: classInsightsAgents,
  runStore: mongoRunStore,
  maxRetries: 2,
});
