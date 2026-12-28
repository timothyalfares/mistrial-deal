import { memo, type CSSProperties } from 'react';

interface CourtroomAtmosphereProps {
  mode?: 'title' | 'combat' | 'circus' | 'danger';
}

const DUST_MOTES: Array<{
  left: string;
  top: string;
  size: string;
  dur: string;
  delay: string;
  drift: string;
  opacity: number;
}> = [
  { left: '16%', top: '48%', size: '4px', dur: '7.2s', delay: '-0.8s', drift: '18px', opacity: 0.75 },
  { left: '22%', top: '62%', size: '3px', dur: '6.4s', delay: '-3.1s', drift: '-14px', opacity: 0.65 },
  { left: '29%', top: '34%', size: '5px', dur: '8.1s', delay: '-2.2s', drift: '22px', opacity: 0.58 },
  { left: '34%', top: '56%', size: '3.5px', dur: '6.8s', delay: '-4.9s', drift: '-18px', opacity: 0.7 },
  { left: '39%', top: '24%', size: '4px', dur: '7.6s', delay: '-1.4s', drift: '16px', opacity: 0.78 },
  { left: '43%', top: '42%', size: '5.5px', dur: '6.9s', delay: '-3.7s', drift: '-20px', opacity: 0.85 },
  { left: '46%', top: '18%', size: '3.5px', dur: '8.4s', delay: '-5.6s', drift: '14px', opacity: 0.72 },
  { left: '49%', top: '68%', size: '4.5px', dur: '6.2s', delay: '-2.5s', drift: '-16px', opacity: 0.8 },
  { left: '52%', top: '30%', size: '6px', dur: '7.4s', delay: '-0.4s', drift: '20px', opacity: 0.88 },
  { left: '55%', top: '52%', size: '3.5px', dur: '6.6s', delay: '-4.1s', drift: '-22px', opacity: 0.76 },
  { left: '58%', top: '20%', size: '4px', dur: '7.9s', delay: '-6.2s', drift: '15px', opacity: 0.72 },
  { left: '62%', top: '60%', size: '5px', dur: '7.0s', delay: '-1.8s', drift: '-18px', opacity: 0.68 },
  { left: '67%', top: '38%', size: '3.5px', dur: '8.2s', delay: '-3.3s', drift: '16px', opacity: 0.6 },
  { left: '72%', top: '50%', size: '4.5px', dur: '6.7s', delay: '-5.1s', drift: '-16px', opacity: 0.62 },
  { left: '78%', top: '32%', size: '3px', dur: '7.5s', delay: '-2.0s', drift: '14px', opacity: 0.55 },
  { left: '84%', top: '54%', size: '4px', dur: '6.5s', delay: '-4.4s', drift: '-14px', opacity: 0.58 },
];

export const CourtroomAtmosphere = memo(function CourtroomAtmosphere({
  mode = 'combat',
}: CourtroomAtmosphereProps) {
  return (
    <div
      className={`court-atmos court-atmos--${mode}`}
      aria-hidden="true"
    >
      <div className="court-atmos__beam" />
      <div className="court-atmos__lamp-glow" />
      {mode !== 'title' && <div className="court-atmos__edge-pulse" />}
      <div className="court-atmos__motes">
        {DUST_MOTES.map((mote, i) => {
          const style = {
            left: mote.left,
            top: mote.top,
            width: mote.size,
            height: mote.size,
            '--mote-drift': mote.drift,
            '--mote-alpha': mote.opacity,
            animationDuration: mote.dur,
            animationDelay: mote.delay,
          } as CSSProperties;
          return <span key={i} className="court-atmos__mote" style={style} />;
        })}
      </div>
    </div>
  );
});
