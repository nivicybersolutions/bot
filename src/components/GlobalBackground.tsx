import LightRays from './LightRays/LightRays';

const GlobalBackground = () => {
  return (
    <div style={{ 
      position: 'fixed', 
      top: 0, 
      left: 0, 
      width: '100vw', 
      height: '100vh', 
      zIndex: -1, 
      pointerEvents: 'none',
      overflow: 'hidden',
      backgroundColor: 'var(--background, #000000)',
      backgroundImage: 'var(--bg-image, radial-gradient(circle at 20% 20%, rgba(182, 230, 206, 0.05) 0%, transparent 40%), radial-gradient(circle at 80% 80%, rgba(108, 99, 255, 0.05) 0%, transparent 40%))',
      backgroundSize: 'cover'
    }}>
      <LightRays
        raysOrigin="top-center"
        raysColor="#ffffff"
        raysSpeed={1.6}
        lightSpread={1.5}
        rayLength={3}
        followMouse={true}
        mouseInfluence={0}
        noiseAmount={0.09}
        distortion={0}
        pulsating={false}
        fadeDistance={2}
        saturation={0.7}
      />
    </div>
  );
};

export default GlobalBackground;
