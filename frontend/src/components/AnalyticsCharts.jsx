import React, { useState } from 'react';
import { BarChart3, ChevronDown, ChevronUp } from 'lucide-react';

// Shared Monochrome + Crisp Accent Palette for JAC MediaLand — Dream Zone
export const CHART_COLORS = {
  ink: '#09090B',
  zinc700: '#3F3F46',
  zinc500: '#71717A',
  zinc300: '#D4D4D8',
  emerald: '#10B981',
  amber: '#F59E0B',
  rose: '#F43F5E',
  sky: '#0EA5E9',
  violet: '#8B5CF6',
};

/**
 * Collapsible wrapper for page-level Analysis Graphs
 */
export function AnalyticsPanel({ title = 'Analysis Graphs', subtitle, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="bg-white border border-zinc-200 rounded-2xl shadow-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-5 py-3.5 flex items-center justify-between gap-3 bg-zinc-50/70 hover:bg-zinc-50 transition-colors text-left"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#09090B] text-white flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#09090B] leading-tight">{title}</h3>
            {subtitle && <p className="text-[11px] text-zinc-500 mt-0.5">{subtitle}</p>}
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-zinc-200 bg-white text-[11px] font-semibold text-zinc-700">
          {open ? (
            <>
              Hide Graphs <ChevronUp className="w-3.5 h-3.5" />
            </>
          ) : (
            <>
              Show Graphs <ChevronDown className="w-3.5 h-3.5" />
            </>
          )}
        </span>
      </button>

      {open && <div className="p-5 border-t border-zinc-100">{children}</div>}
    </div>
  );
}

/**
 * Interactive SVG Donut / Ring Chart
 * data: [{ label, value, color }]
 */
export function DonutChartCard({ title, subtitle, data = [], centerLabel = 'Total', centerValue }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const total = data.reduce((sum, item) => sum + (item.value || 0), 0);

  const size = 148;
  const strokeWidth = 20;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;
  const segments = data
    .filter((d) => d.value > 0)
    .map((d, idx) => {
      const pct = total > 0 ? d.value / total : 0;
      const dashLength = pct * circumference;
      const dashOffset = -cumulative * circumference;
      cumulative += pct;
      return { ...d, idx, pct, dashLength, dashOffset };
    });

  const activeItem = hoveredIdx !== null ? segments[hoveredIdx] : null;

  return (
    <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between h-full">
      <div className="mb-3">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#09090B]">{title}</h4>
        {subtitle && <p className="text-[11px] text-zinc-500 mt-0.5">{subtitle}</p>}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-5 my-auto">
        <div className="relative shrink-0" style={{ width: size, height: size }}>
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#F4F4F5"
              strokeWidth={strokeWidth}
            />
            {segments.map((seg, i) => (
              <circle
                key={seg.label}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={seg.color || CHART_COLORS.ink}
                strokeWidth={hoveredIdx === i ? strokeWidth + 3 : strokeWidth}
                strokeDasharray={`${seg.dashLength} ${circumference}`}
                strokeDashoffset={seg.dashOffset}
                strokeLinecap="butt"
                className="transition-all duration-200 cursor-pointer"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            ))}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
            <span className="text-xl font-black text-[#09090B] tabular-nums leading-none">
              {activeItem ? activeItem.value : centerValue ?? total}
            </span>
            <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mt-1 truncate max-w-[85px]">
              {activeItem ? `${Math.round(activeItem.pct * 100)}%` : centerLabel}
            </span>
          </div>
        </div>

        <div className="flex-1 w-full space-y-2">
          {data.length === 0 || total === 0 ? (
            <p className="text-xs text-zinc-400 italic">No data recorded yet.</p>
          ) : (
            data.map((item) => {
              const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
              return (
                <div key={item.label} className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: item.color || CHART_COLORS.ink }}
                    />
                    <span className="text-zinc-700 font-medium truncate">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span className="font-bold text-[#09090B]">{item.value}</span>
                    <span className="text-[10px] text-zinc-400 w-8 text-right">{pct}%</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Interactive Vertical Bar Chart (supports 1 or 2 stacked values per bar)
 * data: [{ label, value, secondaryValue?, hint? }]
 */
export function BarChartCard({
  title,
  subtitle,
  data = [],
  primaryLabel = 'Count',
  primaryColor = CHART_COLORS.ink,
  secondaryLabel,
  secondaryColor = CHART_COLORS.amber,
  unit = '',
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const maxVal = Math.max(
    1,
    ...data.map((d) => (d.value || 0) + (d.secondaryValue || 0))
  );

  return (
    <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between h-full">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#09090B]">{title}</h4>
          {subtitle && <p className="text-[11px] text-zinc-500 mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-3 text-[10px] font-semibold text-zinc-500">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: primaryColor }} />
            {primaryLabel}
          </span>
          {secondaryLabel && (
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: secondaryColor }} />
              {secondaryLabel}
            </span>
          )}
        </div>
      </div>

      {data.length === 0 ? (
        <p className="text-xs text-zinc-400 py-10 text-center">No data available.</p>
      ) : (
        <div className="relative pt-5">
          {/* Gridlines */}
          <div className="h-36 flex items-end justify-between gap-1.5 sm:gap-2.5 border-b border-zinc-200 pb-1 relative">
            <div className="absolute inset-x-0 top-0 border-t border-dashed border-zinc-100 pointer-events-none" />
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-zinc-100 pointer-events-none" />

            {data.map((item, idx) => {
              const total = (item.value || 0) + (item.secondaryValue || 0);
              const primaryPct = Math.round(((item.value || 0) / maxVal) * 100);
              const secondaryPct = Math.round(((item.secondaryValue || 0) / maxVal) * 100);
              const isHovered = hoveredIdx === idx;

              return (
                <div
                  key={item.label}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="flex-1 h-full flex flex-col items-center justify-end group relative min-w-0 cursor-pointer"
                >
                  {isHovered && (
                    <div className="absolute -top-7 z-10 px-2 py-0.5 rounded bg-[#09090B] text-white text-[10px] font-bold whitespace-nowrap shadow-md">
                      {total}
                      {unit}
                      {item.hint ? ` · ${item.hint}` : ''}
                    </div>
                  )}
                  <span className="text-[10px] font-bold text-zinc-500 mb-1 tabular-nums">
                    {total > 0 ? `${total}${unit}` : ''}
                  </span>
                  <div className="w-full max-w-[32px] flex flex-col-reverse rounded-t-md overflow-hidden bg-zinc-100/70 transition-transform duration-150 group-hover:scale-y-[1.03] origin-bottom">
                    {item.value > 0 && (
                      <div
                        style={{
                          height: `${Math.max(4, Math.round((primaryPct / 100) * 112))}px`,
                          backgroundColor: primaryColor,
                        }}
                        className="w-full transition-all duration-300"
                      />
                    )}
                    {item.secondaryValue > 0 && (
                      <div
                        style={{
                          height: `${Math.max(4, Math.round((secondaryPct / 100) * 112))}px`,
                          backgroundColor: secondaryColor,
                        }}
                        className="w-full transition-all duration-300"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-1.5 sm:gap-2.5 mt-2">
            {data.map((item) => (
              <div
                key={item.label}
                className="flex-1 text-center text-[10px] font-semibold text-zinc-500 truncate"
                title={item.label}
              >
                {item.label}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Horizontal Bar Breakdown Card
 * data: [{ label, value, color?, sublabel? }]
 */
export function HorizontalBarCard({ title, subtitle, data = [], unit = '' }) {
  const maxVal = Math.max(1, ...data.map((d) => d.value || 0));

  return (
    <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between h-full">
      <div className="mb-3.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#09090B]">{title}</h4>
        {subtitle && <p className="text-[11px] text-zinc-500 mt-0.5">{subtitle}</p>}
      </div>

      {data.length === 0 ? (
        <p className="text-xs text-zinc-400 py-8 text-center">No data available.</p>
      ) : (
        <div className="space-y-3 my-auto">
          {data.map((item) => {
            const pct = Math.round(((item.value || 0) / maxVal) * 100);
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-semibold text-zinc-800 truncate" title={item.label}>
                    {item.label}
                    {item.sublabel && (
                      <span className="text-[10px] font-normal text-zinc-400 ml-1.5">
                        {item.sublabel}
                      </span>
                    )}
                  </span>
                  <span className="font-bold text-[#09090B] tabular-nums shrink-0">
                    {item.value}
                    {unit}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-zinc-100 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${item.value > 0 ? Math.max(4, pct) : 0}%`,
                      backgroundColor: item.color || CHART_COLORS.ink,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Smooth SVG Area/Line Trend Chart
 * data: [{ label, value, hint? }]
 */
export function AreaTrendChartCard({
  title,
  subtitle,
  data = [],
  unit = '%',
  maxValue,
  strokeColor = CHART_COLORS.ink,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const width = 520;
  const height = 160;
  const padX = 18;
  const padY = 18;

  const computedMax = maxValue || Math.max(10, ...data.map((d) => d.value || 0));
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const points = data.map((d, idx) => {
    const x = data.length <= 1 ? width / 2 : padX + (idx / (data.length - 1)) * innerW;
    const y = padY + innerH - ((d.value || 0) / computedMax) * innerH;
    return { x, y, ...d };
  });

  const linePath =
    points.length > 0
      ? points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
      : '';

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padY + innerH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`
      : '';

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between h-full">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#09090B]">{title}</h4>
          {subtitle && <p className="text-[11px] text-zinc-500 mt-0.5">{subtitle}</p>}
        </div>
        {activePoint ? (
          <span className="px-2 py-0.5 rounded-md bg-[#09090B] text-white text-[11px] font-bold tabular-nums">
            {activePoint.label}: {activePoint.value}
            {unit}
          </span>
        ) : (
          points.length > 0 && (
            <span className="text-[11px] font-bold text-zinc-500 tabular-nums">
              Latest: {points[points.length - 1].value}
              {unit}
            </span>
          )
        )}
      </div>

      {points.length === 0 ? (
        <p className="text-xs text-zinc-400 py-10 text-center">No trend data available.</p>
      ) : (
        <div className="w-full">
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-40 overflow-visible">
            <defs>
              <linearGradient id="areaGradMonochrome" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines */}
            {[0, 0.5, 1].map((ratio) => {
              const y = padY + innerH * (1 - ratio);
              return (
                <line
                  key={ratio}
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="#E4E4E7"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
              );
            })}

            <path d={areaPath} fill="url(#areaGradMonochrome)" />
            <path d={linePath} fill="none" stroke={strokeColor} strokeWidth="2.5" strokeLinejoin="round" />

            {points.map((p, idx) => (
              <g
                key={p.label + idx}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <circle cx={p.x} cy={p.y} r="10" fill="transparent" />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={hoveredIdx === idx ? 5 : 3.2}
                  fill={hoveredIdx === idx ? '#FFFFFF' : strokeColor}
                  stroke={strokeColor}
                  strokeWidth="2"
                />
              </g>
            ))}
          </svg>
          <div className="flex items-center justify-between text-[10px] font-semibold text-zinc-400 px-2 mt-1">
            <span>{points[0]?.label}</span>
            {points.length > 2 && <span>{points[Math.floor(points.length / 2)]?.label}</span>}
            <span>{points[points.length - 1]?.label}</span>
          </div>
        </div>
      )}
    </div>
  );
}
