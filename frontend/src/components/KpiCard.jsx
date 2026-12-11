import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

/**
 * KPI Card enforcing PRD Section 5.2 rules:
 * - Every number links to the filtered list behind it (`to`).
 * - Every number shows its period or "as of" time (`asOf`).
 * - Trend colour shows good or bad (`trendSentiment`: 'good' | 'bad' | 'neutral'),
 *   paired with an arrow (`trendDirection`: 'up' | 'down' | 'flat') and text.
 */
export function KpiCard({
  label,
  value,
  to,
  asOf,
  icon: Icon,
  iconBg = 'var(--color-primary-soft)',
  iconColor = 'var(--color-primary)',
  trendDirection = 'flat',
  trendSentiment = 'neutral',
  trendText,
}) {
  const TrendIcon =
    trendDirection === 'up' ? ArrowUpRight : trendDirection === 'down' ? ArrowDownRight : Minus;

  const content = (
    <>
      <div className="kpi-top">
        <div>
          <div className="kpi-label">{label}</div>
          <div className="kpi-value">{value}</div>
        </div>
        {Icon && (
          <div className="kpi-icon" style={{ background: iconBg, color: iconColor }}>
            <Icon size={20} aria-hidden="true" />
          </div>
        )}
      </div>
      <div className="kpi-meta">
        {trendText ? (
          <span className={`trend-${trendSentiment}`}>
            <TrendIcon size={14} aria-hidden="true" />
            <span>{trendText}</span>
          </span>
        ) : (
          <span />
        )}
        {asOf && <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{asOf}</span>}
      </div>
    </>
  );

  if (to) {
    return (
      <Link to={to} className="kpi-card">
        {content}
      </Link>
    );
  }

  return <div className="kpi-card">{content}</div>;
}
