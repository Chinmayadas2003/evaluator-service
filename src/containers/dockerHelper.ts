import type DockerStreamOutput from "../types/dockerStreamOutput";

const DOCKER_STREAM_HEADER_SIZE = 8;

// Decode Docker's multiplexed stdout/stderr stream and reject malformed frames.
export default function decodeDockerStream(buffer: Buffer): DockerStreamOutput {
  let offset = 0;
  const stdout: Buffer[] = [];
  const stderr: Buffer[] = [];

  while (offset < buffer.length) {
    if (buffer.length - offset < DOCKER_STREAM_HEADER_SIZE) {
      throw new Error("Invalid Docker stream: incomplete frame header");
    }

    const channel = buffer[offset];
    const length = buffer.readUInt32BE(offset + 4);
    offset += DOCKER_STREAM_HEADER_SIZE;

    if (length > buffer.length - offset) {
      throw new Error("Invalid Docker stream: incomplete frame payload");
    }

    if (channel === 1) {
      stdout.push(buffer.subarray(offset, offset + length));
    } else if (channel === 2) {
      stderr.push(buffer.subarray(offset, offset + length));
    }

    offset += length;
  }

  return {
    stdout: Buffer.concat(stdout).toString("utf8"),
    stderr: Buffer.concat(stderr).toString("utf8"),
  };
}
