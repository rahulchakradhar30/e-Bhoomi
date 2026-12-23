'use client';

import React from 'react';

interface SkeletonBlockProps {
  width?: string | number;
  height?: string | number;
  borderRadius?: string | number;
  style?: React.CSSProperties;
}

export const SkeletonBlock: React.FC<SkeletonBlockProps> = ({
  width = '100%',
  height = 16,
  borderRadius = 6,
  style,
}) => (
  <div
    className="eb-skeleton"
    aria-hidden="true"
    style={{
      width,
      height,
      borderRadius,
      ...style,
    }}
  />
);

export const SkeletonCard: React.FC<{ lines?: number }> = ({ lines = 4 }) => (
  <div
    className="eb-motion-blur-in"
    style={{
      backgroundColor: '#ffffff',
      border: '1px solid #e2e8f0',
      borderRadius: '10px',
      padding: '20px',
      display: 'flex',
      flexDirection: 'column',
      gap: '14px',
      boxShadow: '0 1px 4px rgba(15, 23, 42, 0.04)',
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
      <SkeletonBlock width="42%" height={20} />
      <SkeletonBlock width={90} height={24} borderRadius={999} />
    </div>
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '6px' }}>
      {Array.from({ length: lines }).map((_, idx) => (
        <SkeletonBlock
          key={idx}
          width={idx === lines - 1 ? '68%' : '100%'}
          height={14}
        />
      ))}
    </div>
    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '8px', borderTop: '1px solid #f1f5f9' }}>
      <SkeletonBlock width={110} height={34} />
      <SkeletonBlock width={150} height={34} />
    </div>
  </div>
);

export const SkeletonPipelineProcessing: React.FC = () => (
  <div
    className="eb-motion-blur-in"
    style={{
      backgroundColor: '#ffffff',
      border: '1px solid #e2e8f0',
      borderRadius: '10px',
      padding: '18px',
      display: 'flex',
      flexDirection: 'column',
      gap: '14px',
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <SkeletonBlock width="38%" height={16} />
      <SkeletonBlock width="20%" height={16} />
    </div>
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        gap: '12px',
      }}
    >
      {Array.from({ length: 6 }).map((_, idx) => (
        <div
          key={idx}
          style={{
            padding: '10px 12px',
            borderRadius: '6px',
            border: '1px solid #f1f5f9',
            backgroundColor: '#f8fafc',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <SkeletonBlock width="55%" height={10} />
          <SkeletonBlock width="85%" height={16} />
        </div>
      ))}
    </div>
  </div>
);
