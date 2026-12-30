import { ArrowDown, ArrowRight, Flame, ShieldAlert, Sun, Wind } from 'lucide-react';
import type { DeviceRecord } from '../types/domain';
import { formatInt, formatNumber } from '../lib/format';
import { ModeStatus } from './StatusLabel';

export function SystemFlowDiagram({
  device,
  offline,
}: {
  device?: DeviceRecord;
  offline: boolean;
}) {
  const mode = device?.status.mode ?? 'IDLE';
  const solarActive = !offline && (mode === 'SOLAR' || mode === 'HYBRID');
  const biomassActive =
    !offline && (mode === 'HYBRID' || mode === 'BIOMASS' || Boolean(device?.actuators.biomassHeater));
  const chamberActive = !offline && (solarActive || biomassActive || mode === 'SAFETY');

  const tempIn =
    device?.sensors.tempInlet !== null && device?.sensors.tempInlet !== undefined
      ? `${formatNumber(device.sensors.tempInlet, 1)}°C`
      : 'N/A';
  const tempGrain =
    device?.sensors.tempGrain !== null && device?.sensors.tempGrain !== undefined
      ? `${formatNumber(device.sensors.tempGrain, 1)}°C`
      : 'N/A';
  const tempOut =
    device?.sensors.tempOutlet !== null && device?.sensors.tempOutlet !== undefined
      ? `${formatNumber(device.sensors.tempOutlet, 1)}°C`
      : 'N/A';
  const rh =
    device?.sensors.humidity !== null && device?.sensors.humidity !== undefined
      ? `${formatNumber(device.sensors.humidity, 1)}%`
      : 'N/A';
  const lux =
    device?.sensors.lightLux !== null && device?.sensors.lightLux !== undefined
      ? `${formatInt(device.sensors.lightLux)} lx`
      : 'N/A';

  const fanSummary = device?.actuators.fan ? `ON (${device.actuators.fanPwm})` : 'OFF';
  const damperSummary = device?.actuators.damper ?? '-';

  return (
    <section
      aria-label="Diagram alur kerja PADI-DRY"
      className="w-full min-w-0 overflow-hidden rounded-2xl border border-[#D9E2DC] bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-base font-bold text-[#143D2A] sm:text-lg">
            Alur Sistem Hibrida PADI-DRY
          </h2>
          <p className="text-xs text-[#4B6356]">
            Jalur udara bersih terpisah penuh dari gas buang pembakaran biomassa
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <ModeStatus mode={mode} />
          {mode === 'SAFETY' && (
            <span className="inline-flex items-center gap-1 font-semibold text-[#B91C1C]">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pemanas dimatikan</span>
            </span>
          )}
        </div>
      </div>

      {/* Dedicated Vertical Mobile Flow (< 640px, minimum 12px text) */}
      <div className="space-y-3 sm:hidden">
        {/* Branch 1: Solar Thermal */}
        <div className="space-y-2 rounded-xl border border-[#E5ECE7] bg-[#F8FAF8] p-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-[#4B6356]">
            Jalur Utama · Surya Termal
          </div>

          <div
            className={`flex items-center justify-between rounded-lg border px-3 py-2.5 ${
              solarActive ? 'border-[#F2B417] bg-[#FEF6DC]' : 'border-[#CBD5CE] bg-white'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold text-[#143D2A]">
              <Sun className={`h-4 w-4 shrink-0 ${solarActive ? 'text-[#D99B00]' : 'text-[#94A39A]'}`} aria-hidden="true" />
              <span>Matahari</span>
            </div>
            <span className="font-mono text-xs font-semibold text-[#4B6356] tabular-nums">{lux}</span>
          </div>

          <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-[#8A6100]">
            <ArrowDown className={`h-4 w-4 ${solarActive ? 'text-[#D99B00]' : 'text-[#CBD5CE]'}`} aria-hidden="true" />
            <span className={solarActive ? 'text-[#8A6100]' : 'text-[#94A39A]'}>Radiasi panas</span>
          </div>

          <div
            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 ${
              solarActive ? 'border-[#2E86AB] bg-[#EBF5FA]' : 'border-[#CBD5CE] bg-white'
            }`}
          >
            <span className="text-sm font-bold text-[#143D2A]">Kolektor Surya</span>
            <span className="font-mono text-xs font-semibold text-[#2E86AB] tabular-nums">
              Masuk {tempIn}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-center gap-1.5 text-xs font-semibold">
          <ArrowDown className={`h-4 w-4 ${solarActive ? 'text-[#2E86AB]' : 'text-[#CBD5CE]'}`} aria-hidden="true" />
          <span className={solarActive ? 'text-[#2E86AB]' : 'text-[#94A39A]'}>
            Udara panas bersih ke ruang pengering
          </span>
        </div>

        {/* Branch 2: Biomass Indirect */}
        <div className="space-y-2 rounded-xl border border-[#ECE6E0] bg-[#FAF8F6] p-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-[#7C4A33]">
            Jalur Cadangan · Biomassa (Indirect)
          </div>

          <div
            className={`flex items-center justify-between rounded-lg border px-3 py-2.5 ${
              biomassActive ? 'border-[#C2410C] bg-[#FFF1EC]' : 'border-[#CBD5CE] bg-white'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold text-[#143D2A]">
              <Flame className={`h-4 w-4 shrink-0 ${biomassActive ? 'text-[#C2410C]' : 'text-[#94A39A]'}`} aria-hidden="true" />
              <span>Tungku Biomassa</span>
            </div>
            <span
              className={`font-mono text-xs font-semibold ${
                biomassActive ? 'text-[#C2410C]' : 'text-[#4B6356]'
              }`}
            >
              {biomassActive ? 'AKTIF' : 'SIAGA'}
            </span>
          </div>

          <div className="flex items-center justify-center gap-1.5 text-xs font-medium">
            <ArrowDown className={`h-4 w-4 ${biomassActive ? 'text-[#8B2635]' : 'text-[#CBD5CE]'}`} aria-hidden="true" />
            <span className={biomassActive ? 'text-[#8B2635]' : 'text-[#94A39A]'}>Gas panas pembakaran</span>
          </div>

          <div
            className={`rounded-lg border px-3 py-2.5 ${
              biomassActive ? 'border-[#C2410C] bg-[#FEF6DC]' : 'border-[#CBD5CE] bg-white'
            }`}
          >
            <div className="text-sm font-bold text-[#143D2A]">Heat Exchanger</div>
            <div className="mt-0.5 text-xs text-[#4B6356]">Pindah panas tak langsung (asap terpisah)</div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <div className="flex items-center gap-1.5 rounded-lg border border-[#D9E8F0] bg-[#F2F8FB] px-2.5 py-2 text-xs text-[#1E5E7A]">
              <ArrowDown className={`h-4 w-4 shrink-0 ${biomassActive ? 'text-[#2E86AB]' : 'text-[#CBD5CE]'}`} aria-hidden="true" />
              <span>Udara bersih panas</span>
            </div>
            <div
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs ${
                biomassActive
                  ? 'border-[#8B2635] bg-[#FBE9EC] text-[#8B2635]'
                  : 'border-[#CBD5CE] bg-white text-[#4B6356]'
              }`}
            >
              <ArrowRight className={`h-4 w-4 shrink-0 ${biomassActive ? 'text-[#8B2635]' : 'text-[#CBD5CE]'}`} aria-hidden="true" />
              <span>Cerobong asap luar</span>
            </div>
          </div>
        </div>

        {/* Drying Chamber Card */}
        <div
          className={`space-y-2.5 rounded-xl border-2 p-3.5 ${
            mode === 'SAFETY'
              ? 'border-[#DC2626] bg-[#FEF2F2]'
              : chamberActive
                ? 'border-[#2F7D4A] bg-[#E9F3EC]'
                : 'border-[#CBD5CE] bg-white'
          }`}
        >
          <div>
            <div className="text-sm font-bold text-[#143D2A]">Ruang Pengering</div>
            <div className="mt-0.5 text-xs text-[#4B6356]">
              Kipas: {fanSummary} · Damper: {damperSummary}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[#F2B417] bg-[#FEF6DC] px-3 py-2">
            <span className="text-xs font-semibold text-[#143D2A]">Suhu Gabah</span>
            <span className="font-mono text-sm font-bold text-[#143D2A] tabular-nums">{tempGrain}</span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-[#D9E2DC] bg-white px-2.5 py-2">
              <div className="text-[#4B6356]">RH Udara</div>
              <div className="mt-0.5 font-mono text-xs font-bold text-[#2563EB] tabular-nums">{rh}</div>
            </div>
            <div className="rounded-lg border border-[#D9E2DC] bg-white px-2.5 py-2">
              <div className="text-[#4B6356]">Suhu Keluar</div>
              <div className="mt-0.5 font-mono text-xs font-bold text-[#143D2A] tabular-nums">{tempOut}</div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 border-t border-[#D9E2DC]/80 pt-2 text-xs font-medium text-[#2E86AB]">
            <Wind className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Uap air lembap dibuang ke udara luar</span>
          </div>
        </div>
      </div>

      {/* Horizontal SVG Schematic (Tablet & Desktop >= 640px) */}
      <div className="hidden w-full overflow-x-auto sm:block">
        <svg
          viewBox="0 0 820 265"
          className="mx-auto block h-auto w-full max-w-[820px]"
          role="img"
          aria-label="Diagram alur kolektor surya, tungku biomassa, heat exchanger, ruang pengering, dan cerobong asap terpisah"
        >
          <defs>
            <marker id="arrClean" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 8 5 L 0 9 z" fill="#2E86AB" />
            </marker>
            <marker id="arrSolar" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 8 5 L 0 9 z" fill="#D99B00" />
            </marker>
            <marker id="arrSmoke" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 8 5 L 0 9 z" fill="#8B2635" />
            </marker>
          </defs>

          <rect x="8" y="8" width="804" height="114" rx="12" fill="#F8FAF8" stroke="#E5ECE7" />
          <rect x="8" y="138" width="804" height="118" rx="12" fill="#FAF8F6" stroke="#ECE6E0" />
          <text x="22" y="28" fontSize="10.5" fontWeight="600" fill="#4B6356">
            JALUR UTAMA · SURYA TERMAL (UDARA BERSIH)
          </text>
          <text x="22" y="158" fontSize="10.5" fontWeight="600" fill="#7C4A33">
            JALUR CADANGAN · BIOMASSA TIDAK LANGSUNG (ASAP TERPISAH)
          </text>

          {/* Sun Node */}
          <g transform="translate(24,44)">
            <rect width="128" height="62" rx="10" fill={solarActive ? '#FEF6DC' : '#FFFFFF'} stroke={solarActive ? '#F2B417' : '#CBD5CE'} strokeWidth={solarActive ? 2 : 1.2} />
            <circle cx="24" cy="31" r="10" fill={solarActive ? '#F2B417' : '#CBD5CE'} />
            <text x="42" y="27" fontSize="12" fontWeight="700" fill="#143D2A">Matahari</text>
            <text x="42" y="45" fontSize="11" fontFamily="JetBrains Mono, monospace" fill="#4B6356">{lux}</text>
          </g>

          <line
            x1="152"
            y1="75"
            x2="210"
            y2="75"
            stroke={solarActive ? '#D99B00' : '#CBD5CE'}
            strokeWidth={solarActive ? 3.5 : 2}
            className={solarActive ? 'flow-active' : ''}
            markerEnd={solarActive ? 'url(#arrSolar)' : undefined}
          />

          {/* Solar Collector Node */}
          <g transform="translate(216,44)">
            <rect width="160" height="62" rx="10" fill={solarActive ? '#EBF5FA' : '#FFFFFF'} stroke={solarActive ? '#2E86AB' : '#CBD5CE'} strokeWidth={solarActive ? 2 : 1.2} />
            <text x="14" y="26" fontSize="12" fontWeight="700" fill="#143D2A">Kolektor Surya</text>
            <text x="14" y="44" fontSize="11" fontFamily="JetBrains Mono, monospace" fill="#2E86AB">
              Udara masuk: {tempIn}
            </text>
          </g>

          <path
            d="M 376 75 L 486 75 Q 502 75 502 91 L 502 106 L 520 106"
            fill="none"
            stroke={solarActive ? '#2E86AB' : '#CBD5CE'}
            strokeWidth={solarActive ? 3.5 : 2}
            className={solarActive ? 'flow-active-fast' : ''}
            markerEnd={solarActive ? 'url(#arrClean)' : undefined}
          />
          <text x="404" y="66" fontSize="10" fontWeight="600" fill="#2E86AB">
            Udara panas
          </text>

          {/* Furnace Node */}
          <g transform="translate(24,175)">
            <rect width="142" height="62" rx="10" fill={biomassActive ? '#FFF1EC' : '#FFFFFF'} stroke={biomassActive ? '#C2410C' : '#CBD5CE'} strokeWidth={biomassActive ? 2 : 1.2} />
            <text x="14" y="26" fontSize="12" fontWeight="700" fill="#143D2A">Tungku Biomassa</text>
            <text x="14" y="44" fontSize="11" fontFamily="JetBrains Mono, monospace" fill={biomassActive ? '#C2410C' : '#4B6356'}>
              {biomassActive ? 'Status: AKTIF' : 'Status: SIAGA'}
            </text>
          </g>

          <line
            x1="166"
            y1="206"
            x2="210"
            y2="206"
            stroke={biomassActive ? '#8B2635' : '#CBD5CE'}
            strokeWidth={biomassActive ? 3.5 : 2}
            className={biomassActive ? 'flow-active' : ''}
            markerEnd={biomassActive ? 'url(#arrSmoke)' : undefined}
          />

          {/* Heat Exchanger Node */}
          <g transform="translate(216,175)">
            <rect width="160" height="62" rx="10" fill={biomassActive ? '#FEF6DC' : '#FFFFFF'} stroke={biomassActive ? '#C2410C' : '#CBD5CE'} strokeWidth={biomassActive ? 2 : 1.2} />
            <text x="14" y="26" fontSize="12" fontWeight="700" fill="#143D2A">Heat Exchanger</text>
            <text x="14" y="44" fontSize="10.5" fill="#4B6356">Pindah panas tak langsung</text>
          </g>

          <line
            x1="376"
            y1="216"
            x2="418"
            y2="216"
            stroke={biomassActive ? '#8B2635' : '#CBD5CE'}
            strokeWidth={biomassActive ? 3 : 1.8}
            className={biomassActive ? 'flow-active' : ''}
            markerEnd={biomassActive ? 'url(#arrSmoke)' : undefined}
          />
          <g transform="translate(422,190)">
            <rect width="102" height="50" rx="8" fill={biomassActive ? '#FBE9EC' : '#FFFFFF'} stroke={biomassActive ? '#8B2635' : '#CBD5CE'} strokeWidth={1.5} />
            <text x="10" y="22" fontSize="10.5" fontWeight="700" fill="#8B2635">Cerobong</text>
            <text x="10" y="38" fontSize="10" fill="#4B6356">Asap keluar</text>
          </g>

          <path
            d="M 376 190 L 478 190 Q 492 190 492 176 L 492 146 L 520 146"
            fill="none"
            stroke={biomassActive ? '#2E86AB' : '#CBD5CE'}
            strokeWidth={biomassActive ? 3.5 : 2}
            className={biomassActive ? 'flow-active-fast' : ''}
            markerEnd={biomassActive ? 'url(#arrClean)' : undefined}
          />
          <text x="386" y="182" fontSize="10" fontWeight="600" fill="#2E86AB">
            Udara bersih
          </text>

          {/* Drying Chamber */}
          <g transform="translate(526,64)">
            <rect
              width="206"
              height="136"
              rx="14"
              fill={mode === 'SAFETY' ? '#FEF2F2' : chamberActive ? '#E9F3EC' : '#FFFFFF'}
              stroke={mode === 'SAFETY' ? '#DC2626' : chamberActive ? '#2F7D4A' : '#CBD5CE'}
              strokeWidth={chamberActive ? 2.4 : 1.4}
            />
            <text x="16" y="28" fontSize="13.5" fontWeight="700" fill="#143D2A">
              Ruang Pengering
            </text>
            <text x="16" y="47" fontSize="10.5" fill="#4B6356">
              Kipas: {fanSummary} · Damper: {damperSummary}
            </text>

            <rect x="14" y="59" width="178" height="30" rx="6" fill="#FEF6DC" stroke="#F2B417" />
            <text x="24" y="79" fontSize="11.5" fontWeight="600" fontFamily="JetBrains Mono, monospace" fill="#143D2A">
              Suhu Gabah: {tempGrain}
            </text>

            <text x="16" y="110" fontSize="11" fontFamily="JetBrains Mono, monospace" fill="#2563EB">
              RH Udara: {rh}
            </text>
            <text x="16" y="126" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fill="#4B6356">
              Keluar: {tempOut}
            </text>
          </g>

          <line
            x1="732"
            y1="126"
            x2="788"
            y2="126"
            stroke={chamberActive ? '#2E86AB' : '#CBD5CE'}
            strokeWidth={chamberActive ? 3 : 1.8}
            className={chamberActive ? 'flow-active' : ''}
            markerEnd={chamberActive ? 'url(#arrClean)' : undefined}
          />
          <text x="742" y="114" fontSize="10" fontWeight="600" fill="#2E86AB">
            Uap air
          </text>
        </svg>
      </div>

      {/* Compact Legend */}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-[#E9EFEA] pt-3 text-xs text-[#4B6356]">
        <span className="inline-flex items-center gap-1.5">
          <Sun className="h-3.5 w-3.5 text-[#D99B00]" aria-hidden="true" />
          <span>Radiasi surya</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Wind className="h-3.5 w-3.5 text-[#2E86AB]" aria-hidden="true" />
          <span>Udara bersih panas / lembap</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Flame className="h-3.5 w-3.5 text-[#8B2635]" aria-hidden="true" />
          <span>Gas buang pembakaran (terpisah)</span>
        </span>
      </div>
    </section>
  );
}
