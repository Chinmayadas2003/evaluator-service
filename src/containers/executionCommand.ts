export const MAX_SOURCE_BYTES = 64 * 1024;
export const MAX_INPUT_BYTES = 64 * 1024;

export type ExecutionLanguage = "python" | "java" | "cpp";

export function buildExecutionCommand(
  language: ExecutionLanguage,
  code: string,
  input: string,
): string {
  const sourceBytes = Buffer.byteLength(code, "utf8");
  const inputBytes = Buffer.byteLength(input, "utf8");

  if (sourceBytes > MAX_SOURCE_BYTES) {
    throw new Error(`Source exceeds ${MAX_SOURCE_BYTES} bytes`);
  }
  if (inputBytes > MAX_INPUT_BYTES) {
    throw new Error(`Input exceeds ${MAX_INPUT_BYTES} bytes`);
  }

  const encodedCode = Buffer.from(code, "utf8").toString("base64");
  const encodedInput = Buffer.from(input, "utf8").toString("base64");

  if (language === "python") {
    return `printf '%s' '${encodedCode}' | base64 -d > test.py && printf '%s' '${encodedInput}' | base64 -d | python3 test.py`;
  }
  if (language === "java") {
    return `printf '%s' '${encodedCode}' | base64 -d > Main.java && javac Main.java && printf '%s' '${encodedInput}' | base64 -d | java Main`;
  }
  return `printf '%s' '${encodedCode}' | base64 -d > main.cpp && g++ main.cpp -o main && printf '%s' '${encodedInput}' | base64 -d | ./main`;
}
