import assert from 'node:assert/strict'

let passed = 0
let failed = 0

/** Minimal runner: prints one line per check and exits non-zero if any failed. */
export const check = async (name: string, fn: () => void | Promise<void>) => {
  try {
    await fn()
    passed++
    console.log(`PASS ${name}`)
  } catch (err) {
    failed++
    console.log(`FAIL ${name}: ${String((err as Error).message).slice(0, 300)}`)
  }
}

export const finish = () => {
  console.log(`\n${passed} passed, ${failed} failed`)
  process.exit(failed ? 1 : 0)
}

export { assert }
