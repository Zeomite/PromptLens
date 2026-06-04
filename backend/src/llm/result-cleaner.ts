const THINK_BLOCK_PATTERN = /<think\b[^>]*>[\s\S]*?<\/think>/gi

export function cleanLlmOutput(raw: string): string {
  return raw.replace(THINK_BLOCK_PATTERN, '').trim()
}

export function extractJsonObject(raw: string): string | null {
  const clean = cleanLlmOutput(raw).replace(/```json|```/g, '').trim()
  const start = clean.indexOf('{')
  if (start === -1) {
    return null
  }

  let depth = 0
  let inString = false
  let escaped = false

  for (let index = start; index < clean.length; index += 1) {
    const char = clean[index]

    if (escaped) {
      escaped = false
      continue
    }

    if (char === '\\') {
      escaped = true
      continue
    }

    if (char === '"') {
      inString = !inString
      continue
    }

    if (inString) {
      continue
    }

    if (char === '{') {
      depth += 1
      continue
    }

    if (char === '}') {
      depth -= 1
      if (depth === 0) {
        return clean.slice(start, index + 1)
      }
    }
  }

  return null
}

export function cleanJsonLikeOutput(raw: string): string {
  const clean = cleanLlmOutput(raw).replace(/```json|```/g, '').trim()
  return extractJsonObject(clean) ?? clean
}
