// Minimal typing for the one Node API the tests use; the project has no @types/node.
declare module "node:fs" {
  export function readFileSync(path: URL | string): Uint8Array;
}
