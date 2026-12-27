/**
 * Identifying dot colours for habits and categories. Each reaches at least
 * 4.5:1 against white. Racing red (act), deep blue (done) and the missed grey
 * are never in this set, so a habit's colour never reads as a state.
 */
export const DOT_COLORS = [
  { name: 'Sage', value: '#3F7D58' },
  { name: 'Slate', value: '#2F6E9E' },
  { name: 'Clay', value: '#B4582F' },
  { name: 'Moss', value: '#6F7420' },
  { name: 'Plum', value: '#8A4FA3' },
  { name: 'Teal', value: '#12827C' },
  { name: 'Rose', value: '#B2477D' },
  { name: 'Stone', value: '#77706A' },
] as const

export const UNCATEGORIZED_COLOR = DOT_COLORS[7].value

// Colours saved under earlier themes (the first light one, then dark Arc),
// shown as their Livery counterpart so nothing saved goes faint on white.
const LEGACY: Record<string, string> = {
  '#c6613f': '#B4582F',
  '#3f6b4a': '#3F7D58',
  '#141413': '#77706A',
  '#b89a6a': '#6F7420',
  '#87867f': '#77706A',
  '#d97757': '#B2477D',
  '#6b705c': '#12827C',
  '#9a4f3c': '#8A4FA3',
  '#7fa88b': '#3F7D58',
  '#7c93b8': '#2F6E9E',
  '#c98a6b': '#B4582F',
  '#9aa36f': '#6F7420',
  '#a58bb0': '#8A4FA3',
  '#6fa3a0': '#12827C',
  '#c47f8c': '#B2477D',
  '#9a988f': '#77706A',
}

export function displayColor(hex: string | undefined): string {
  if (!hex) return UNCATEGORIZED_COLOR
  return LEGACY[hex.toLowerCase()] ?? hex
}
