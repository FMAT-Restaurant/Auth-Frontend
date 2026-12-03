import { describe, it, expect } from 'vitest';
import css from './index.css?raw';

/**
 * [DEF-M-07 / DEF-M-08] Contraste WCAG 2.1 AA (≥ 4.5:1 para texto normal) de los
 * pares de tokens que usa la interfaz, en tema claro y oscuro.
 */

function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf('}', start));
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--color-[\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)) out[m[1]] = m[2];
  return out;
}

const light = tokens(':root');
const dark = { ...light, ...tokens("[data-theme='dark']") };

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const blend = (fg: RGB, alpha: number, bg: RGB): RGB =>
  fg.map((c, i) => Math.round(c * alpha + bg[i] * (1 - alpha))) as RGB;
const luminance = (c: RGB) => {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: RGB, b: RGB) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const WHITE: RGB = [255, 255, 255];
const GREEN_BADGE: RGB = [16, 185, 129];
const GRAY_BADGE: RGB = [107, 114, 128];

describe.each([
  ['claro', light],
  ['oscuro', dark],
])('[DEF-M-07/08] contraste del tema %s', (_name, t) => {
  const c = (k: string) => {
    expect(t[k], `falta el token ${k}`).toBeDefined();
    return rgb(t[k]);
  };

  it.each([
    ['texto blanco sobre --color-primary-solid', () => ratio(WHITE, c('--color-primary-solid'))],
    [
      'blanco sobre --color-primary-solid-hover',
      () => ratio(WHITE, c('--color-primary-solid-hover')),
    ],
    ['texto blanco sobre --color-error-solid', () => ratio(WHITE, c('--color-error-solid'))],
    ['blanco sobre --color-error-solid-hover', () => ratio(WHITE, c('--color-error-solid-hover'))],
    [
      '--color-muted sobre surface-elevated (pestañas)',
      () => ratio(c('--color-muted'), c('--color-surface-elevated')),
    ],
    ['--color-muted sobre surface', () => ratio(c('--color-muted'), c('--color-surface'))],
    ['--color-primary sobre surface', () => ratio(c('--color-primary'), c('--color-surface'))],
    ['--color-success sobre surface', () => ratio(c('--color-success'), c('--color-surface'))],
    ['--color-warning sobre surface', () => ratio(c('--color-warning'), c('--color-surface'))],
    ['--color-error sobre surface', () => ratio(c('--color-error'), c('--color-surface'))],
    [
      'insignia "Activo"',
      () => ratio(c('--color-success'), blend(GREEN_BADGE, 0.15, c('--color-surface'))),
    ],
    [
      'insignia "Inactivo"',
      () => ratio(c('--color-muted'), blend(GRAY_BADGE, 0.15, c('--color-surface'))),
    ],
  ])('%s ≥ 4.5:1', (_pair, compute) => {
    expect(compute()).toBeGreaterThanOrEqual(4.5);
  });

  it('texto de error sobre su fondo suave (Zona de Peligro, tema claro)', () => {
    if (_name !== 'claro') return;
    expect(ratio(c('--color-error'), c('--color-error-bg'))).toBeGreaterThanOrEqual(4.5);
  });
});
