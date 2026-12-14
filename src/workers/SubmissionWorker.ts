import { Job, Worker } from "bullmq";

import redisConnection from "../config/redisConfig";
import SubmissionJob from "../jobs/SubmissionJob";

export default function SubmissionWorker(queueName: string) {
  new Worker(
    queueName,
    async (job: Job) => {
      if (job.name === "SubmissionJob") {
        const submissionJob = new SubmissionJob(job.data);
        return await submissionJob.handle(job);
      }
    },
    {
      connection: redisConnection,
    },
  );
}
