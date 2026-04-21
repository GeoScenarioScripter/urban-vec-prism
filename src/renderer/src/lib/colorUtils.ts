const PALETTE = [
  '#e63946', '#2a9d8f', '#e9c46a', '#f4a261', '#264653',
  '#6a4c93', '#1982c4', '#8ac926', '#ff595e', '#6a994e',
  '#457b9d', '#f77f00', '#4cc9f0', '#7b2d8b', '#2dc653',
  '#e07a5f', '#3d405b', '#81b29a', '#f2cc8f', '#118ab2',
]

export function datasetColor(id: string): string {
  let hash = 0
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  }
  return PALETTE[hash % PALETTE.length]
}
