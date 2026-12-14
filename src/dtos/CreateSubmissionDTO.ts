import { z } from "zod";

import { MAX_SOURCE_BYTES } from "../containers/executionCommand";

export type CreateSubmissionDto = z.infer<typeof createSubmissionZodSchema>;

export const createSubmissionZodSchema = z
  .object({
    userId: z.string(),
    problemId: z.string(),
    code: z.string().max(MAX_SOURCE_BYTES),
    language: z.string(),
  })
  .strict();
