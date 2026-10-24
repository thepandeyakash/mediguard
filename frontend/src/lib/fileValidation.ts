/** Client-side upload checks. The backend enforces the same rules independently. */

export const MAX_UPLOAD_BYTES = 1024 * 1024

export const ACCEPTED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.pdf'] as const

export const ACCEPT_ATTRIBUTE =
  '.png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf'

const MIME_BY_EXTENSION: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.pdf': 'application/pdf',
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function validateFile(file: File): string | null {
  const name = file.name.toLowerCase()
  const dotIndex = name.lastIndexOf('.')
  const extension = dotIndex >= 0 ? name.slice(dotIndex) : ''

  if (!(ACCEPTED_EXTENSIONS as readonly string[]).includes(extension)) {
    return 'Unsupported file type. Upload a PNG, JPG, JPEG, or PDF file.'
  }

  if (!file.type) {
    return "The file's type could not be determined. Choose the file again from your device."
  }

  const expectedMime = MIME_BY_EXTENSION[extension]
  if (file.type !== expectedMime) {
    return "The file's declared type does not match its extension. Choose a valid prescription file."
  }

  if (file.size === 0) {
    return 'The selected file is empty. Choose a different file.'
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return `File is too large. The upload limit is ${formatFileSize(MAX_UPLOAD_BYTES)}.`
  }

  return null
}
