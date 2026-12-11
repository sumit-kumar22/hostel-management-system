import React from 'react';
import vasatiqLogo from '../assets/vasatiq-logo.png';

export function BrandLogo({ compact = false, height = 40, showText = false }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <img
        src={vasatiqLogo}
        alt="Vasatiq Hostel Management"
        style={{
          height: compact ? 34 : height,
          width: compact ? 38 : 'auto',
          objectFit: 'contain',
          borderRadius: 6,
          background: '#ffffff',
          padding: compact ? 2 : 0,
          display: 'block',
        }}
      />
      {showText && (
        <div className="brand-text">
          <span className="brand-title">Vasatiq</span>
          <span className="brand-subtitle">Hostel Management</span>
        </div>
      )}
    </div>
  );
}
