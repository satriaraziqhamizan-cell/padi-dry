import { describe, expect, it } from 'vitest';
import {
  calcAirThermalPowerW,
  calcDryingRate,
  calcElectricEnergyKWh,
  calcMoistureDrop,
  calcOperationalCost,
  calcStats,
  calcThermalEfficiency,
  calcWaterEvaporatedKg,
} from '../calculations';

describe('PADI-DRY drying calculations', () => {
  it('calculates moisture drop ΔM = Mi - Mf', () => {
    expect(calcMoistureDrop(24.0, 14.0)).toBe(10);
    expect(calcMoistureDrop(24.2, 13.8)).toBe(10.4);
    expect(calcMoistureDrop(null, 14)).toBeNull();
  });

  it('calculates drying rate R = (Mi - Mf) / t and guards zero division', () => {
    expect(calcDryingRate(24, 14, 5)).toBe(2);
    expect(calcDryingRate(24, 14, 0)).toBeNull();
    expect(calcDryingRate(24, 14, -2)).toBeNull();
  });

  it('calculates water evaporated mw = m_awal * (Mi - Mf) / (100 - Mf)', () => {
    expect(calcWaterEvaporatedKg(5, 24, 14)).toBeCloseTo(0.5814, 3);
    expect(calcWaterEvaporatedKg(5, 24, 100)).toBeNull();
    expect(calcWaterEvaporatedKg(0, 24, 14)).toBeNull();
  });

  it('calculates electric energy in kWh', () => {
    expect(calcElectricEnergyKWh(18, 5)).toBeCloseTo(0.09, 4);
    expect(calcElectricEnergyKWh(null, 5)).toBeNull();
  });

  it('calculates air thermal power Q = m_dot * cp * ΔT only when airflow and area exist', () => {
    expect(calcAirThermalPowerW(1.8, 0.04, 10)).toBeCloseTo(832.14, 1);
    expect(calcAirThermalPowerW(null, 0.04, 10)).toBeNull();
    expect(calcAirThermalPowerW(1.8, null, 10)).toBeNull();
  });

  it('guards thermal efficiency when any input energy source is missing', () => {
    const missing = calcThermalEfficiency({
      waterEvaporatedKg: 0.58,
      solarEnergyMJ: null,
      biomassEnergyMJ: 10,
      electricEnergyMJ: 0.5,
    });
    expect(missing.valuePercent).toBeNull();
    expect(missing.missing.length).toBeGreaterThan(0);

    const complete = calcThermalEfficiency({
      waterEvaporatedKg: 1,
      solarEnergyMJ: 5,
      biomassEnergyMJ: 4,
      electricEnergyMJ: 1,
    });
    expect(complete.valuePercent).toBeCloseTo(24.06, 1);
  });

  it('calculates stats (mean, SD, min, max) safely', () => {
    const s = calcStats([18, 19, 20]);
    expect(s.count).toBe(3);
    expect(s.mean).toBe(19);
    expect(s.stdDev).toBe(1);
    expect(calcStats([18]).stdDev).toBeNull();
  });

  it('guards operational cost when unit prices are missing', () => {
    const missing = calcOperationalCost({
      biomassaKg: 1.5,
      listrikKWh: 0.2,
      biomassaPerKg: null,
      listrikPerKWh: 1500,
    });
    expect(missing.totalCost).toBeNull();
    expect(missing.missing.length).toBe(1);

    const ok = calcOperationalCost({
      biomassaKg: 2,
      listrikKWh: 1,
      biomassaPerKg: 500,
      listrikPerKWh: 1500,
    });
    expect(ok.totalCost).toBe(2500);
  });
});
