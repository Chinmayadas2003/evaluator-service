import type Docker from "dockerode";

export const SANDBOX_LIMITS = Object.freeze({
  memoryBytes: 512 * 1024 * 1024,
  cpuPeriodMicros: 100_000,
  cpuQuotaMicros: 50_000,
  pids: 64,
  workingDirectory: "/work",
});

export function buildContainerOptions(
  imageName: string,
  command: string[],
): Docker.ContainerCreateOptions {
  return {
    Image: imageName,
    Cmd: command,
    User: "65534:65534",
    WorkingDir: SANDBOX_LIMITS.workingDirectory,
    Env: ["HOME=/tmp", "TMPDIR=/tmp"],
    AttachStdin: false,
    AttachStdout: true,
    AttachStderr: true,
    Tty: false,
    OpenStdin: false,
    HostConfig: {
      NetworkMode: "none",
      ReadonlyRootfs: true,
      CapDrop: ["ALL"],
      SecurityOpt: ["no-new-privileges:true"],
      Memory: SANDBOX_LIMITS.memoryBytes,
      MemorySwap: SANDBOX_LIMITS.memoryBytes,
      CpuPeriod: SANDBOX_LIMITS.cpuPeriodMicros,
      CpuQuota: SANDBOX_LIMITS.cpuQuotaMicros,
      PidsLimit: SANDBOX_LIMITS.pids,
      Tmpfs: {
        "/work": "rw,nosuid,size=64m,mode=1777",
        "/tmp": "rw,nosuid,size=64m,mode=1777",
      },
    },
  };
}
