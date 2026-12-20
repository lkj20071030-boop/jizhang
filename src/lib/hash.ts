/** 轻量稳定哈希：用于生成去重指纹，无需异步 crypto */
export function stableHash(input: string): string {
  let h1 = 5381;
  let h2 = 52711;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 = (h1 * 33) ^ code;
    h2 = (h2 * 31) ^ code;
  }
  const a = (h1 >>> 0).toString(36);
  const b = (h2 >>> 0).toString(36);
  return `${a}${b}${input.length.toString(36)}`;
}

export function buildDedupeHash(parts: Array<string | number | undefined | null>): string {
  return stableHash(parts.map((p) => (p ?? '').toString().trim()).join('|'));
}
