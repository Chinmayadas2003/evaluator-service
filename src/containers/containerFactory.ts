import Docker from "dockerode";

import { buildContainerOptions } from "./containerConfig";

async function createContainer(imageName: string, cmdExecutable: string[]) {
  const docker = new Docker();
  return docker.createContainer(
    buildContainerOptions(imageName, cmdExecutable),
  );
}

export default createContainer;
