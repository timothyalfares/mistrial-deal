import { Composition } from 'remotion';
import { MistrialDealTrailer } from './MistrialDealTrailer';

export function RemotionRoot() {
  return (
    <>
      <Composition
        id="MistrialDealTrailer16x9"
        component={MistrialDealTrailer}
        durationInFrames={900}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{ vertical: false }}
      />
      <Composition
        id="MistrialDealTrailer9x16"
        component={MistrialDealTrailer}
        durationInFrames={900}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{ vertical: true }}
      />
    </>
  );
}
