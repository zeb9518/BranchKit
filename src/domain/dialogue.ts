export function parseCue(line: string, fallback = '旁白') {
  const match = line.match(/^([^：:【\n]{1,40})(?:【([^】\n]{1,16})】)?[：:]\s*(.*)$/)
  return { speaker: match?.[1] ?? fallback, pose: match?.[2], text: match?.[3] ?? line }
}
