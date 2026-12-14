import type Docker from "dockerode";

import type DockerStreamOutput from "../types/dockerStreamOutput";
import type decodeDockerStream from "./dockerHelper";

export const EXECUTION_TIMEOUT_MS = 5_000;
export const MAX_DOCKER_OUTPUT_BYTES = 1024 * 1024;

type DockerStreamDecoder = typeof decodeDockerStream;

export default async function runContainer(
  container: Docker.Container,
  decodeDockerStream: DockerStreamDecoder,
  timeoutMs = EXECUTION_TIMEOUT_MS,
  maxOutputBytes = MAX_DOCKER_OUTPUT_BYTES,
): Promise<DockerStreamOutput> {
  let timeout: ReturnType<typeof setTimeout> | undefined;

  try {
    return await new Promise((resolve, reject) => {
      const rawLogBuffer: Buffer[] = [];
      let outputBytes = 0;
      let settled = false;
      let loggerStream: any;

      const fail = (error: unknown) => {
        if (settled) return;
        settled = true;
        if (timeout) clearTimeout(timeout);
        if (loggerStream && typeof loggerStream.destroy === "function") {
          loggerStream.destroy();
        }
        void container.kill().catch(() => undefined);
        reject(error instanceof Error ? error : new Error(String(error)));
      };

      timeout = setTimeout(() => fail(new Error("TLE")), timeoutMs);

      const collect = async () => {
        await container.start();
        if (settled) return;

        loggerStream = await container.logs({
          stdout: true,
          stderr: true,
          timestamps: false,
          follow: true,
        });
        if (settled) {
          loggerStream.destroy?.();
          return;
        }

        loggerStream.on("data", (chunk: Buffer) => {
          if (settled) return;
          const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          outputBytes += data.length;
          if (outputBytes > maxOutputBytes) {
            fail(new Error("Output limit exceeded"));
            return;
          }
          rawLogBuffer.push(data);
        });

        loggerStream.on("error", fail);
        loggerStream.on("end", () => {
          if (settled) return;
          settled = true;
          if (timeout) clearTimeout(timeout);
          try {
            resolve(decodeDockerStream(Buffer.concat(rawLogBuffer)));
          } catch (error) {
            reject(error);
          }
        });
      };

      void collect().catch(fail);
    });
  } finally {
    if (timeout) clearTimeout(timeout);
    await container.remove({ force: true });
  }
}
