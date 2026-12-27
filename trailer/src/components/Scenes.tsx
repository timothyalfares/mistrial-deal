import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { COLORS, FONTS, shakeOffset } from '../theme';
import { CourtroomBg } from './CourtroomBg';
import { RubberStamp } from './RubberStamp';
import { TrailerCard, type TrailerArchetype } from './TrailerCard';

interface SceneProps {
  vertical: boolean;
}

// ── Scene 1 (0:00–0:03 | 90 frames): Cold Open — Eat the Evidence -> Gary ───
export function SceneColdOpen({ vertical }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const isGary = frame >= 46;
  const slam = spring({ frame, fps, config: { damping: 11, stiffness: 250 } });
  const garyPop = spring({ frame: Math.max(0, frame - 46), fps, config: { damping: 14, stiffness: 230 } });
  const shake = isGary ? shakeOffset(frame, 46, 16) : shakeOffset(frame, 4, 14);

  if (!isGary) {
    return (
      <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <CourtroomBg tint={COLORS.chaos} tintOpacity={0.18} durationFrames={50} />
        <AbsoluteFill
          style={{
            display: 'flex',
            flexDirection: vertical ? 'column' : 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: vertical ? 48 : 80,
            padding: vertical ? '140px 60px' : '0 100px',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: vertical ? 'center' : 'flex-start',
              textAlign: vertical ? 'center' : 'left',
              gap: 20,
            }}
          >
            <span
              style={{
                fontFamily: FONTS.mono,
                fontSize: vertical ? 28 : 24,
                fontWeight: 700,
                letterSpacing: '0.16em',
                color: COLORS.goldBright,
                textTransform: 'uppercase',
              }}
            >
              Courtroom Roguelike Deckbuilder
            </span>
            <h1
              style={{
                margin: 0,
                fontFamily: FONTS.display,
                fontWeight: 900,
                fontSize: vertical ? 104 : 96,
                lineHeight: 0.94,
                color: COLORS.textBright,
                textShadow: '0 10px 34px rgba(0,0,0,0.75)',
              }}
            >
              EAT THE
              <br />
              <span style={{ color: COLORS.chaos }}>EVIDENCE.</span>
            </h1>
            <RubberStamp
              text="0 COST."
              color={COLORS.goldBright}
              delayFrames={16}
              fontSize={vertical ? 44 : 42}
              rotate={-4}
            />
          </div>

          <TrailerCard
            title="Eat the Evidence"
            cost={0}
            role="ATTACK"
            archetype="CHAOS_GREMLIN"
            image="assets/card_chaos.jpg"
            effects={['-8 Witness Poise', '+30 Contempt', '-1 Evidence']}
            width={vertical ? 460 : 390}
            style={{
              transform: `scale(${interpolate(slam, [0, 1], [1.45, 1])}) rotate(${interpolate(slam, [0, 1], [-12, 3])}deg)`,
            }}
          />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
      <CourtroomBg tint={COLORS.gold} tintOpacity={0.14} durationFrames={46} />
      <AbsoluteFill
        style={{
          display: 'flex',
          flexDirection: vertical ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: vertical ? 44 : 74,
          padding: vertical ? '140px 64px' : '0 110px',
        }}
      >
        <div
          style={{
            width: vertical ? 500 : 420,
            height: vertical ? 500 : 420,
            borderRadius: 24,
            overflow: 'hidden',
            border: `4px solid ${COLORS.gold}`,
            boxShadow: '0 24px 60px rgba(0,0,0,0.78)',
            transform: `scale(${interpolate(garyPop, [0, 1], [1.2, 1])})`,
          }}
        >
          <Img
            src={staticFile('assets/witness_gary.jpg')}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </div>

        <div
          style={{
            maxWidth: vertical ? 820 : 720,
            display: 'flex',
            flexDirection: 'column',
            alignItems: vertical ? 'center' : 'flex-start',
            textAlign: vertical ? 'center' : 'left',
            gap: 20,
          }}
        >
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: vertical ? 24 : 20,
              fontWeight: 700,
              letterSpacing: '0.12em',
              color: COLORS.gold,
              textTransform: 'uppercase',
            }}
          >
            Accountant Gary · Felony Witness
          </span>
          <div
            style={{
              fontFamily: FONTS.display,
              fontStyle: 'italic',
              fontWeight: 700,
              fontSize: vertical ? 72 : 66,
              lineHeight: 1.08,
              color: COLORS.textBright,
            }}
          >
            &ldquo;The alpaca signed the invoice.&rdquo;
          </div>
          <div
            style={{
              padding: '8px 18px',
              borderRadius: 6,
              background: COLORS.gold,
              color: '#0b0d12',
              fontFamily: FONTS.mono,
              fontWeight: 800,
              fontSize: vertical ? 24 : 20,
              letterSpacing: '0.06em',
            }}
          >
            YES, THIS IS A REAL DECKBUILDER.
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// ── Scene 2 (0:03–0:06 | 90 frames): 2 Crisp 1.5s Witness Beats (No Duplicate Gary!) ──
const WITNESSES = [
  {
    name: 'Meter Maid Brenda',
    caseTitle: 'The Parking Ticket Felony',
    quote: '“The curb was CLEARLY painted!”',
    image: 'assets/witness_brenda.jpg',
    accent: COLORS.stonewall,
  },
  {
    name: 'Crypto Bro Trevor',
    caseTitle: 'The Rug-Pulled Yacht',
    quote: '“Technically the alpaca is on the blockchain.”',
    image: 'assets/witness_trevor.jpg',
    accent: COLORS.chaos,
  },
] as const;

export function SceneWitnessStrip({ vertical }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const idx = frame >= 45 ? 1 : 0;
  const local = frame - idx * 45;
  const w = WITNESSES[idx]!;
  const pop = spring({ frame: local, fps, config: { damping: 14, stiffness: 280 } });
  const shake = shakeOffset(local, 0, 11);

  return (
    <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
      <CourtroomBg tint={w.accent} tintOpacity={0.16} durationFrames={30} />
      <AbsoluteFill
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: vertical ? 36 : 28,
          padding: vertical ? '140px 56px' : '40px 100px',
        }}
      >
        <div
          style={{
            fontFamily: FONTS.display,
            fontWeight: 900,
            fontSize: vertical ? 74 : 58,
            letterSpacing: '-0.02em',
            color: COLORS.textBright,
          }}
        >
          ABSURD <span style={{ color: w.accent }}>CASES.</span>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: vertical ? 'column' : 'row',
            alignItems: 'center',
            gap: vertical ? 34 : 60,
            transform: `scale(${interpolate(pop, [0, 1], [1.14, 1])})`,
          }}
        >
          <div
            style={{
              width: vertical ? 470 : 390,
              height: vertical ? 470 : 390,
              borderRadius: 22,
              overflow: 'hidden',
              border: `4px solid ${w.accent}`,
              boxShadow: `0 22px 54px rgba(0,0,0,0.72), 0 0 32px ${w.accent}45`,
            }}
          >
            <Img
              src={staticFile(w.image)}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </div>

          <div
            style={{
              maxWidth: vertical ? 820 : 680,
              textAlign: vertical ? 'center' : 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <span
              style={{
                fontFamily: FONTS.mono,
                fontSize: vertical ? 24 : 20,
                fontWeight: 700,
                color: w.accent,
                textTransform: 'uppercase',
                letterSpacing: '0.1em',
              }}
            >
              {w.caseTitle}
            </span>
            <div
              style={{
                fontFamily: FONTS.display,
                fontStyle: 'italic',
                fontWeight: 700,
                fontSize: vertical ? 62 : 58,
                lineHeight: 1.1,
                color: COLORS.textBright,
              }}
            >
              {w.quote}
            </div>
            <span
              style={{
                fontFamily: FONTS.sans,
                fontSize: vertical ? 28 : 24,
                fontWeight: 700,
                color: COLORS.textSoft,
              }}
            >
              — {w.name}
            </span>
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// ── Scene 3 (0:06–0:10 | 120 frames): 4 Public Defender Archetypes ──────────
const ARCH_SHOWCASE: Array<{
  archetype: TrailerArchetype;
  label: string;
  cardTitle: string;
  cost: number;
  role: string;
  rarity?: 'RARE' | 'UNCOMMON';
  image: string;
  effects: string[];
  accent: string;
}> = [
  {
    archetype: 'INVESTIGATOR',
    label: 'INVESTIGATOR',
    cardTitle: 'GOTCHA: Smoking Gun',
    cost: 2,
    role: 'PAYOFF',
    rarity: 'RARE',
    image: 'assets/card_investigator.jpg',
    effects: ['+16 Jury', '-12 Witness Poise', 'Spend all Evidence (+3/stack)'],
    accent: COLORS.gold,
  },
  {
    archetype: 'SHOWMAN',
    label: 'SHOWMAN',
    cardTitle: 'Grandstanding',
    cost: 1,
    role: 'ATTACK',
    image: 'assets/card_showman.jpg',
    effects: ['+10 Jury', '+20 Drama'],
    accent: COLORS.drama,
  },
  {
    archetype: 'STONEWALL',
    label: 'STONEWALL',
    cardTitle: 'Stonewall Stare',
    cost: 1,
    role: 'DEFENSE',
    rarity: 'RARE',
    image: 'assets/card_stonewall.jpg',
    effects: ['+7 Block', '-15 Drama', '+1× Block as Jury'],
    accent: COLORS.stonewall,
  },
  {
    archetype: 'CHAOS_GREMLIN',
    label: 'CHAOS GREMLIN',
    cardTitle: 'Cite Bird Law',
    cost: 1,
    role: 'SETUP',
    image: 'assets/card_chaos.jpg',
    effects: ['+20 Contempt', 'Draw 2', '+15 Drama'],
    accent: COLORS.chaos,
  },
];

export function SceneArchetypes({ vertical }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const idx = Math.min(3, Math.floor(frame / 30));
  const local = frame - idx * 30;
  const item = ARCH_SHOWCASE[idx]!;
  const pop = spring({ frame: local, fps, config: { damping: 12, stiffness: 260 } });
  const shake = shakeOffset(local, 0, 12);

  return (
    <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
      <CourtroomBg tint={item.accent} tintOpacity={0.22} durationFrames={30} />
      <AbsoluteFill
        style={{
          display: 'flex',
          flexDirection: vertical ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: vertical ? 44 : 88,
          padding: vertical ? '120px 56px' : '0 100px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: vertical ? 'center' : 'flex-start',
            textAlign: vertical ? 'center' : 'left',
            gap: 18,
          }}
        >
          <div
            style={{
              fontFamily: FONTS.display,
              fontWeight: 900,
              fontSize: vertical ? 72 : 76,
              lineHeight: 1.0,
              color: COLORS.textBright,
            }}
          >
            4 WAYS TO{' '}
            <span
              style={{
                textDecoration: 'line-through',
                textDecorationColor: COLORS.crimson,
                textDecorationThickness: 7,
                color: COLORS.textDim,
              }}
            >
              LOSE
            </span>
            <br />
            <span style={{ color: item.accent }}>WIN</span> COURT.
          </div>

          <div
            style={{
              display: 'inline-block',
              padding: '10px 22px',
              borderRadius: 999,
              border: `2px solid ${item.accent}`,
              background: `${item.accent}26`,
              color: item.accent,
              fontFamily: FONTS.mono,
              fontSize: vertical ? 30 : 26,
              fontWeight: 800,
              letterSpacing: '0.1em',
            }}
          >
            {item.label}
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
            {ARCH_SHOWCASE.map((a, i) => (
              <span
                key={a.label}
                style={{
                  width: i === idx ? 44 : 14,
                  height: 10,
                  borderRadius: 999,
                  background: i === idx ? a.accent : 'rgba(255,255,255,0.22)',
                }}
              />
            ))}
          </div>
        </div>

        <TrailerCard
          title={item.cardTitle}
          cost={item.cost}
          role={item.role}
          archetype={item.archetype}
          image={item.image}
          effects={item.effects}
          rarity={item.rarity}
          width={vertical ? 460 : 390}
          style={{
            transform: `scale(${interpolate(pop, [0, 1], [1.28, 1])}) rotate(${idx % 2 === 0 ? -3 : 3}deg)`,
          }}
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// ── Scene 4 (0:10–0:15 | 150 frames): GOTCHA! + Witness Cracked ─────────────
export function SceneGotcha({ vertical }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const hitFrame = 60;
  const crackFrame = 92;
  const isGotcha = frame >= hitFrame;
  const isCracked = frame >= crackFrame;
  const shake = isCracked
    ? shakeOffset(frame, crackFrame, 18)
    : isGotcha
      ? shakeOffset(frame, hitFrame, 15)
      : { x: 0, y: 0 };
  const flashOpacity = isGotcha
    ? interpolate(frame - hitFrame, [0, 8], [0.65, 0], { extrapolateRight: 'clamp' })
    : 0;
  const poiseWidth = isCracked
    ? 0
    : isGotcha
      ? 24
      : interpolate(frame, [0, 55], [100, 62], { extrapolateRight: 'clamp' });
  const gunPop = spring({ frame: Math.max(0, frame - hitFrame), fps, config: { damping: 11, stiffness: 260 } });

  return (
    <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
      <CourtroomBg tint={COLORS.gold} tintOpacity={isGotcha ? 0.28 : 0.1} durationFrames={150} />
      <AbsoluteFill
        style={{
          display: 'flex',
          flexDirection: vertical ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: vertical ? 42 : 76,
          padding: vertical ? '130px 56px' : '0 100px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 18,
          }}
        >
          <div style={{ position: 'relative' }}>
            <div
              style={{
                width: vertical ? 440 : 380,
                height: vertical ? 440 : 380,
                borderRadius: 24,
                overflow: 'hidden',
                border: `4px solid ${isCracked ? COLORS.crimson : COLORS.gold}`,
                filter: isCracked ? 'grayscale(0.6) contrast(1.15)' : 'none',
                boxShadow: '0 24px 60px rgba(0,0,0,0.75)',
              }}
            >
              <Img
                src={staticFile('assets/witness_sharp.jpg')}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </div>
            {isCracked && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <RubberStamp text="CRACKED!" color={COLORS.crimson} fontSize={48} rotate={-9} />
              </div>
            )}
          </div>

          <div
            style={{
              maxWidth: vertical ? 640 : 480,
              fontFamily: FONTS.mono,
              fontSize: vertical ? 24 : 20,
              fontWeight: 700,
              color: COLORS.textSoft,
              width: vertical ? 440 : 380,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginBottom: 8,
              }}
            >
              <span>DR. SHARP</span>
              <span>{Math.round(poiseWidth)}% POISE</span>
            </div>
            <div
              style={{
                height: 16,
                borderRadius: 999,
                background: 'rgba(255,255,255,0.14)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${poiseWidth}%`,
                  height: '100%',
                  background: isCracked ? COLORS.crimson : COLORS.gold,
                }}
              />
            </div>
          </div>

          <div
            style={{
              maxWidth: vertical ? 640 : 480,
              fontFamily: FONTS.display,
              fontStyle: 'italic',
              fontSize: vertical ? 36 : 30,
              textAlign: 'center',
              color: COLORS.textBright,
            }}
          >
            {isCracked
              ? '“Wait — where did you get that receipt?!”'
              : '“DNA doesn’t lie, darling. You do.”'}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 26,
          }}
        >
          <div
            style={{
              fontFamily: FONTS.display,
              fontWeight: 900,
              fontSize: vertical ? 72 : 66,
              color: COLORS.textBright,
              textAlign: 'center',
            }}
          >
            {isGotcha ? (
              <span style={{ color: COLORS.goldBright }}>GOTCHA!</span>
            ) : (
              'STACK EVIDENCE.'
            )}
          </div>

          {!isGotcha ? (
            <div style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
              <TrailerCard
                title="Exhibit A"
                cost={1}
                role="SETUP"
                archetype="INVESTIGATOR"
                image="assets/card_investigator.jpg"
                effects={['+2 Evidence', '+3 Jury']}
                width={vertical ? 300 : 280}
                imageStyle={{ objectPosition: 'left top', transform: 'scale(1.18)' }}
                style={{ transform: 'rotate(-6deg)' }}
              />
              <TrailerCard
                title="Cross-Ref"
                cost={0}
                role="SETUP"
                archetype="INVESTIGATOR"
                image="assets/card_investigator.jpg"
                effects={['+1 Evidence', 'Draw 1']}
                width={vertical ? 300 : 280}
                imageStyle={{
                  objectPosition: 'right bottom',
                  transform: 'scale(1.22)',
                  filter: 'hue-rotate(-14deg) contrast(1.1)',
                }}
                style={{ transform: 'rotate(5deg)' }}
              />
            </div>
          ) : (
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <TrailerCard
                title="GOTCHA: Smoking Gun"
                cost={2}
                role="PAYOFF"
                rarity="RARE"
                archetype="INVESTIGATOR"
                image="assets/card_investigator.jpg"
                effects={['+25 Jury (3× Ev!)', '-12 Witness Poise']}
                width={vertical ? 450 : 380}
                style={{
                  transform: `scale(${interpolate(gunPop, [0, 1], [1.35, 1])}) rotate(2deg)`,
                }}
              />
              <RubberStamp
                text="+25 JURY"
                color={COLORS.goldBright}
                delayFrames={hitFrame + 8}
                fontSize={44}
                rotate={-8}
                style={{ position: 'absolute', bottom: -26, right: -24 }}
              />
            </div>
          )}
        </div>
      </AbsoluteFill>

      {flashOpacity > 0 && (
        <AbsoluteFill style={{ backgroundColor: COLORS.gold, opacity: flashOpacity }} />
      )}
    </AbsoluteFill>
  );
}

// ── Scene 5 (0:15–0:19 | 120 frames): TOTAL CIRCUS + Breaking News ──────────
export function SceneCircus({ vertical }: SceneProps) {
  const frame = useCurrentFrame();
  const hitFrame = 60;
  const newsFrame = 84;
  const isCircus = frame >= hitFrame;
  const dramaVal = isCircus
    ? 100
    : Math.min(100, Math.round(interpolate(frame, [0, hitFrame], [35, 100])));
  const shake = isCircus ? shakeOffset(frame, hitFrame, 18) : { x: 0, y: 0 };
  const paparazzi =
    frame >= newsFrame && frame < newsFrame + 5
      ? interpolate(frame - newsFrame, [0, 4], [0.75, 0])
      : 0;

  return (
    <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
      <CourtroomBg tint={COLORS.drama} tintOpacity={isCircus ? 0.34 : 0.14} durationFrames={120} />
      <AbsoluteFill
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: vertical ? 40 : 30,
          padding: vertical ? '180px 56px 120px' : '148px 100px 40px',
        }}
      >
        <div
          style={{
            fontFamily: FONTS.display,
            fontWeight: 900,
            fontSize: vertical ? 72 : 68,
            color: COLORS.textBright,
            textAlign: 'center',
          }}
        >
          {isCircus ? (
            <span style={{ color: COLORS.drama }}>TOTAL CIRCUS!</span>
          ) : (
            'PUSH DRAMA TO 100.'
          )}
        </div>

        {/* Drama Meter */}
        <div style={{ width: vertical ? 820 : 940 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontFamily: FONTS.mono,
              fontSize: vertical ? 28 : 24,
              fontWeight: 800,
              color: isCircus ? '#ff9c70' : COLORS.goldBright,
              marginBottom: 10,
            }}
          >
            <span>COURTROOM DRAMA</span>
            <span>{dramaVal} / 100</span>
          </div>
          <div
            style={{
              height: 30,
              borderRadius: 999,
              background: 'rgba(255,255,255,0.14)',
              overflow: 'hidden',
              border: `2px solid ${isCircus ? COLORS.drama : 'rgba(255,255,255,0.22)'}`,
            }}
          >
            <div
              style={{
                width: `${dramaVal}%`,
                height: '100%',
                background: isCircus
                  ? `linear-gradient(90deg, ${COLORS.gold}, ${COLORS.drama}, ${COLORS.crimson})`
                  : `linear-gradient(90deg, ${COLORS.gold}, ${COLORS.drama})`,
              }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: vertical ? 20 : 34, alignItems: 'center' }}>
          <TrailerCard
            title="Objection: Vibes"
            cost={0}
            role="SETUP"
            archetype="SHOWMAN"
            image="assets/card_showman.jpg"
            effects={['+12 Drama', '+5 Block']}
            width={vertical ? 300 : 280}
            imageStyle={{ objectPosition: 'left center', transform: 'scale(1.22)' }}
            style={{ transform: 'rotate(-5deg)' }}
          />
          <TrailerCard
            title="Closing Fireworks"
            cost={2}
            role="PAYOFF"
            rarity="RARE"
            archetype="SHOWMAN"
            image="assets/card_showman.jpg"
            effects={['+19 Jury', '+12 at CIRCUS']}
            width={vertical ? 320 : 300}
            imageStyle={{
              objectPosition: 'right top',
              transform: 'scale(1.28)',
              filter: 'saturate(1.3) hue-rotate(-16deg)',
            }}
            style={{ transform: 'rotate(4deg)' }}
          />
        </div>

        {isCircus && (
          <RubberStamp
            text="±50% JURY & SWEAT!"
            color={COLORS.drama}
            delayFrames={hitFrame}
            fontSize={vertical ? 40 : 42}
            rotate={-3}
          />
        )}
      </AbsoluteFill>

      {/* Tilted Breaking News Broadsheet Strip — clears TOTAL CIRCUS! & 9:16 right safe zone */}
      {frame >= newsFrame && (
        <div
          style={{
            position: 'absolute',
            left: vertical ? 16 : -40,
            right: vertical ? 140 : -40,
            top: vertical ? '10%' : '4%',
            padding: vertical ? '14px 20px' : '16px 60px',
            background: '#f3ead7',
            color: '#191612',
            borderTop: '5px solid #e63946',
            borderBottom: '5px solid #191612',
            transform: vertical ? 'rotate(-1.6deg)' : 'rotate(-1.8deg)',
            boxShadow: '0 22px 50px rgba(0,0,0,0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexWrap: 'wrap',
            gap: vertical ? 10 : 24,
            fontFamily: FONTS.mono,
            borderRadius: vertical ? 6 : 0,
          }}
        >
          <span
            style={{
              padding: '4px 10px',
              background: '#e63946',
              color: '#fff',
              fontWeight: 800,
              fontSize: vertical ? 18 : 22,
              letterSpacing: '0.1em',
            }}
          >
            BREAKING NEWS
          </span>
          <span
            style={{
              fontFamily: FONTS.display,
              fontWeight: 900,
              fontSize: vertical ? 28 : 36,
            }}
          >
            &ldquo;Caught Eating Taco in Court!&rdquo;
          </span>
        </div>
      )}

      {paparazzi > 0 && (
        <AbsoluteFill style={{ backgroundColor: '#ffffff', opacity: paparazzi }} />
      )}
    </AbsoluteFill>
  );
}

// ── Scene 6 (0:19–0:23 | 120 frames): Sanctioned -> Burn the Docket -> Twists
const TWISTS = ['GAG ORDER!', 'JURY WALKOUT!', 'HOSTILE BENCH!'] as const;

export function SceneSanction({ vertical }: SceneProps) {
  const frame = useCurrentFrame();
  const isWeaponize = frame >= 48;
  const twistIdx = frame >= 72 ? Math.min(2, Math.floor((frame - 72) / 16)) : -1;
  const shake =
    twistIdx >= 0
      ? shakeOffset(frame, 72 + twistIdx * 16, 15)
      : shakeOffset(frame, 4, 20);

  return (
    <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
      <CourtroomBg tint={COLORS.crimson} tintOpacity={0.28} durationFrames={120} />
      <AbsoluteFill
        style={{
          display: 'flex',
          flexDirection: vertical ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: vertical ? 44 : 80,
          padding: vertical ? '140px 56px' : '0 100px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: vertical ? 'center' : 'flex-start',
            textAlign: vertical ? 'center' : 'left',
            gap: 20,
          }}
        >
          <div
            style={{
              fontFamily: FONTS.display,
              fontWeight: 900,
              fontSize: vertical ? 78 : 76,
              lineHeight: 0.98,
              color: COLORS.textBright,
            }}
          >
            {isWeaponize ? (
              <>
                <span style={{ color: COLORS.chaos }}>WEAPONIZE</span>
                <br />
                IT.
              </>
            ) : (
              <>
                GET
                <br />
                <span style={{ color: COLORS.crimson }}>SANCTIONED.</span>
              </>
            )}
          </div>

          <RubberStamp
            text={isWeaponize ? 'BURN THE DOCKET' : 'SANCTIONED #1'}
            color={isWeaponize ? COLORS.chaos : COLORS.crimson}
            delayFrames={isWeaponize ? 48 : 4}
            fontSize={vertical ? 42 : 40}
            rotate={-5}
          />
        </div>

        <TrailerCard
          title={isWeaponize ? 'Burn the Docket' : 'Contempt Fine'}
          cost={isWeaponize ? 2 : 1}
          role={isWeaponize ? 'PAYOFF' : 'CURSE'}
          rarity={isWeaponize ? 'RARE' : undefined}
          archetype={isWeaponize ? 'CHAOS_GREMLIN' : 'SANCTION'}
          image={isWeaponize ? 'assets/card_chaos.jpg' : 'assets/card_sanction.jpg'}
          imageStyle={
            isWeaponize
              ? {
                  objectPosition: 'right top',
                  transform: 'scale(1.24)',
                  filter: 'contrast(1.18) saturate(1.28) hue-rotate(18deg)',
                }
              : undefined
          }
          effects={
            isWeaponize
              ? ['+12 Jury', '+50 Contempt', 'Refund 2E if Sanctioned']
              : ['Exhaust', '+2 Sweat', 'Unplayed: +3 Sweat']
          }
          width={vertical ? 440 : 380}
          style={{ transform: isWeaponize ? 'rotate(4deg)' : 'rotate(-4deg)' }}
        />
      </AbsoluteFill>

      {twistIdx >= 0 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            paddingBottom: vertical ? 390 : 68,
            paddingLeft: vertical ? 48 : 0,
            paddingRight: vertical ? 156 : 0,
          }}
        >
          <div
            style={{
              padding: vertical ? '12px 22px' : '12px 28px',
              maxWidth: vertical ? 780 : undefined,
              textAlign: 'center',
              background: COLORS.crimson,
              color: '#fff',
              fontFamily: FONTS.mono,
              fontWeight: 900,
              fontSize: vertical ? 34 : 40,
              letterSpacing: '0.08em',
              borderRadius: 8,
              border: '3px solid #fff',
              boxShadow: '0 16px 40px rgba(0,0,0,0.8)',
              transform: `rotate(${twistIdx % 2 === 0 ? -2 : 2}deg)`,
            }}
          >
            BOSS TWIST: {TWISTS[twistIdx]}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
}

// ── Scene 7 (0:23–0:26 | 90 frames): Roguelike Loop — Staggered 2×2 on 9:16 ─
const LOOP_STATS = [
  { num: '36', label: 'CARDS', color: COLORS.goldBright, delay: 4 },
  { num: '20', label: 'STASH', color: COLORS.verdict, delay: 14 },
  { num: '5', label: 'TRIALS', color: COLORS.stonewall, delay: 24 },
  { num: '2×', label: 'SUPREME TWISTS', color: COLORS.crimson, delay: 34 },
] as const;

export function SceneLoop({ vertical }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <AbsoluteFill>
      <CourtroomBg tint={COLORS.gold} tintOpacity={0.14} durationFrames={90} />
      <AbsoluteFill
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: vertical ? 42 : 34,
          padding: vertical ? '160px 150px 330px 60px' : '40px 100px',
        }}
      >
        <div
          style={{
            display: vertical ? 'grid' : 'flex',
            gridTemplateColumns: vertical ? '1fr 1fr' : undefined,
            width: vertical ? '100%' : undefined,
            justifyContent: 'center',
            gap: vertical ? 20 : 28,
          }}
        >
          {LOOP_STATS.map((stat) => {
            const p = spring({
              frame: Math.max(0, frame - stat.delay),
              fps,
              config: { damping: 12, stiffness: 280 },
            });
            const vis = frame >= stat.delay ? 1 : 0;
            return (
              <div
                key={stat.label}
                style={{
                  padding: vertical ? '18px 20px' : '18px 30px',
                  borderRadius: 14,
                  background: 'rgba(19,22,31,0.92)',
                  border: `2px solid ${stat.color}90`,
                  textAlign: 'center',
                  minWidth: vertical ? 0 : 210,
                  opacity: vis,
                  transform: `scale(${interpolate(p, [0, 1], [1.22, 1])})`,
                }}
              >
                <div
                  style={{
                    fontFamily: FONTS.display,
                    fontWeight: 900,
                    fontSize: vertical ? 64 : 54,
                    color: stat.color,
                    lineHeight: 1,
                  }}
                >
                  {stat.num}
                </div>
                <div
                  style={{
                    marginTop: 8,
                    fontFamily: FONTS.mono,
                    fontSize: vertical ? 22 : 18,
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    color: COLORS.textBright,
                  }}
                >
                  {stat.label}
                </div>
              </div>
            );
          })}
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: vertical ? 'column' : 'row',
            alignItems: 'center',
            gap: vertical ? 28 : 48,
          }}
        >
          <div
            style={{
              width: vertical ? 320 : 280,
              height: vertical ? 320 : 280,
              borderRadius: 20,
              overflow: 'hidden',
              border: `3px solid ${COLORS.crimson}`,
              boxShadow: '0 20px 50px rgba(0,0,0,0.75)',
            }}
          >
            <Img
              src={staticFile('assets/witness_vance.jpg')}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </div>

          <div
            style={{
              maxWidth: vertical ? 760 : 620,
              textAlign: vertical ? 'center' : 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <span
              style={{
                fontFamily: FONTS.mono,
                fontSize: 20,
                fontWeight: 800,
                color: COLORS.crimson,
                letterSpacing: '0.1em',
              }}
            >
              FINAL BOSS · CHIEF INSPECTOR VANCE
            </span>
            <div
              style={{
                fontFamily: FONTS.display,
                fontStyle: 'italic',
                fontWeight: 700,
                fontSize: vertical ? 50 : 48,
                color: COLORS.textBright,
                lineHeight: 1.1,
              }}
            >
              &ldquo;Your case is paper-thin, counselor.&rdquo;
            </div>
            <div
              style={{
                display: 'inline-flex',
                alignSelf: vertical ? 'center' : 'flex-start',
                gap: 10,
                alignItems: 'center',
                padding: '8px 16px',
                borderRadius: 8,
                background: 'rgba(232,170,36,0.14)',
                border: '1px dashed rgba(232,170,36,0.65)',
                color: COLORS.goldBright,
                fontFamily: FONTS.mono,
                fontSize: vertical ? 24 : 20,
                fontWeight: 700,
              }}
            >
              <span>?</span>
              <span>The Haunted Vending Machine · 50 / 50</span>
            </div>
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// ── Scene 8 (0:26–0:30 | 120 frames): End Card — MISTRIAL DEAL ──────────────
export function SceneEndCard({ vertical }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fan = spring({ frame, fps, config: { damping: 14, stiffness: 200 } });
  const shake = shakeOffset(frame, 103, 18); // Final gavel bang at 29.45s!

  return (
    <AbsoluteFill style={{ transform: `translate(${shake.x}px, ${shake.y}px)` }}>
      <CourtroomBg tint={COLORS.gold} tintOpacity={0.18} durationFrames={120} />

      {/* Fan of 4 archetype art cards behind lockup */}
      <AbsoluteFill
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: 0.34,
        }}
      >
        {[
          { img: 'assets/card_investigator.jpg', rot: -18, x: -340, color: COLORS.gold },
          { img: 'assets/card_showman.jpg', rot: -6, x: -120, color: COLORS.drama },
          { img: 'assets/card_stonewall.jpg', rot: 6, x: 120, color: COLORS.stonewall },
          { img: 'assets/card_chaos.jpg', rot: 18, x: 340, color: COLORS.chaos },
        ].map((c) => (
          <div
            key={c.img}
            style={{
              position: 'absolute',
              width: vertical ? 290 : 320,
              aspectRatio: '4 / 3',
              borderRadius: 14,
              overflow: 'hidden',
              border: `3px solid ${c.color}`,
              transform: `translateX(${c.x * fan * (vertical ? 0.55 : 1)}px) translateY(${vertical ? 340 : 190}px) rotate(${c.rot * fan}deg)`,
              boxShadow: '0 22px 50px rgba(0,0,0,0.8)',
            }}
          >
            <Img
              src={staticFile(c.img)}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </div>
        ))}
      </AbsoluteFill>

      <AbsoluteFill
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: vertical ? 28 : 22,
          padding: vertical ? '140px 56px' : '0 80px',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontFamily: FONTS.display,
            fontWeight: 900,
            fontSize: vertical ? 124 : 138,
            lineHeight: 0.9,
            letterSpacing: '-0.03em',
            color: COLORS.textBright,
            textShadow: '0 14px 42px rgba(0,0,0,0.85)',
          }}
        >
          MISTRIAL
          <br />
          <span style={{ color: COLORS.crimson }}>DEAL</span>
        </div>

        <p
          style={{
            margin: 0,
            fontFamily: FONTS.display,
            fontStyle: 'italic',
            fontWeight: 600,
            fontSize: vertical ? 44 : 40,
            color: COLORS.goldBright,
          }}
        >
          You didn&rsquo;t pass the Bar. Build a deck anyway.
        </p>

        <div
          style={{
            marginTop: 10,
            padding: '16px 36px',
            borderRadius: 12,
            background: COLORS.crimson,
            color: '#ffffff',
            fontFamily: FONTS.mono,
            fontWeight: 800,
            fontSize: vertical ? 30 : 26,
            letterSpacing: '0.1em',
            boxShadow: '0 14px 36px rgba(230,57,70,0.45)',
          }}
        >
          PLAY FREE IN BROWSER
        </div>

        <div style={{ marginTop: 10 }}>
          <RubberStamp
            text="VERDICT: PLAY NOW"
            color={COLORS.verdict}
            delayFrames={34}
            fontSize={vertical ? 34 : 30}
            rotate={-4}
          />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
