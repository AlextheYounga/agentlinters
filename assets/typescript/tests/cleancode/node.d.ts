declare module 'node:test' {
  export function describe(name: string, fn: () => void): void;
  export function it(name: string, fn: () => void): void;
}

declare module 'node:assert' {
  const assert: {
    strictEqual(actual: unknown, expected: unknown, message?: string): void;
  };

  export default assert;
}
