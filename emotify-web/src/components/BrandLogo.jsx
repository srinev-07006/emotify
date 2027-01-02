import React from 'react';

function BrandLogo({ size = 24, className = '' }) {
  const src = `${process.env.PUBLIC_URL || ''}/logo192.png`;
  return (
    <img
      src={src}
      alt="Emotify logo"
      width={size}
      height={size}
      className={className}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        objectFit: 'cover',
        display: 'block',
        flexShrink: 0,
      }}
    />
  );
}

export default BrandLogo;
