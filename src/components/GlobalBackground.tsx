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
      background: '#000000'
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
