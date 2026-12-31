import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Masukkan alamat email yang valid.'),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter.'),
});

export const batchSchema = z
  .object({
    deviceId: z.string().min(1, 'Pilih perangkat.'),
    perlakuan: z.enum(['P1', 'P2', 'P3']),
    ulangan: z.coerce.number().int('Ulangan harus bilangan bulat.').min(1, 'Ulangan minimal 1.').max(99),
    varietas: z.string().trim().min(2, 'Varietas gabah minimal 2 karakter.').max(80),
    beratAwal: z.coerce.number().positive('Berat awal harus lebih besar dari 0 kg.').max(10000),
    kadarAirAwal: z
      .union([z.literal(''), z.coerce.number().min(1, 'Minimal 1%.').max(60, 'Maksimal 60%.')])
      .transform((v) => (v === '' ? null : v)),
    kadarAirTarget: z
      .union([z.literal(''), z.coerce.number().min(1, 'Minimal 1%.').max(50, 'Maksimal 50%.')])
      .transform((v) => (v === '' ? null : v)),
    biomassaJenis: z.string().trim().max(60).default('Sekam padi'),
    catatan: z.string().trim().max(500).default(''),
  })
  .refine(
    (data) => {
      if (data.kadarAirAwal !== null && data.kadarAirTarget !== null) {
        return data.kadarAirTarget < data.kadarAirAwal;
      }
      return true;
    },
    {
      message: 'Target kadar air harus lebih rendah daripada kadar air awal.',
      path: ['kadarAirTarget'],
    },
  );

export const completeBatchSchema = z.object({
  beratAkhir: z.coerce.number().positive('Berat akhir harus lebih besar dari 0 kg.').max(10000),
  kadarAirAkhir: z
    .union([z.literal(''), z.coerce.number().min(1).max(60)])
    .transform((v) => (v === '' ? null : v)),
  biomassaKg: z
    .union([z.literal(''), z.coerce.number().min(0).max(5000)])
    .transform((v) => (v === '' ? null : v)),
  listrikKWh: z
    .union([z.literal(''), z.coerce.number().min(0).max(5000)])
    .transform((v) => (v === '' ? null : v)),
  listrikSumber: z.enum(['meter', 'estimasi']).nullable().default(null),
  mutuBerasKepalaPersen: z
    .union([z.literal(''), z.coerce.number().min(0).max(100)])
    .transform((v) => (v === '' ? null : v)),
  catatan: z.string().trim().max(500).default(''),
});

export const moistureRecordSchema = z.object({
  batchId: z.string().min(1, 'Pilih batch pengeringan.'),
  nilaiPersen: z.coerce.number().min(1, 'Nilai kadar air minimal 1%.').max(60, 'Nilai kadar air maksimal 60%.'),
  waktuUkur: z.coerce.number().positive('Waktu ukur tidak valid.'),
  titikSampel: z.string().trim().min(2, 'Isi lokasi/titik sampel.').max(60),
  alatUkur: z.string().trim().min(2, 'Sebutkan nama/model grain moisture meter.').max(100),
  operator: z.string().trim().min(2, 'Nama operator wajib diisi.').max(60),
});

export const biomassLogSchema = z.object({
  batchId: z.string().min(1, 'Pilih batch.'),
  biomassaJenis: z.string().trim().min(2, 'Jenis biomassa wajib diisi.').max(60),
  tambahanKg: z.coerce.number().positive('Berat biomassa hasil timbang harus > 0 kg.').max(1000),
});

export const deviceConfigSchema = z
  .object({
    tempMin: z
      .union([z.literal(''), z.coerce.number().min(0).max(100)])
      .transform((v) => (v === '' ? null : v)),
    tempMax: z
      .union([z.literal(''), z.coerce.number().min(0).max(120)])
      .transform((v) => (v === '' ? null : v)),
    grainTempMax: z
      .union([z.literal(''), z.coerce.number().min(0).max(100)])
      .transform((v) => (v === '' ? null : v)),
    intervalDetik: z
      .union([z.literal(''), z.coerce.number().int().min(1).max(3600)])
      .transform((v) => (v === '' ? null : v)),
    sumberBatas: z.string().trim().max(240),
  })
  .refine(
    (d) => (d.tempMin !== null && d.tempMax !== null ? d.tempMin < d.tempMax : true),
    {
      message: 'Suhu minimum harus lebih kecil dari suhu maksimum.',
      path: ['tempMax'],
    },
  );

const persenOpsional = (nama: string, min: number, max: number) =>
  z
    .union([
      z.literal(''),
      z.coerce.number().min(min, `${nama} minimal ${min}%.`).max(max, `${nama} maksimal ${max}%.`),
    ])
    .transform((v) => (v === '' ? null : v));

export const huskSettingsSchema = z.object({
  nilaiKalorMJPerKg: z
    .union([
      z.literal(''),
      z.coerce.number().positive('Nilai kalor harus lebih besar dari 0 MJ/kg.').max(60, 'Nilai kalor maksimal 60 MJ/kg.'),
    ])
    .transform((v) => (v === '' ? null : v)),
  rasioSekamPersen: persenOpsional('Rasio sekam', 1, 60),
  sumberRasio: z.string().trim().max(240),
  efisiensiPersen: persenOpsional('Efisiensi panas sekam', 1, 100),
  sumberEfisiensi: z.string().trim().max(240),
  bagianSuryaPersen: persenOpsional('Bagian surya', 0, 100),
});
