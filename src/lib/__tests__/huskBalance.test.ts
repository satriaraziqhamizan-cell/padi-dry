import { describe, expect, it } from 'vitest';
import {
  adviseAddedHeat,
  calcHuskBalance,
  getBatchHuskBalance,
  getHuskAssumptions,
  type HuskAssumptions,
} from '../huskBalance';
import { buildSeedSnapshot } from '../../data/seedData';

const asumsi = (over: Partial<HuskAssumptions> = {}): HuskAssumptions => ({
  rasioSekamPersen: 20,
  nilaiKalorMJPerKg: 14.59,
  efisiensiPersen: 16,
  bagianSuryaPersen: 0,
  ...over,
});

const satuTon = (over: Partial<HuskAssumptions> = {}, extra = {}) =>
  calcHuskBalance({
    beratAwalKg: 1000,
    kadarAwal: 25,
    kadarTarget: 14,
    kadarSekarang: 25,
    terpakaiKg: 0,
    asumsi: asumsi(over),
    ...extra,
  });

describe('Neraca sekam', () => {
  it('cocok dengan perhitungan 1 ton gabah 25% menjadi 14%', () => {
    const n = satuTon();
    expect(n.airTotalKg).toBeCloseTo(127.9, 1);
    expect(n.beratKeringKg).toBeCloseTo(872.1, 1);
    expect(n.jatahKg).toBeCloseTo(174.4, 1);
    expect(n.panasTotalMJ).toBeCloseTo(307.6, 1);
    expect(n.ambangEfisiensiPersen).toBeCloseTo(12.1, 1);
  });

  it('ambang turun saat surya membantu', () => {
    expect(satuTon({ bagianSuryaPersen: 25 }).ambangEfisiensiPersen).toBeCloseTo(9.1, 1);
    expect(satuTon({ bagianSuryaPersen: 50 }).ambangEfisiensiPersen).toBeCloseTo(6.0, 1);
  });

  it('memutuskan cukup atau tidak tepat di sekitar ambang', () => {
    expect(satuTon({ efisiensiPersen: 12.0 }).cukup).toBe(false);
    expect(satuTon({ efisiensiPersen: 12.2 }).cukup).toBe(true);
    const kumar = satuTon({ efisiensiPersen: 10.67 });
    expect(kumar.kebutuhanTotalKg).toBeCloseTo(198, 0);
    expect(kumar.cukup).toBe(false);
  });

  it('batch 5 kg: 0,66 kg pada 16% dan 1,05 kg pada 10%', () => {
    const lima = { beratAwalKg: 5 };
    expect(satuTon({}, lima).kebutuhanTotalKg).toBeCloseTo(0.66, 2);
    expect(satuTon({ efisiensiPersen: 10 }, lima).kebutuhanTotalKg).toBeCloseTo(1.05, 2);
    expect(satuTon({}, lima).jatahKg).toBeCloseTo(0.872, 3);
  });

  it('sisa air dihitung dari kadar air terukur, dengan bahan kering tetap', () => {
    const awal = satuTon({}, { kadarSekarang: 25 });
    const tengah = satuTon({}, { kadarSekarang: 18 });
    expect(awal.airTersisaKg).toBeCloseTo(awal.airTotalKg!, 3);
    // air yang sudah hilang + air yang tersisa = air total
    const hilang = 1000 - (1000 * 75) / 82;
    expect(hilang + tengah.airTersisaKg!).toBeCloseTo(awal.airTotalKg!, 2);
    expect(satuTon({}, { kadarSekarang: 13.5 }).airTersisaKg).toBe(0);
  });

  it('sekam yang sudah dipakai mengurangi sisa jatah', () => {
    const n = satuTon({}, { terpakaiKg: 100 });
    expect(n.sisaJatahKg).toBeCloseTo(74.4, 1);
    expect(n.cukup).toBe(false);
  });

  it('tidak mengarang angka saat data kosong', () => {
    const tanpaNK = satuTon({ nilaiKalorMJPerKg: null });
    expect(tanpaNK.cukup).toBeNull();
    expect(tanpaNK.missing).toContain('Nilai kalor sekam');
    expect(tanpaNK.jatahKg).toBeCloseTo(174.4, 1);
    expect(satuTon({ efisiensiPersen: null }).kebutuhanTotalKg).toBeNull();
    expect(satuTon({}, { kadarTarget: 26 }).jatahKg).toBeNull();
    expect(satuTon({}, { beratAwalKg: 0 }).jatahKg).toBeNull();
  });
});

describe('Saran panas tambahan', () => {
  const dasar = {
    neraca: satuTon({}, { kadarSekarang: 18 }),
    suhuMasukC: 35,
    suhuMinC: 38,
    perangkatOnline: true,
    modeSafety: false,
    pemanasAktif: false,
  };

  it('menyarankan panas hanya saat udara dingin dan sekam cukup', () => {
    expect(adviseAddedHeat(dasar).kode).toBe('SARANKAN_PANAS');
    expect(adviseAddedHeat({ ...dasar, suhuMasukC: 38 }).kode).toBe('SURYA_CUKUP');
    expect(
      adviseAddedHeat({ ...dasar, neraca: satuTon({}, { kadarSekarang: 18, terpakaiKg: 150 }) }).kode,
    ).toBe('SEKAM_KURANG');
  });

  it('mendahulukan keselamatan, target, dan kelengkapan data', () => {
    expect(adviseAddedHeat({ ...dasar, modeSafety: true }).kode).toBe('TAHAN');
    expect(adviseAddedHeat({ ...dasar, neraca: satuTon({}, { kadarSekarang: 14 }) }).kode).toBe('SELESAI');
    expect(adviseAddedHeat({ ...dasar, perangkatOnline: false }).kode).toBe('DATA_KURANG');
    expect(adviseAddedHeat({ ...dasar, suhuMasukC: null }).kode).toBe('DATA_KURANG');
    expect(adviseAddedHeat({ ...dasar, suhuMinC: null }).kode).toBe('DATA_KURANG');
  });

  it('meminta berhenti saat jatah habis dan pemanas masih aktif', () => {
    expect(adviseAddedHeat({ ...dasar, pemanasAktif: true }).kode).toBe('LANJUT');
    expect(
      adviseAddedHeat({
        ...dasar,
        pemanasAktif: true,
        neraca: satuTon({}, { kadarSekarang: 18, terpakaiKg: 180 }),
      }).kode,
    ).toBe('HENTIKAN');
  });
});

describe('Data demo', () => {
  it('pemakaian sekam semua batch demo tidak melebihi jatahnya', () => {
    const s = buildSeedSnapshot(1_800_000_000_000);
    for (const b of s.batches) {
      const n = getBatchHuskBalance(b, s.moisture[b.id] ?? [], getHuskAssumptions(s.settings));
      expect(n.missing).toEqual([]);
      expect(n.sisaJatahKg!).toBeGreaterThanOrEqual(0);
    }
  });

  it('kolom kosong dari Firebase tidak membuat hitungan salah', () => {
    const s = buildSeedSnapshot(1_800_000_000_000);
    const b = { ...s.batches[0] } as Record<string, unknown>;
    delete b.kadarAirAkhir;
    delete b.kadarAirTarget;
    const n = getBatchHuskBalance(b as never, [], getHuskAssumptions(s.settings));
    expect(n.jatahKg).toBeNull();
    expect(n.missing).toContain('Kadar air target');
  });

  it('batch demo aktif masih boleh dibantu sekam saat mendung', () => {
    const s = buildSeedSnapshot(1_800_000_000_000);
    const b = s.batches.find((x) => x.status === 'RUNNING')!;
    const n = getBatchHuskBalance(b, s.moisture[b.id], getHuskAssumptions(s.settings));
    expect(n.cukup).toBe(true);
  });
});
