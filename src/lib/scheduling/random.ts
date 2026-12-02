/**
 * Bo sinh so gia ngau nhien Mulberry32: nho, nhanh, tai lap duoc theo seed.
 * Cung seed -> cung day so -> bo giai cho cung ket qua (tinh xac dinh).
 */
export function createRng(seed: number): () => number {
  let a = (Math.floor(seed) >>> 0) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** So nguyen ngau nhien trong [0, n) */
export function randInt(rng: () => number, n: number): number {
  return Math.floor(rng() * n);
}

/** Tron mang (Fisher–Yates) theo rng, tra ve mang moi */
export function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
