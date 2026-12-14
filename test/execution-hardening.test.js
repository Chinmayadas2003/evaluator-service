const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const test = require("node:test");

const { buildContainerOptions } = require("../dist/containers/containerConfig");
const {
  buildExecutionCommand,
  MAX_INPUT_BYTES,
  MAX_SOURCE_BYTES,
} = require("../dist/containers/executionCommand");
const decodeDockerStream = require("../dist/containers/dockerHelper").default;
const runContainer = require("../dist/containers/containerRunner").default;

function frame(channel, payload) {
  const header = Buffer.alloc(8);
  header[0] = channel;
  header.writeUInt32BE(payload.length, 4);
  return Buffer.concat([header, payload]);
}

class FakeContainer {
  constructor() {
    this.stream = new EventEmitter();
    this.started = false;
    this.killed = false;
    this.removed = false;
  }

  async start() {
    this.started = true;
  }

  async logs(options) {
    assert.deepEqual(options, {
      stdout: true,
      stderr: true,
      timestamps: false,
      follow: true,
    });
    return this.stream;
  }

  async kill() {
    this.killed = true;
  }

  async remove(options) {
    this.removed = options.force;
  }
}

test("submission bytes are encoded as shell-safe base64 and preserve Unicode", () => {
  const code = "print('x')\n'; touch /tmp/pwn; $(id)";
  const input = "value'; echo injected; $() 😀";

  for (const language of ["python", "java", "cpp"]) {
    const command = buildExecutionCommand(language, code, input);
    const encodedParts = [
      ...command.matchAll(/printf '%s' '([A-Za-z0-9+/=]*)' \| base64 -d/g),
    ];

    assert.equal(encodedParts.length, 2);
    assert.equal(Buffer.from(encodedParts[0][1], "base64").toString("utf8"), code);
    assert.equal(Buffer.from(encodedParts[1][1], "base64").toString("utf8"), input);
    assert.ok(!command.includes("touch /tmp/pwn"));
    assert.ok(!command.includes("echo injected"));
  }
});

test("execution command builder rejects source and input over byte limits", () => {
  assert.throws(
    () => buildExecutionCommand("python", "😀".repeat(MAX_SOURCE_BYTES / 4 + 1), ""),
    /Source exceeds/,
  );
  assert.throws(
    () => buildExecutionCommand("python", "", "😀".repeat(MAX_INPUT_BYTES / 4 + 1)),
    /Input exceeds/,
  );
});

test("container policy applies isolation and resource bounds", () => {
  const options = buildContainerOptions("image:tag", ["/bin/sh", "-c", "true"]);

  assert.equal(options.User, "65534:65534");
  assert.equal(options.WorkingDir, "/work");
  assert.equal(options.HostConfig.NetworkMode, "none");
  assert.equal(options.HostConfig.ReadonlyRootfs, true);
  assert.deepEqual(options.HostConfig.CapDrop, ["ALL"]);
  assert.deepEqual(options.HostConfig.SecurityOpt, ["no-new-privileges:true"]);
  assert.ok(options.HostConfig.Memory > 0);
  assert.equal(options.HostConfig.MemorySwap, options.HostConfig.Memory);
  assert.ok(options.HostConfig.CpuQuota > 0);
  assert.ok(options.HostConfig.PidsLimit > 0);
  assert.match(options.HostConfig.Tmpfs["/work"], /mode=1777/);
  assert.deepEqual(options.Cmd, ["/bin/sh", "-c", "true"]);
});

test("Docker stream decoder combines split UTF-8 and separates stderr", () => {
  const word = Buffer.from("café", "utf8");
  const combined = Buffer.concat([
    frame(1, word.subarray(0, 4)),
    frame(1, word.subarray(4)),
    frame(2, Buffer.from("warning", "utf8")),
  ]);

  assert.deepEqual(decodeDockerStream(combined), {
    stdout: "café",
    stderr: "warning",
  });
});

test("Docker stream decoder rejects incomplete headers and payloads", () => {
  assert.throws(() => decodeDockerStream(Buffer.from([1, 0, 0])), /incomplete frame header/);
  const header = Buffer.alloc(8);
  header[0] = 1;
  header.writeUInt32BE(10, 4);
  assert.throws(() => decodeDockerStream(header), /incomplete frame payload/);
});

test("container runner returns decoded output and force-removes on success", async () => {
  const container = new FakeContainer();
  const execution = runContainer(container, decodeDockerStream, 500, 128);
  setImmediate(() => {
    container.stream.emit("data", frame(1, Buffer.from("ok")));
    container.stream.emit("end");
  });

  assert.deepEqual(await execution, { stdout: "ok", stderr: "" });
  assert.equal(container.started, true);
  assert.equal(container.removed, true);
  assert.equal(container.killed, false);
});

test("container runner kills, rejects, and force-removes after timeout", async () => {
  const container = new FakeContainer();
  await assert.rejects(runContainer(container, decodeDockerStream, 20, 128), /TLE/);
  assert.equal(container.killed, true);
  assert.equal(container.removed, true);
});

test("container runner timeout also covers a stalled start", async () => {
  const container = new FakeContainer();
  container.start = () => new Promise(() => {});

  await assert.rejects(runContainer(container, decodeDockerStream, 20, 128), /TLE/);
  assert.equal(container.killed, true);
  assert.equal(container.removed, true);
});

test("container runner kills, rejects, and force-removes when output exceeds the cap", async () => {
  const container = new FakeContainer();
  const execution = runContainer(container, decodeDockerStream, 500, 8);
  setImmediate(() => container.stream.emit("data", Buffer.alloc(9)));

  await assert.rejects(execution, /Output limit exceeded/);
  assert.equal(container.killed, true);
  assert.equal(container.removed, true);
});
