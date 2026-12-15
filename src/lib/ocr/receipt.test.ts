import { describe, expect, it } from 'vitest'
import { receiptOcrDimensions } from './receipt'

describe('receiptOcrDimensions', () => {
  it('reduces large iPhone photos while preserving their aspect ratio', () => {
    expect(receiptOcrDimensions(4032, 3024)).toEqual({ width: 1600, height: 1200 })
  })

  it('uses a smaller recognition copy for mobile to reduce iPhone memory pressure', () => {
    expect(receiptOcrDimensions(4032, 3024, 1280)).toEqual({ width: 1280, height: 960 })
  })

  it('does not upscale small receipt images', () => {
    expect(receiptOcrDimensions(1170, 2532)).toEqual({ width: 739, height: 1600 })
    expect(receiptOcrDimensions(800, 600)).toEqual({ width: 800, height: 600 })
  })

  it('handles invalid dimensions safely', () => {
    expect(receiptOcrDimensions(0, -10)).toEqual({ width: 1, height: 1 })
  })
})
