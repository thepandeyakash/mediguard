import { describe, expect, it } from 'vitest'
import {
  MAX_UPLOAD_BYTES,
  formatFileSize,
  validateFile,
} from './fileValidation'

function fileOfSize(bytes: number, name: string, type: string): File {
  return new File([new Uint8Array(bytes)], name, { type })
}

describe('validateFile', () => {
  it('accepts a small PNG', () => {
    expect(validateFile(fileOfSize(10, 'prescription.png', 'image/png'))).toBeNull()
  })

  it('accepts a JPEG', () => {
    expect(validateFile(fileOfSize(10, 'scan.jpeg', 'image/jpeg'))).toBeNull()
  })

  it('accepts a PDF', () => {
    expect(validateFile(fileOfSize(10, 'scan.pdf', 'application/pdf'))).toBeNull()
  })

  it('rejects unsupported extensions', () => {
    expect(validateFile(fileOfSize(10, 'notes.txt', 'text/plain'))).toMatch(
      /Unsupported file type/i,
    )
  })

  it('rejects a MIME type that does not match the extension', () => {
    expect(validateFile(fileOfSize(10, 'scan.png', 'application/pdf'))).toMatch(
      /declared type does not match/i,
    )
  })

  it('rejects an empty file', () => {
    expect(validateFile(fileOfSize(0, 'empty.png', 'image/png'))).toMatch(/empty/i)
  })

  it('rejects a file over the 1 MB limit', () => {
    expect(
      validateFile(fileOfSize(MAX_UPLOAD_BYTES + 1, 'large.png', 'image/png')),
    ).toMatch(/too large/i)
  })

  it('accepts a file exactly at the limit', () => {
    expect(validateFile(fileOfSize(MAX_UPLOAD_BYTES, 'limit.png', 'image/png'))).toBeNull()
  })
})

describe('formatFileSize', () => {
  it('formats bytes, kilobytes, and megabytes', () => {
    expect(formatFileSize(512)).toBe('512 B')
    expect(formatFileSize(2048)).toBe('2.0 KB')
    expect(formatFileSize(1024 * 1024)).toBe('1.00 MB')
  })
})
