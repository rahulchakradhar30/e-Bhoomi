'use client';

import React from 'react';

export interface MiniStatItem {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  tint?: 'blue' | 'purple' | 'emerald' | 'amber' | 'teal' | 'rose';
}

export type GradientTheme =
  | 'teal'
  | 'amber'
  | 'sky'
  | 'indigo'
  | 'coral'
  | 'emerald'
  | 'magenta'
  | 'violet';

export interface GradientKpiItem {
  title: string;
  value: string | number;
  subtitle?: string;
  percentLabel?: string;
  footerLabel?: string;
  icon: React.ReactNode;
  theme: GradientTheme;
}

export interface PieSliceItem {
  label: string;
  value: number;
  color: string;
}

export interface PieChartCardData {
  title: string;
  slices: PieSliceItem[];
}

export const MiniStatStrip: React.FC<{ items: MiniStatItem[] }> = ({ items }) => {
  return (
    <div className="native-mini-strip">
      {items.map((item) => (
        <div key={item.label} className="native-mini-card">
          <div className={`native-mini-icon tint-${item.tint || 'blue'}`}>
            {item.icon}
          </div>
          <div className="native-mini-content">
            <div className="native-mini-value">{item.value}</div>
            <div className="native-mini-label">{item.label}</div>
          </div>
        </div>
      ))}
    </div>
  );
};

export const GradientKpiGrid: React.FC<{
  sectionTitle?: string;
  items: GradientKpiItem[];
}> = ({ sectionTitle = 'OPERATIONAL OUTCOME KPIS', items }) => {
  return (
    <section className="native-kpi-section">
      {sectionTitle && <h2 className="native-section-kicker">{sectionTitle}</h2>}
      <div className="native-gradient-grid">
        {items.map((item) => (
          <div key={item.title} className={`native-gradient-card grad-${item.theme}`}>
            <div className="native-grad-top">
              <span className="native-grad-title">{item.title}</span>
              <span className="native-grad-icon-pill">{item.icon}</span>
            </div>
            <div className="native-grad-value">{item.value}</div>
            {(item.percentLabel || item.subtitle) && (
              <div className="native-grad-meta">
                {item.percentLabel && (
                  <div className="native-grad-pct">{item.percentLabel}</div>
                )}
                {item.subtitle && (
                  <div className="native-grad-sub">{item.subtitle}</div>
                )}
              </div>
            )}
            {item.footerLabel && (
              <div className="native-grad-footer">→ {item.footerLabel}</div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

const SvgPieChart: React.FC<{ slices: PieSliceItem[] }> = ({ slices }) => {
  const total = slices.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const nonZero = slices.filter((s) => s.value > 0);

  if (total === 0 || nonZero.length === 0) {
    return (
      <svg viewBox="0 0 180 180" className="native-pie-svg" role="img" aria-label="No data">
        <circle cx="90" cy="90" r="76" fill="#e2e8f0" />
        <text x="90" y="94" textAnchor="middle" fill="#64748b" fontSize="12" fontWeight="600">
          No Data
        </text>
      </svg>
    );
  }

  if (nonZero.length === 1) {
    const only = nonZero[0];
    return (
      <svg viewBox="0 0 180 180" className="native-pie-svg" role="img" aria-label={only.label}>
        <circle cx="90" cy="90" r="76" fill={only.color} stroke="#ffffff" strokeWidth="2" />
        <text x="90" y="95" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="700">
          100%
        </text>
      </svg>
    );
  }

  let currentAngle = 0;

  return (
    <svg viewBox="0 0 180 180" className="native-pie-svg" role="img" aria-label="Distribution pie chart">
      {nonZero.map((slice) => {
        const pct = (slice.value / total) * 100;
        const angle = (slice.value / total) * 360;
        const startAngle = currentAngle;
        const endAngle = currentAngle + angle;
        const midAngle = startAngle + angle / 2;
        currentAngle = endAngle;

        const labelPos = polarToCartesian(90, 90, 48, midAngle);

        return (
          <g key={slice.label}>
            <path
              d={describeArc(90, 90, 76, startAngle, endAngle)}
              fill={slice.color}
              stroke="#ffffff"
              strokeWidth="2"
            />
            {pct >= 7 && (
              <text
                x={labelPos.x}
                y={labelPos.y + 4}
                textAnchor="middle"
                fill="#ffffff"
                fontSize="11"
                fontWeight="700"
              >
                {Math.round(pct)}%
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

export const KpiDistributionSection: React.FC<{
  title?: string;
  subtitle?: string;
  charts: PieChartCardData[];
}> = ({
  title = 'KPI Distribution',
  subtitle = 'Breakdown of current operational metrics for your active jurisdiction.',
  charts,
}) => {
  return (
    <section className="native-distribution-card">
      <div className="native-distribution-header">
        <h2 className="native-distribution-title">{title}</h2>
        <p className="native-distribution-subtitle">{subtitle}</p>
      </div>

      <div className="native-pies-grid">
        {charts.map((chart) => (
          <div key={chart.title} className="native-pie-panel">
            <h3 className="native-pie-title">{chart.title}</h3>
            <div className="native-pie-body">
              <div className="native-pie-legend">
                {chart.slices.map((s) => (
                  <div key={s.label} className="native-legend-item">
                    <span
                      className="native-legend-dot"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="native-legend-text">
                      {s.label} ({s.value})
                    </span>
                  </div>
                ))}
              </div>
              <SvgPieChart slices={chart.slices} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
