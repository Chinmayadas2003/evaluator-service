import { CPP_IMAGE } from "../utils/constants";
import createContainer from "./containerFactory";
import runContainer from "./containerRunner";
import decodeDockerStream from "./dockerHelper";
import { buildExecutionCommand } from "./executionCommand";
import pullImage from "./pullImage";

async function runCpp(code: string, inputTestCase: string) {
  const command = buildExecutionCommand("cpp", code, inputTestCase);
  await pullImage(CPP_IMAGE);

  const container = await createContainer(CPP_IMAGE, [
    "/bin/sh",
    "-c",
    command,
  ]);

  return runContainer(container, decodeDockerStream);
}

export default runCpp;
