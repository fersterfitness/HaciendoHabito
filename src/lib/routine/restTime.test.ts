import { describe, expect, it } from 'vitest'
import { parseRestToSeconds } from './restTime'

describe('parseRestToSeconds', () => {
  it.each([
    ['90', 90],
    ['3', 180],
    ["45''", 45],
    ['45 s', 45],
    ["2'", 120],
    ['2´', 120],
    ['2 min', 120],
    ['1:30', 90],
    ["1'30", 90],
    ["2-3'", 120],
    ['2-3´', 120],
    ['1´30-2´', 90],
    ["60-90''", 60],
    ['', null],
    ['al fallo', null],
  ])('%s → %s', (input, out) => {
    expect(parseRestToSeconds(input)).toBe(out)
  })
})
