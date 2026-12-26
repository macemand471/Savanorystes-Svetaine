// @vitest-environment node
// Pastatų už miesto ribos išmetimas iš žemėlapio plytelių (scripts/pastatai-mieste.mjs).
import { describe, expect, it } from 'vitest';
import { keepCityBuildings, touchesCity } from '../scripts/pastatai-mieste.mjs';

// Bandomasis miestas: plytelės 0/0/0 (viso pasaulio) vidurys.
const city = [
  [-10, -10],
  [10, -10],
  [10, 10],
  [-10, 10],
  [-10, -10],
];
const square = (x, y, size) => [
  [x, y],
  [x + size, y],
  [x + size, y + size],
  [x, y + size],
];

const bytes = (field, data) => Buffer.from([field * 8 + 2, data.length, ...data]);
const text = (field, value) => bytes(field, Buffer.from(value));
/** Skaičius (iki 16383) su ženklu, kaip plytelės geometrijoje. */
const signed = (n) => {
  const value = n < 0 ? -2 * n - 1 : 2 * n;
  return value < 128 ? [value] : [(value & 127) | 128, value >> 7];
};
/** 10×10 dydžio pastatas taške (x, y). */
const building = (x, y) =>
  bytes(2, [
    ...[0x18, 3], // rūšis: daugiakampis
    ...bytes(4, [9, ...signed(x), ...signed(y), 26, 20, 0, 0, 20, 19, 0, 15]),
  ]);
const layer = (name, ...features) => bytes(3, Buffer.concat([text(1, name), ...features]));

describe('touchesCity', () => {
  it('viduje arba kertantis ribą – mieste, toliau – ne', () => {
    expect(touchesCity(square(0, 0, 1), city)).toBe(true);
    expect(touchesCity(square(9.5, 0, 1), city)).toBe(true);
    expect(touchesCity(square(12, 0, 1), city)).toBe(false);
  });

  it('kertantis ribą be nė vieno kampo mieste – mieste', () => {
    const long = [
      [-20, 0],
      [20, 0],
      [20, 1],
      [-20, 1],
    ];
    expect(touchesCity(long, city)).toBe(true);
  });
});

describe('keepCityBuildings', () => {
  const inside = building(2048, 2048); // plytelės vidurys – taškas [0, 0]
  const outside = building(100, 100);

  it('palieka tik miesto pastatus', () => {
    const tile = layer('buildings', inside, outside);
    expect(keepCityBuildings(tile, [0, 0, 0], city)).toEqual(layer('buildings', inside));
  });

  it('kitų sluoksnių nekeičia', () => {
    const tile = Buffer.concat([layer('roads', outside), layer('buildings', outside)]);
    expect(keepCityBuildings(tile, [0, 0, 0], city)).toEqual(layer('roads', outside));
  });
});
