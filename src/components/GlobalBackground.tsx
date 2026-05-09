import LightRays from './LightRays/LightRays';
import { useEffect, useMemo, useState } from 'react';

const GlobalBackground = () => {
  const [isLowPower, setIsLowPower] = useState(false);

  useEffect(() => {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const coarsePointer = window.matchMedia?.('(pointer: coarse)');
    const smallScreen = window.matchMedia?.('(max-width: 768px)');

    const compute = () => {
      const reduce = !!reduceMotion?.matches;
      const coarse = !!coarsePointer?.matches;
      const small = !!smallScreen?.matches;
      // Mobile devices and/or reduced motion: trim heavy background effects
      setIsLowPower(reduce || coarse || small);
    };

    compute();
    reduceMotion?.addEventListener?.('change', compute);
    coarsePointer?.addEventListener?.('change', compute);
    smallScreen?.addEventListener?.('change', compute);
    return () => {
      reduceMotion?.removeEventListener?.('change', compute);
      coarsePointer?.removeEventListener?.('change', compute);
      smallScreen?.removeEventListener?.('change', compute);
    };
  }, []);

  const raysProps = useMemo(() => {
    if (!isLowPower) {
      return {
        followMouse: true,
        raysSpeed: 1.6,
        noiseAmount: 0.09,
        distortion: 0,
        saturation: 0.7,
        lightSpread: 1.5,
        rayLength: 3,
        fadeDistance: 2,
      };
    }

    // Low power: smoother + less GPU work
    return {
      followMouse: false,
      raysSpeed: 0.9,
      noiseAmount: 0.04,
      distortion: 0,
      saturation: 0.55,
      lightSpread: 1.2,
      rayLength: 2,
      fadeDistance: 1.5,
    };
  }, [isLowPower]);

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
        raysSpeed={raysProps.raysSpeed}
        lightSpread={raysProps.lightSpread}
        rayLength={raysProps.rayLength}
        followMouse={raysProps.followMouse}
        mouseInfluence={0}
        noiseAmount={raysProps.noiseAmount}
        distortion={raysProps.distortion}
        pulsating={false}
        fadeDistance={raysProps.fadeDistance}
        saturation={raysProps.saturation}
      />
    </div>
  );
};

export default GlobalBackground;
