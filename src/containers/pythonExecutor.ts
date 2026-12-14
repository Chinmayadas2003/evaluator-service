import CodeExecutorStrategy, {
  ExecutionResponse,
} from "../types/CodeExecutorStrategy";
import { PYTHON_IMAGE } from "../utils/constants";
import createContainer from "./containerFactory";
import runContainer from "./containerRunner";
import decodeDockerStream from "./dockerHelper";
import { buildExecutionCommand } from "./executionCommand";
import pullImage from "./pullImage";

class PythonExecutor implements CodeExecutorStrategy {
  async execute(
    code: string,
    inputTestCase: string,
  ): Promise<ExecutionResponse> {
    const command = buildExecutionCommand("python", code, inputTestCase);
    await pullImage(PYTHON_IMAGE);

    const container = await createContainer(PYTHON_IMAGE, [
      "/bin/sh",
      "-c",
      command,
    ]);

    try {
      const result = await runContainer(container, decodeDockerStream);
      return result.stderr
        ? { output: result.stderr, status: "ERROR" }
        : { output: result.stdout, status: "COMPLETED" };
    } catch (error) {
      return {
        output: error instanceof Error ? error.message : String(error),
        status: "ERROR",
      };
    }
  }
}

export default PythonExecutor;
