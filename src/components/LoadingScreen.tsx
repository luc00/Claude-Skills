import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  DEFAULT_TIMELINE,
  LoadingStage,
  buildPuzzleGrid,
  getStageAtTime,
} from '../utils/puzzleLayout';

interface LoadingScreenProps {
  onComplete: () => void;
}

const CLAUDE_3D_LOGO_SRC = `${import.meta.env.BASE_URL}assets/aistudio/claude-3d-logo-free-png_8dd66c32.webp`;
const SKILLS_FONT_FAMILY =
  "'Barlow Condensed', 'Oswald', 'Arial Narrow', Impact, sans-serif";

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ onComplete }) => {
  const [stage, setStage] = useState<LoadingStage>('building');
  const [impactFlash, setImpactFlash] = useState(false);
  const [isCompact, setIsCompact] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const grid = useMemo(() => buildPuzzleGrid(), []);
  const timeline = DEFAULT_TIMELINE;

  useEffect(() => {
    const handleResize = () => setIsCompact(window.innerWidth < 640);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const finishImmediately = useCallback(() => {
    setStage('done');
    onCompleteRef.current();
  }, []);

  // Master deterministic stage scheduler (runs strictly once on mount)
  useEffect(() => {
    const startTime = performance.now();
    let flashTimer: number | undefined;
    let clearFlashTimer: number | undefined;
    let tickTimer: number | undefined;

    const tick = () => {
      const elapsed = performance.now() - startTime;
      const state = getStageAtTime(elapsed, timeline);
      setStage(state.stage);
      if (state.stage === 'done') {
        onCompleteRef.current();
        return;
      }
      tickTimer = window.setTimeout(tick, 32);
    };

    tickTimer = window.setTimeout(tick, 32);

    // Subtle warm seam gleam right as the SKILLS piece locks into the cavity
    flashTimer = window.setTimeout(() => {
      setImpactFlash(true);
      clearFlashTimer = window.setTimeout(() => setImpactFlash(false), 540);
    }, timeline.skillsSnapStart + 360);

    return () => {
      if (tickTimer) window.clearTimeout(tickTimer);
      if (flashTimer) window.clearTimeout(flashTimer);
      if (clearFlashTimer) window.clearTimeout(clearFlashTimer);
    };
  }, [timeline]);

  // Allow skipping with Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finishImmediately();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [finishImmediately]);

  // Lock body scroll while loading overlay covers the screen
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  if (stage === 'done') return null;

  const showSkillsPiece =
    stage === 'skills-snap' ||
    stage === 'arrow' ||
    stage === 'claude-logo' ||
    stage === 'exiting';
  const showArrowStage = stage === 'arrow';
  const showClaudeAlone = stage === 'claude-logo' || stage === 'exiting';
  const isExiting = stage === 'exiting';

  const snapCenterX = grid.centerPiece.cx;
  const snapCenterY = grid.centerPiece.cy;

  // Puzzle container layout transforms synced to stage.
  // During `arrow`, the puzzle frames into an exact 16:10 card on the left so the
  // entire "SKILLS" piece remains crisp and uncropped on both desktop and mobile.
  const puzzleTransformStyle: React.CSSProperties =
    stage === 'arrow'
      ? {
          left: isCompact ? '25vw' : '26vw',
          top: '50%',
          width: isCompact ? '43vw' : '42vw',
          height: isCompact ? '26.875vw' : '26.25vw',
          transform: 'translate(-50%, -50%)',
          opacity: 1,
          borderRadius: isCompact ? '10px' : '18px',
          boxShadow:
            '0 28px 72px rgba(0, 0, 0, 0.92), 0 0 0 1px rgba(217, 119, 87, 0.34)',
          transition:
            'left 720ms cubic-bezier(0.22, 1, 0.36, 1), width 720ms cubic-bezier(0.22, 1, 0.36, 1), height 720ms cubic-bezier(0.22, 1, 0.36, 1), transform 720ms cubic-bezier(0.22, 1, 0.36, 1), opacity 500ms ease, border-radius 650ms ease, box-shadow 500ms ease',
        }
      : stage === 'claude-logo' || stage === 'exiting'
        ? {
            left: isCompact ? '-30vw' : '-28vw',
            top: '50%',
            width: isCompact ? '43vw' : '42vw',
            height: isCompact ? '26.875vw' : '26.25vw',
            transform: 'translate(-50%, -50%) scale(0.9)',
            opacity: 0,
            borderRadius: isCompact ? '10px' : '18px',
            boxShadow: 'none',
            transition:
              'left 620ms cubic-bezier(0.4, 0, 0.2, 1), transform 620ms cubic-bezier(0.4, 0, 0.2, 1), opacity 460ms ease',
          }
        : {
            left: '50%',
            top: '50%',
            width: '100vw',
            height: '100vh',
            transform: 'translate(-50%, -50%)',
            opacity: 1,
            borderRadius: '0px',
            boxShadow: 'none',
            transition: 'transform 450ms ease-out, opacity 350ms ease',
          };

  // Claude 3D logo enters on the RIGHT during `arrow`, then glides ALONE to exact center on pure BLACK
  const claudeStageStyle: React.CSSProperties = showArrowStage
    ? {
        left: isCompact ? '79vw' : '82vw',
        top: '50%',
        transform: 'translate(-50%, -50%) scale(1)',
        opacity: 1,
        transition:
          'left 680ms cubic-bezier(0.22, 1, 0.36, 1) 200ms, transform 680ms cubic-bezier(0.22, 1, 0.36, 1) 200ms, opacity 460ms ease 200ms',
      }
    : showClaudeAlone
      ? {
          left: '50vw',
          top: '50%',
          transform: isExiting
            ? 'translate(-50%, -50%) scale(1.06)'
            : 'translate(-50%, -50%) scale(1)',
          opacity: isExiting ? 0 : 1,
          transition:
            'left 720ms cubic-bezier(0.22, 1, 0.36, 1), transform 720ms cubic-bezier(0.22, 1, 0.36, 1), opacity 520ms ease',
        }
      : {
          left: '96vw',
          top: '50%',
          transform: 'translate(-50%, -50%) scale(0.6)',
          opacity: 0,
          transition: 'opacity 200ms ease',
        };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Schermata di caricamento Claude Skills Architect"
      data-testid="loading-screen"
      data-stage={stage}
      className={`fixed inset-0 z-[100] bg-black overflow-hidden flex items-center justify-center select-none transition-opacity duration-[580ms] ease-in-out ${
        isExiting ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Pure matte black backdrop */}
      <div className="absolute inset-0 bg-black pointer-events-none" />

      {/* STAGE 1 & 2: Full-screen interlocking matte black puzzle + central terracotta SKILLS piece */}
      <div
        data-testid="puzzle-stage"
        className="absolute flex items-center justify-center overflow-hidden will-change-transform"
        style={puzzleTransformStyle}
      >
        <svg
          viewBox={`0 0 ${grid.viewBoxWidth} ${grid.viewBoxHeight}`}
          preserveAspectRatio={isCompact && !showArrowStage ? 'xMidYMid meet' : 'xMidYMid slice'}
          className={`w-full h-full block ${
            impactFlash && stage === 'skills-snap' ? 'puzzle-impact-shake' : ''
          }`}
          aria-hidden="true"
        >
          <defs>
            {/* Studio lighting across the matte dark charcoal puzzle pieces */}
            <linearGradient id="matteCharcoalBase" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#2A2826" />
              <stop offset="48%" stopColor="#1F1D1B" />
              <stop offset="100%" stopColor="#141312" />
            </linearGradient>

            <linearGradient id="matteCharcoalWarm" x1="15%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="#262422" />
              <stop offset="55%" stopColor="#1C1A19" />
              <stop offset="100%" stopColor="#121110" />
            </linearGradient>

            <linearGradient id="matteCharcoalDeep" x1="0%" y1="10%" x2="100%" y2="90%">
              <stop offset="0%" stopColor="#22201E" />
              <stop offset="55%" stopColor="#181715" />
              <stop offset="100%" stopColor="#100F0E" />
            </linearGradient>

            {/* Inner dark terracotta cavity floor visible before SKILLS piece locks in */}
            <radialGradient id="cavityFloor" cx="50%" cy="50%" r="60%">
              <stop offset="0%" stopColor="#3B1D14" />
              <stop offset="65%" stopColor="#1B0E0A" />
              <stop offset="100%" stopColor="#090706" />
            </radialGradient>

            {/* Terracotta SKILLS piece matching the reference photo's exact warmth */}
            <radialGradient id="skillsTerracotta" cx="44%" cy="38%" r="68%">
              <stop offset="0%" stopColor="#DF7C57" />
              <stop offset="48%" stopColor="#CE6844" />
              <stop offset="100%" stopColor="#A94B2B" />
            </radialGradient>

            {/* Extruded cream-white text sheen matching the reference photo */}
            <linearGradient id="skillsTextFace" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FAF7F0" />
              <stop offset="60%" stopColor="#EFE9DD" />
              <stop offset="100%" stopColor="#DDD5C6" />
            </linearGradient>

            {/* Soft vignette framing the full puzzle */}
            <radialGradient id="outerVignette" cx="50%" cy="50%" r="72%">
              <stop offset="55%" stopColor="rgba(0,0,0,0)" />
              <stop offset="100%" stopColor="rgba(0,0,0,0.48)" />
            </radialGradient>

            <clipPath id="cavityClip">
              <path d={grid.cavityPath} />
            </clipPath>
          </defs>

          {/* Deep matte background */}
          <rect
            x="-120"
            y="-120"
            width={grid.viewBoxWidth + 240}
            height={grid.viewBoxHeight + 240}
            fill="#0A0908"
          />

          {/* Recessed central slot waiting for the SKILLS piece */}
          <path d={grid.cavityPath} fill="url(#cavityFloor)" />
          <g clipPath="url(#cavityClip)" opacity={showSkillsPiece ? 0 : 0.9}>
            <path
              d={grid.cavityPath}
              fill="none"
              stroke="#000000"
              strokeWidth="36"
              opacity="0.7"
            />
            <path
              d={grid.cavityPath}
              fill="none"
              stroke="#C96845"
              strokeWidth="6"
              opacity="0.24"
            />
          </g>

          {/* 12 Outer Matte Charcoal Jigsaw Pieces — building one by one */}
          {grid.outerPieces.map((piece) => {
            const fillId =
              piece.shadeVariant < 0.35
                ? 'url(#matteCharcoalBase)'
                : piece.shadeVariant < 0.68
                  ? 'url(#matteCharcoalWarm)'
                  : 'url(#matteCharcoalDeep)';

            const pieceVars = {
              transformOrigin: `${piece.cx}px ${piece.cy}px`,
              '--enter-x': `${piece.entryOffset.x}px`,
              '--enter-y': `${piece.entryOffset.y}px`,
              '--enter-rot': `${piece.entryRotate}deg`,
              '--enter-delay': `${piece.delayMs}ms`,
            } as React.CSSProperties;

            return (
              <g
                key={piece.id}
                className="puzzle-piece-enter"
                style={pieceVars}
              >
                {/* Thick underside crevice shadow for 3D tactile depth */}
                <path
                  d={piece.path}
                  fill="#070606"
                  transform="translate(0, 6)"
                  opacity="0.88"
                />

                {/* Piece matte charcoal body */}
                <path
                  d={piece.path}
                  fill={fillId}
                  stroke="#090807"
                  strokeWidth="4.2"
                  strokeLinejoin="round"
                />

                {/* Crisp inner studio bevel rim highlight */}
                <path
                  d={piece.path}
                  fill="none"
                  stroke="rgba(255, 248, 238, 0.09)"
                  strokeWidth="1.6"
                  transform="translate(1.5, 1.5)"
                  strokeLinejoin="round"
                />
              </g>
            );
          })}

          {/* Subtle cavity inner shadow border so the hole looks cut out cleanly */}
          <path
            d={grid.cavityPath}
            fill="none"
            stroke="#060504"
            strokeWidth="10"
            opacity="0.72"
            strokeLinejoin="round"
          />

          {/* Central Large Terracotta "SKILLS" Puzzle Piece — snaps tightly into the center */}
          {showSkillsPiece && (
            <g
              data-testid="skills-center-piece"
              className="skills-piece-snap"
              style={{
                transformOrigin: `${snapCenterX}px ${snapCenterY}px`,
              }}
            >
              {/* Floating drop shadow silhouette during snap-in */}
              <path
                d={grid.centerPiece.path}
                fill="#000000"
                transform="translate(0, 12)"
                opacity="0.52"
              />

              {/* Recessed terracotta side thickness */}
              <path
                d={grid.centerPiece.path}
                fill="#7D331B"
                transform="translate(0, 6)"
              />

              {/* Main terracotta surface */}
              <path
                d={grid.centerPiece.path}
                fill="url(#skillsTerracotta)"
                stroke="#0B0908"
                strokeWidth="4"
                strokeLinejoin="round"
              />

              {/* Inner bevel top-left warm highlight */}
              <path
                d={grid.centerPiece.path}
                fill="none"
                stroke="rgba(255, 226, 210, 0.36)"
                strokeWidth="2.4"
                transform="translate(1.5, 1.5)"
                strokeLinejoin="round"
              />

              {/* Crisp dark seam shadow hugging the outer teeth inside the hole */}
              <path
                d={grid.centerPiece.path}
                fill="none"
                stroke="rgba(18, 9, 6, 0.45)"
                strokeWidth="6"
                strokeLinejoin="round"
              />

              {/* 3D Extruded "SKILLS" Lettering — matching reference photo */}
              <g aria-label="SKILLS">
                {/* Deep warm cast shadow on the terracotta surface */}
                <text
                  x={snapCenterX + 9}
                  y={snapCenterY + 15}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="rgba(42, 14, 5, 0.54)"
                  fontFamily={SKILLS_FONT_FAMILY}
                  fontWeight="800"
                  fontSize="274"
                  letterSpacing="18"
                >
                  SKILLS
                </text>

                {/* Extruded cream-stone letter side walls for solid 3D thickness */}
                {[6, 5, 4, 3, 2, 1].map((layer) => (
                  <text
                    key={layer}
                    x={snapCenterX + layer * 0.9}
                    y={snapCenterY + layer * 1.15}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#B9B0A0"
                    fontFamily={SKILLS_FONT_FAMILY}
                    fontWeight="800"
                    fontSize="274"
                    letterSpacing="18"
                  >
                    SKILLS
                  </text>
                ))}

                {/* Crisp cream-white top face */}
                <text
                  x={snapCenterX}
                  y={snapCenterY}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="url(#skillsTextFace)"
                  stroke="#FAF6EE"
                  strokeWidth="1.2"
                  fontFamily={SKILLS_FONT_FAMILY}
                  fontWeight="800"
                  fontSize="274"
                  letterSpacing="18"
                >
                  SKILLS
                </text>
              </g>

              {/* Subtle warm terracotta gleam right on lock-in impact */}
              {impactFlash && (
                <path
                  d={grid.centerPiece.path}
                  fill="none"
                  stroke="#FFD4BE"
                  strokeWidth="6"
                  strokeLinejoin="round"
                  className="seam-gleam"
                />
              )}
            </g>
          )}

          {/* Soft vignette over full puzzle for realistic studio depth */}
          <rect
            x="0"
            y="0"
            width={grid.viewBoxWidth}
            height={grid.viewBoxHeight}
            fill="url(#outerVignette)"
            pointerEvents="none"
          />
        </svg>
      </div>

      {/* STAGE 3: Sleek Animated Arrow pointing RIGHT toward the 3D Claude Logo */}
      {showArrowStage && (
        <div
          data-testid="transition-arrow"
          className="fixed top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none flex items-center justify-center"
          style={{ left: isCompact ? '56.5vw' : '59.5vw' }}
        >
          <svg
            viewBox="0 0 240 80"
            className="w-[15vw] min-w-[52px] max-w-[220px] h-auto overflow-visible arrow-glide-right"
            fill="none"
          >
            <defs>
              {/* userSpaceOnUse is required because a strictly horizontal line has 0 height in objectBoundingBox */}
              <linearGradient
                id="arrowWarmGrad"
                gradientUnits="userSpaceOnUse"
                x1="12"
                y1="40"
                x2="216"
                y2="40"
              >
                <stop offset="0%" stopColor="rgba(217, 119, 87, 0.35)" />
                <stop offset="42%" stopColor="#D97757" />
                <stop offset="100%" stopColor="#FAF6EE" />
              </linearGradient>
            </defs>

            {/* Soft warm terracotta glow line directly underneath the shaft */}
            <path
              d="M 14 40 L 208 40"
              stroke="rgba(217, 119, 87, 0.42)"
              strokeWidth="16"
              strokeLinecap="round"
              className="arrow-shaft-draw blur-[4px]"
            />

            {/* Crisp arrow shaft drawing cleanly left -> right */}
            <path
              d="M 14 40 L 210 40"
              stroke="url(#arrowWarmGrad)"
              strokeWidth="8.5"
              strokeLinecap="round"
              className="arrow-shaft-draw"
            />

            {/* Crisp arrow head drawing cleanly at the right tip pointing at the Claude 3D sphere */}
            <path
              d="M 172 10 L 216 40 L 172 70"
              stroke="#FAF6EE"
              strokeWidth="8.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="arrow-head-draw"
            />
          </svg>
        </div>
      )}

      {/* STAGE 3 & 4: Claude 3D Logo — enters on the RIGHT, then glides ALONE to center on pure BLACK */}
      <div
        data-testid="claude-logo-stage"
        className="fixed z-30 pointer-events-none flex items-center justify-center will-change-transform"
        style={claudeStageStyle}
      >
        <div className="relative flex items-center justify-center w-[25vw] h-[25vw] max-w-[288px] max-h-[288px] sm:w-48 sm:h-48 md:w-56 md:h-56 lg:w-72 lg:h-72">
          {/* Very subtle restrained terracotta ambient aura behind the white 3D sphere on black */}
          <div
            aria-hidden="true"
            className={`absolute inset-0 rounded-full bg-[#D97757] blur-3xl pointer-events-none transition-opacity duration-700 ${
              showClaudeAlone ? 'opacity-20' : showArrowStage ? 'opacity-12' : 'opacity-0'
            }`}
          />

          {/* Official 3D Claude logo (no text, no badge, pure sphere on pure black) */}
          <img
            src={CLAUDE_3D_LOGO_SRC}
            alt="Logo 3D Claude AI"
            draggable={false}
            className={`relative w-full h-full object-contain drop-shadow-[0_24px_48px_rgba(0,0,0,0.95)] ${
              showClaudeAlone ? 'claude-sphere-breathe' : ''
            }`}
          />
        </div>
      </div>
    </div>
  );
};
