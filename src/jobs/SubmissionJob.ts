import { Job } from "bullmq";

import { IJob } from "../types/bullMqJobDefinition";
import { ExecutionResponse } from "../types/CodeExecutorStrategy";
import { SubmissionPayload } from "../types/SubmissionPayload";
import createExecutor from "../utils/ExecutorFactory";

export default class SubmissionJob implements IJob {
  name: string;
  payload: Record<string, SubmissionPayload>;

  constructor(payload: Record<string, SubmissionPayload>) {
    this.payload = payload;
    this.name = this.constructor.name;
  }

  handle = async (job?: Job) => {
    if (!job) return;

    const submission = Object.values(this.payload)[0];
    if (!submission) {
      throw new Error("Submission payload is empty");
    }

    const strategy = createExecutor(submission.language);
    const response: ExecutionResponse = await strategy.execute(
      submission.code,
      submission.inputCase,
    );

    console.log("Submission execution finished", {
      jobId: job.id,
      status: response.status,
    });
    return response;
  };

  failed = (job?: Job): void => {
    console.error("Submission job failed", { jobId: job?.id });
  };
}
