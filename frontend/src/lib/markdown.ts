export function toggleCheck(source: string, line: number) {
  const lines = source.split('\n')
  const current = lines[line]
  if (current === undefined) return source
  lines[line] = /\[( )\]/.test(current)
    ? current.replace('[ ]', '[x]')
    : current.replace(/\[(x|X)\]/, '[ ]')
  return lines.join('\n')
}
