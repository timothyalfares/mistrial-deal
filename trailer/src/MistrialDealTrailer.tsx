import { AbsoluteFill, Audio, Sequence, staticFile } from 'remotion';
import {
  SceneArchetypes,
  SceneCircus,
  SceneColdOpen,
  SceneEndCard,
  SceneGotcha,
  SceneLoop,
  SceneSanction,
  SceneWitnessStrip,
} from './components/Scenes';
import { COLORS } from './theme';

export interface MistrialDealTrailerProps {
  vertical?: boolean;
}

export function MistrialDealTrailer({ vertical = false }: MistrialDealTrailerProps) {
  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.obsidian }}>
      <Audio src={staticFile('audio/trailer_mix.wav')} />

      <Sequence from={0} durationInFrames={90}>
        <SceneColdOpen vertical={vertical} />
      </Sequence>

      <Sequence from={90} durationInFrames={90}>
        <SceneWitnessStrip vertical={vertical} />
      </Sequence>

      <Sequence from={180} durationInFrames={120}>
        <SceneArchetypes vertical={vertical} />
      </Sequence>

      <Sequence from={300} durationInFrames={150}>
        <SceneGotcha vertical={vertical} />
      </Sequence>

      <Sequence from={450} durationInFrames={120}>
        <SceneCircus vertical={vertical} />
      </Sequence>

      <Sequence from={570} durationInFrames={120}>
        <SceneSanction vertical={vertical} />
      </Sequence>

      <Sequence from={690} durationInFrames={90}>
        <SceneLoop vertical={vertical} />
      </Sequence>

      <Sequence from={780} durationInFrames={120}>
        <SceneEndCard vertical={vertical} />
      </Sequence>
    </AbsoluteFill>
  );
}
