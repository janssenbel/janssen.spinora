import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { SoundSettings, WheelTheme } from '../types/wheel';
import { getContrastTextColor } from '../utils/wheelPresets';
import { soundEngine } from '../utils/soundEngine';

export interface WheelCanvasHandle {
  spin: () => void;
}

interface WheelCanvasProps {
  entries: string[];
  maxVisibleNames: number | null;
  suspenseRollback: boolean;
  presentMode?: boolean;
  pauseIdle?: boolean;
  theme: WheelTheme;
  spinDurationSeconds: number;
  idleSpin: boolean;
  soundSettings: SoundSettings;
  isSpinning: boolean;
  onSpinStart: () => void;
  onSpinEnd: (winnerName: string, sliceColor: string, index: number) => void;
  onRestoreAll?: () => void;
  calledCount: number;
}

interface WheelSlot {
  name: string;
  entryIndex: number;
}

function buildWindowSlots(
  entries: string[],
  maxVisible: number | null,
  startOffset = 0
): WheelSlot[] {
  const total = entries.length;
  if (total === 0) return [];
  const limit = maxVisible !== null && total > maxVisible ? Math.max(2, maxVisible) : total;
  if (limit >= total) {
    return entries.map((name, entryIndex) => ({ name, entryIndex }));
  }
  const normalizedStart = ((startOffset % total) + total) % total;
  const slots: WheelSlot[] = [];
  for (let i = 0; i < limit; i++) {
    const entryIndex = (normalizedStart + i) % total;
    slots.push({ name: entries[entryIndex], entryIndex });
  }
  return slots;
}

function getCryptoUnitRandom(): number {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return arr[0] / 4294967296;
  }
  return Math.random();
}

function easeOutSpin(t: number): number {
  return 1 - Math.pow(1 - t, 3.85);
}

function smootherstep(v: number): number {
  const x = Math.max(0, Math.min(1, v));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export const WheelCanvas = forwardRef<WheelCanvasHandle, WheelCanvasProps>(
  function WheelCanvas(
    {
      entries,
      maxVisibleNames,
      suspenseRollback,
      presentMode = false,
      pauseIdle = false,
      theme,
      spinDurationSeconds,
      idleSpin,
      soundSettings,
      isSpinning,
      onSpinStart,
      onSpinEnd,
      onRestoreAll,
      calledCount,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    const [canvasSize, setCanvasSize] = useState(520);

    // Mutable physics refs for silky 60-120fps canvas loop
    const rotationRef = useRef<number>(0);
    const flapperAngleRef = useRef<number>(0);
    const flapperVelRef = useRef<number>(0);
    const spinningRef = useRef<boolean>(false);

    // Visible slice slots (supports limiting visible count while keeping full-list fairness)
    const windowOffsetRef = useRef<number>(0);
    const displaySlotsRef = useRef<WheelSlot[]>(buildWindowSlots(entries, maxVisibleNames, 0));
    const finalLockedSlotsRef = useRef<WheelSlot[] | null>(null);
    const isWindowedSpinRef = useRef<boolean>(false);
    const streamCursorRef = useRef<number>(0);
    const lastBackStepRef = useRef<number>(0);
    const justCompletedSpinRef = useRef<boolean>(false);

    // Latest prop refs for RAF closure
    const entriesRef = useRef(entries);
    const maxVisibleRef = useRef(maxVisibleNames);
    const suspenseRollbackRef = useRef(suspenseRollback);
    const pauseIdleRef = useRef(pauseIdle);
    const themeRef = useRef(theme);
    const soundRef = useRef(soundSettings);
    const idleSpinRef = useRef(idleSpin);
    const durationRef = useRef(spinDurationSeconds);
    const onSpinStartRef = useRef(onSpinStart);
    const onSpinEndRef = useRef(onSpinEnd);

    entriesRef.current = entries;
    maxVisibleRef.current = maxVisibleNames;
    suspenseRollbackRef.current = suspenseRollback;
    pauseIdleRef.current = pauseIdle;
    themeRef.current = theme;
    soundRef.current = soundSettings;
    idleSpinRef.current = idleSpin;
    durationRef.current = spinDurationSeconds;
    onSpinStartRef.current = onSpinStart;
    onSpinEndRef.current = onSpinEnd;

    // Keep visible slices synced whenever entries or visible limit changes while idle
    useEffect(() => {
      if (!spinningRef.current) {
        const total = entries.length;
        const limit =
          maxVisibleNames !== null && total > maxVisibleNames
            ? Math.max(2, maxVisibleNames)
            : total;
        if (justCompletedSpinRef.current) {
          justCompletedSpinRef.current = false;
          if (total > limit && limit > 0) {
            windowOffsetRef.current = (windowOffsetRef.current + limit) % total;
          }
        } else if (total > 0) {
          windowOffsetRef.current = ((windowOffsetRef.current % total) + total) % total;
        } else {
          windowOffsetRef.current = 0;
        }

        displaySlotsRef.current = buildWindowSlots(
          entries,
          maxVisibleNames,
          windowOffsetRef.current
        );
        finalLockedSlotsRef.current = null;
        isWindowedSpinRef.current = false;
        streamCursorRef.current = total > 0 ? (windowOffsetRef.current + limit) % total : 0;
        if (displaySlotsRef.current.length > 0) {
          const sliceAngle = (Math.PI * 2) / displaySlotsRef.current.length;
          lastBackStepRef.current = Math.floor((rotationRef.current - Math.PI) / sliceAngle);
        }
      }
    }, [entries, maxVisibleNames]);

    // Spin state refs
    const spinStartTimeRef = useRef<number>(0);
    const spinStartAngleRef = useRef<number>(0);
    const spinTargetAngleRef = useRef<number>(0);
    const spinOvershootRadRef = useRef<number>(0);
    const spinPeakFractionRef = useRef<number>(0.78);
    const spinBackSwingRatioRef = useRef<number>(0.44);
    const spinFwdSwingRatioRef = useRef<number>(0.16);
    const spinDurationMsRef = useRef<number>(8000);
    const lastBoundaryIndexRef = useRef<number>(0);

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;

      const updateSize = () => {
        const rect = el.getBoundingClientRect();
        const maxDim = Math.min(rect.width, rect.height);
        const cap = presentMode ? 1120 : 620;
        const clamped = Math.max(260, Math.min(cap, Math.floor(maxDim)));
        setCanvasSize(clamped);
      };

      updateSize();
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      return () => observer.disconnect();
    }, [presentMode]);

    const getSliceIndexAtPointer = useCallback((rotation: number, count: number): number => {
      if (count <= 0) return -1;
      const twoPi = Math.PI * 2;
      const sliceAngle = twoPi / count;
      const normalized = ((-rotation % twoPi) + twoPi) % twoPi;
      return Math.floor(normalized / sliceAngle) % count;
    }, []);

    const drawWheel = useCallback(
      (ctx: CanvasRenderingContext2D, size: number, now: number, prefersReduced: boolean) => {
        const slots = displaySlotsRef.current;
        const currentTheme = themeRef.current;
        const isSlotMachine = currentTheme.id === 'slot-machine';
        const rotation = rotationRef.current;
        const flapperAngle = flapperAngleRef.current;

        ctx.clearRect(0, 0, size, size);

        const cx = size / 2;
        const cy = size / 2;
        const outerRadius = size * 0.445;
        const rimThickness = isSlotMachine
          ? Math.max(18, size * 0.042)
          : Math.max(10, size * 0.024);
        const wheelRadius = outerRadius - rimThickness;

        // 1. Floor drop shadow / warm casino glow under wheel
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy + 5, outerRadius, 0, Math.PI * 2);
        ctx.fillStyle = isSlotMachine
          ? 'rgba(0, 0, 0, 0.55)'
          : 'rgba(15, 23, 42, 0.10)';
        ctx.filter = isSlotMachine ? 'blur(18px)' : 'blur(12px)';
        ctx.fill();
        ctx.restore();

        // 2. Outer bezel rim
        ctx.save();
        if (isSlotMachine) {
          // Brushed gold metallic casino cabinet bezel
          const goldGrad = ctx.createLinearGradient(
            cx - outerRadius,
            cy - outerRadius,
            cx + outerRadius,
            cy + outerRadius
          );
          goldGrad.addColorStop(0, '#FEF08A');
          goldGrad.addColorStop(0.25, '#D97706');
          goldGrad.addColorStop(0.5, '#FDE047');
          goldGrad.addColorStop(0.75, '#92400E');
          goldGrad.addColorStop(1, '#F59E0B');

          ctx.beginPath();
          ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
          ctx.fillStyle = goldGrad;
          ctx.fill();

          // Dark recessed bulb track channel
          ctx.beginPath();
          ctx.arc(cx, cy, outerRadius - rimThickness * 0.22, 0, Math.PI * 2);
          ctx.fillStyle = '#231317';
          ctx.fill();

          // Inner gold trim ring around slices
          ctx.beginPath();
          ctx.arc(cx, cy, wheelRadius + 3, 0, Math.PI * 2);
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
          ctx.fillStyle = currentTheme.rimColor;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(cx, cy, outerRadius - 2, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        ctx.restore();

        // 3. Slices + Two-pass label rendering (magnify pointed slice on top)
        const count = slots.length;
        if (count === 0) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, wheelRadius, 0, Math.PI * 2);
          ctx.fillStyle = isSlotMachine ? '#2A181D' : '#E5E7EB';
          ctx.fill();
          ctx.strokeStyle = isSlotMachine ? '#78350F' : '#D1D5DB';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();
        } else {
          const sliceAngle = (Math.PI * 2) / count;
          const colors = currentTheme.slices;
          const pointedIdx = getSliceIndexAtPointer(rotation, count);

          const getSliceColor = (i: number) => {
            let colorIdx = i % colors.length;
            if (i === count - 1 && count > 1 && colorIdx === 0) {
              colorIdx = Math.min(1, colors.length - 1);
            }
            return colors[colorIdx];
          };

          // Pass 1: Draw all wedges
          for (let i = 0; i < count; i++) {
            const start = rotation + i * sliceAngle;
            const end = start + sliceAngle;
            const fillColor = getSliceColor(i);

            ctx.save();
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, wheelRadius, start, end);
            ctx.closePath();
            ctx.fillStyle = fillColor;
            ctx.fill();

            // Subtle spotlight highlight on the slice currently under the arrow
            if (i === pointedIdx) {
              ctx.fillStyle = isSlotMachine
                ? 'rgba(254, 240, 138, 0.16)'
                : 'rgba(255, 255, 255, 0.15)';
              ctx.fill();
            }

            // Crisp slice separator hairline (scales cleanly up to 400 slices)
            if (count <= 160) {
              ctx.strokeStyle = isSlotMachine
                ? count > 60
                  ? 'rgba(250, 204, 21, 0.35)'
                  : 'rgba(250, 204, 21, 0.65)'
                : count > 60
                ? 'rgba(255, 255, 255, 0.18)'
                : 'rgba(255, 255, 255, 0.28)';
              ctx.lineWidth =
                count > 80 ? 0.4 : count > 28 ? 0.85 : isSlotMachine ? 1.8 : 1.5;
              ctx.stroke();
            }
            ctx.restore();
          }

          // Subtle radial depth vignette on wheel face
          const sheen = ctx.createRadialGradient(
            cx,
            cy,
            wheelRadius * 0.15,
            cx,
            cy,
            wheelRadius
          );
          sheen.addColorStop(0, 'rgba(255,255,255,0.07)');
          sheen.addColorStop(0.82, 'rgba(0,0,0,0)');
          sheen.addColorStop(1, isSlotMachine ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.14)');
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, wheelRadius, 0, Math.PI * 2);
          ctx.fillStyle = sheen;
          ctx.fill();
          ctx.restore();

          // Compute base font size & high-density label stride for up to 400 slices
          const outerArcHeight = (wheelRadius * 2 * Math.PI) / count;
          const maxFont = Math.max(11, Math.min(34, wheelRadius * 0.088));
          const baseFont =
            count <= 8
              ? maxFont
              : count <= 16
              ? Math.max(11, maxFont * 0.82)
              : count <= 30
              ? Math.max(9.5, maxFont * 0.66)
              : Math.max(6, Math.min(9.5, outerArcHeight * 0.72));

          // Avoid unreadable overlap when 100–400 slices pack tightly around the rim,
          // while always rendering the pointed slice magnified at full readability
          const labelStep = outerArcHeight < 7.5 ? Math.ceil(7.5 / outerArcHeight) : 1;

          const innerHubPad = Math.max(46, wheelRadius * 0.24);
          const outerTextPad = Math.max(16, wheelRadius * 0.082);

          const drawSliceLabel = (i: number, isPointed: boolean) => {
            const start = rotation + i * sliceAngle;
            const midAngle = start + sliceAngle / 2;
            const fillColor = getSliceColor(i);
            const textColor = getContrastTextColor(fillColor);

            // Smooth magnification boost as the slice centers under the 3 o'clock arrow
            let scale = 1;
            if (isPointed) {
              const angDist = Math.abs(Math.atan2(Math.sin(midAngle), Math.cos(midAngle)));
              const proximity = Math.max(0, 1 - angDist / Math.max(0.01, sliceAngle * 0.65));
              const smooth = proximity * proximity * (3 - 2 * proximity);
              scale = 1.38 + 0.24 * smooth; // 1.38x -> 1.62x magnification
            }

            const fontSize = Math.min(
              wheelRadius * 0.145,
              Math.max(isPointed ? 17 : 6, baseFont * scale)
            );

            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(midAngle);

            ctx.font = `${isPointed ? '700' : '600'} ${fontSize.toFixed(
              1
            )}px ${
              isPointed
                ? '"Bricolage Grotesque", "Plus Jakarta Sans", system-ui, sans-serif'
                : '"Plus Jakarta Sans", system-ui, sans-serif'
            }`;
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';

            const maxTextWidth = Math.max(
              40,
              wheelRadius - (isPointed ? innerHubPad * 0.92 : innerHubPad) - outerTextPad
            );

            let label = slots[i].name;
            if (ctx.measureText(label).width > maxTextWidth) {
              while (label.length > 1 && ctx.measureText(label + '…').width > maxTextWidth) {
                label = label.slice(0, -1);
              }
              label = `${label}…`;
            }

            const textX = wheelRadius - (isPointed ? outerTextPad * 0.85 : outerTextPad);

            if (isPointed) {
              // Crisp high-contrast outline halo so magnified name pops cleanly even over 400 narrow slices
              ctx.lineJoin = 'round';
              ctx.lineWidth = Math.max(3.5, fontSize * 0.19);
              ctx.strokeStyle =
                textColor === '#FFFFFF'
                  ? 'rgba(15, 23, 42, 0.82)'
                  : 'rgba(255, 255, 255, 0.94)';
              ctx.strokeText(label, textX, 0);

              ctx.shadowColor =
                textColor === '#FFFFFF'
                  ? 'rgba(0, 0, 0, 0.35)'
                  : 'rgba(255, 255, 255, 0.45)';
              ctx.shadowBlur = 6;
              ctx.shadowOffsetX = 0;
              ctx.shadowOffsetY = 1;
            } else if (textColor === '#FFFFFF') {
              ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
              ctx.shadowBlur = 2;
              ctx.shadowOffsetX = 0;
              ctx.shadowOffsetY = 1;
            }

            ctx.fillStyle = textColor;
            ctx.fillText(label, textX, 0);
            ctx.restore();
          };

          // Pass 2: Draw non-pointed slice labels (with stride thinning at ultra-high counts)
          for (let i = 0; i < count; i += labelStep) {
            if (i !== pointedIdx) {
              drawSliceLabel(i, false);
            }
          }

          // Pass 3: Draw magnified pointed slice label on top
          if (pointedIdx >= 0 && pointedIdx < count) {
            drawSliceLabel(pointedIdx, true);
          }

          // 4. Rim pegs / Slot machine chase bulbs
          const pegStep = count > 80 ? Math.ceil(count / 72) : 1;
          if (isSlotMachine) {
            const bulbCount = 24;
            const bulbOrbit = wheelRadius + rimThickness * 0.52;
            const bulbRadius = Math.max(3.2, rimThickness * 0.2);
            const chasePhase = prefersReduced
              ? 0
              : Math.floor(now * (spinningRef.current ? 0.016 : 0.0028));

            ctx.save();
            for (let b = 0; b < bulbCount; b++) {
              const angle = (b / bulbCount) * Math.PI * 2;
              const bx = cx + Math.cos(angle) * bulbOrbit;
              const by = cy + Math.sin(angle) * bulbOrbit;

              const isLit = spinningRef.current
                ? (b + chasePhase) % 3 === 0 || (b + chasePhase) % 3 === 1
                : (b + chasePhase) % 2 === 0;

              if (isLit) {
                ctx.save();
                ctx.beginPath();
                ctx.arc(bx, by, bulbRadius * 2.1, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(253, 224, 71, 0.32)';
                ctx.fill();
                ctx.restore();
              }

              ctx.beginPath();
              ctx.arc(bx, by, bulbRadius, 0, Math.PI * 2);
              ctx.fillStyle = isLit ? '#FEF9C3' : '#78350F';
              ctx.fill();
              ctx.strokeStyle = isLit ? '#FACC15' : '#451A03';
              ctx.lineWidth = 1;
              ctx.stroke();
            }
            ctx.restore();

            // Brass slice-boundary pins on inner lip
            const pinRadius = count > 36 ? 1.8 : 2.6;
            const pinOrbit = wheelRadius + 2.5;
            ctx.save();
            for (let i = 0; i < count; i += pegStep) {
              const angle = rotation + i * sliceAngle;
              const px = cx + Math.cos(angle) * pinOrbit;
              const py = cy + Math.sin(angle) * pinOrbit;
              ctx.beginPath();
              ctx.arc(px, py, pinRadius, 0, Math.PI * 2);
              ctx.fillStyle = '#FEF08A';
              ctx.fill();
              ctx.strokeStyle = '#78350F';
              ctx.lineWidth = 0.8;
              ctx.stroke();
            }
            ctx.restore();
          } else {
            const pegRadius = count > 36 ? 2 : count > 18 ? 2.8 : 3.6;
            const pegOrbit = wheelRadius + rimThickness * 0.48;
            ctx.save();
            for (let i = 0; i < count; i += pegStep) {
              const angle = rotation + i * sliceAngle;
              const px = cx + Math.cos(angle) * pegOrbit;
              const py = cy + Math.sin(angle) * pegOrbit;

              ctx.beginPath();
              ctx.arc(px, py, pegRadius, 0, Math.PI * 2);
              ctx.fillStyle = currentTheme.pegColor;
              ctx.fill();
              ctx.strokeStyle = 'rgba(0,0,0,0.35)';
              ctx.lineWidth = 0.8;
              ctx.stroke();
            }
            ctx.restore();
          }
        }

        // 5. Center Hub bezel
        const hubRadius = Math.max(36, wheelRadius * 0.19);
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, hubRadius + 5, 0, Math.PI * 2);
        ctx.fillStyle = isSlotMachine
          ? 'rgba(0, 0, 0, 0.35)'
          : 'rgba(15, 23, 42, 0.18)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, cy, hubRadius + 2.5, 0, Math.PI * 2);
        ctx.fillStyle = isSlotMachine ? '#FACC15' : '#FFFFFF';
        ctx.fill();
        ctx.restore();

        // 6. Articulated Pointer / Flapper at 3 o'clock
        const pivotX = cx + outerRadius + Math.max(10, size * 0.022);
        const pivotY = cy;
        const pointerLen = Math.max(32, size * 0.082);
        const pointerHalfH = Math.max(11, size * 0.027);

        ctx.save();
        ctx.translate(pivotX, pivotY);
        ctx.rotate(flapperAngle);

        ctx.shadowColor = isSlotMachine
          ? 'rgba(0, 0, 0, 0.55)'
          : 'rgba(15, 23, 42, 0.28)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 3;

        ctx.beginPath();
        ctx.moveTo(-pointerLen, 0);
        ctx.lineTo(4, -pointerHalfH);
        ctx.arc(4, 0, pointerHalfH, -Math.PI / 2, Math.PI / 2);
        ctx.closePath();
        ctx.fillStyle = currentTheme.pointerColor;
        ctx.fill();

        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = isSlotMachine ? '#FDE047' : '#FFFFFF';
        ctx.lineWidth = isSlotMachine ? 2.8 : 2.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(2, 0, Math.max(4, size * 0.0095), 0, Math.PI * 2);
        ctx.fillStyle = isSlotMachine ? '#FEF08A' : '#FFFFFF';
        ctx.fill();
        ctx.restore();
      },
      [getSliceIndexAtPointer]
    );

    const startSpin = useCallback(() => {
      const list = entriesRef.current;
      if (spinningRef.current || list.length === 0) return;

      soundEngine.unlock();

      const totalCount = list.length;
      const maxVis = maxVisibleRef.current;
      const visibleCount =
        maxVis !== null && totalCount > maxVis ? Math.max(2, maxVis) : totalCount;
      const sliceAngle = (Math.PI * 2) / visibleCount;
      const durationSec = Math.max(1, Math.min(60, durationRef.current));
      const durationMs = durationSec * 1000;

      // Uniformly choose the true winner across the ENTIRE active list
      const trueWinnerEntryIdx = Math.floor(getCryptoUnitRandom() * totalCount);
      let targetSlotIdx = trueWinnerEntryIdx;

      if (totalCount > visibleCount) {
        // Advance the displayed name window every turn so consecutive spins show fresh sets
        windowOffsetRef.current = (windowOffsetRef.current + visibleCount) % totalCount;

        // Choose which visible slice slot will land under the 3 o'clock pointer
        targetSlotIdx = Math.floor(getCryptoUnitRandom() * visibleCount);

        // Build final locked wheel slices from the new turn's window, placing the
        // cryptographically fair true winner at targetSlotIdx with no duplicate entries
        const windowNeighbors: number[] = [];
        const used = new Set<number>([trueWinnerEntryIdx]);
        for (let step = 0; step < totalCount && windowNeighbors.length < visibleCount - 1; step++) {
          const idx = (windowOffsetRef.current + step) % totalCount;
          if (!used.has(idx)) {
            used.add(idx);
            windowNeighbors.push(idx);
          }
        }

        const lockedSlots: WheelSlot[] = [];
        let neighborCursor = 0;
        for (let s = 0; s < visibleCount; s++) {
          if (s === targetSlotIdx) {
            lockedSlots.push({
              name: list[trueWinnerEntryIdx],
              entryIndex: trueWinnerEntryIdx,
            });
          } else {
            const idx = windowNeighbors[neighborCursor++];
            lockedSlots.push({ name: list[idx], entryIndex: idx });
          }
        }

        if (displaySlotsRef.current.length !== visibleCount) {
          displaySlotsRef.current = buildWindowSlots(list, visibleCount, windowOffsetRef.current);
        } else {
          // Clone so mutating during per-turn back-edge streaming is safe
          displaySlotsRef.current = displaySlotsRef.current.map((s) => ({ ...s }));
        }

        finalLockedSlotsRef.current = lockedSlots;
        isWindowedSpinRef.current = true;
        streamCursorRef.current = (windowOffsetRef.current + visibleCount) % totalCount;
      } else {
        displaySlotsRef.current = list.map((name, entryIndex) => ({ name, entryIndex }));
        finalLockedSlotsRef.current = null;
        isWindowedSpinRef.current = false;
      }

      const innerOffset = 0.06 + getCryptoUnitRandom() * 0.88;
      const targetNormalized = (targetSlotIdx + innerOffset) * sliceAngle;
      const twoPi = Math.PI * 2;
      const desiredMod = (twoPi - targetNormalized) % twoPi;
      const currentRot = rotationRef.current;
      const currentMod = ((currentRot % twoPi) + twoPi) % twoPi;
      let deltaMod = desiredMod - currentMod;
      if (deltaMod < 0) deltaMod += twoPi;

      const fullTurns = Math.max(3, Math.round(durationSec * 1.15) + 2);
      const totalDelta = fullTurns * twoPi + deltaMod;

      // Compute realistic damped back-and-forth overshoot physics for suspenseful finish
      if (suspenseRollbackRef.current && visibleCount > 1) {
        const slicesToOvershoot =
          visibleCount <= 24
            ? 0.6 + getCryptoUnitRandom() * 0.72 // 0.60 to 1.32 slices
            : 1.6 + getCryptoUnitRandom() * 2.2; // 1.6 to 3.8 narrow slices
        const rawOvershoot = slicesToOvershoot * sliceAngle;
        const maxOvershoot = visibleCount <= 24 ? 0.56 : 0.3;
        spinOvershootRadRef.current = Math.max(0.075, Math.min(maxOvershoot, rawOvershoot));

        // Organic damping ratios for back-and-forth swings (+A -> -backRatio*A -> +fwdRatio*A -> 0)
        spinBackSwingRatioRef.current = 0.38 + getCryptoUnitRandom() * 0.14;
        spinFwdSwingRatioRef.current = 0.13 + getCryptoUnitRandom() * 0.09;

        // Give the back-and-forth pendulum settle realistic timing across short & long spins
        const rollbackSec = Math.min(2.8, Math.max(0.42, durationSec * 0.25));
        spinPeakFractionRef.current = Math.max(0.62, Math.min(0.88, 1 - rollbackSec / durationSec));
      } else {
        spinOvershootRadRef.current = 0;
        spinPeakFractionRef.current = 1;
      }

      spinningRef.current = true;
      justCompletedSpinRef.current = false;
      spinStartTimeRef.current = performance.now();
      spinStartAngleRef.current = currentRot;
      spinTargetAngleRef.current = currentRot + totalDelta;
      spinDurationMsRef.current = durationMs;
      lastBoundaryIndexRef.current = Math.floor(currentRot / sliceAngle);
      lastBackStepRef.current = Math.floor((currentRot - Math.PI) / sliceAngle);

      onSpinStartRef.current();
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        spin: startSpin,
      }),
      [startSpin]
    );

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      canvas.width = canvasSize * dpr;
      canvas.height = canvasSize * dpr;
      canvas.style.width = `${canvasSize}px`;
      canvas.style.height = `${canvasSize}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      let animId = 0;
      let prevTime = performance.now();

      const loop = (now: number) => {
        const dt = Math.min(0.05, (now - prevTime) / 1000);
        prevTime = now;

        const list = entriesRef.current;
        const slots = displaySlotsRef.current;
        const count = slots.length;

        if (spinningRef.current && count > 0) {
          const elapsed = now - spinStartTimeRef.current;
          const durationMs = spinDurationMsRef.current;
          const t = Math.min(1, elapsed / durationMs);

          const prevRot = rotationRef.current;
          const overshoot = spinOvershootRadRef.current;
          const peakT = spinPeakFractionRef.current;
          let nextRot: number;

          if (overshoot > 0 && peakT < 1) {
            const target = spinTargetAngleRef.current;
            const peakAngle = target + overshoot;
            if (t <= peakT) {
              const u = t / peakT;
              const easedForward = 1 - Math.pow(1 - u, 3.6);
              nextRot =
                spinStartAngleRef.current +
                (peakAngle - spinStartAngleRef.current) * easedForward;
            } else {
              // 3-swing damped back-and-forth rock: +A -> -back -> +fwd -> 0 (exact target)
              const v = (t - peakT) / (1 - peakT);
              const backOffset = -overshoot * spinBackSwingRatioRef.current;
              const fwdOffset = overshoot * spinFwdSwingRatioRef.current;

              let offset: number;
              if (v < 0.46) {
                // Swing 1: roll backward past target
                const p = smootherstep(v / 0.46);
                offset = overshoot + (backOffset - overshoot) * p;
              } else if (v < 0.78) {
                // Swing 2: tease forward again
                const p = smootherstep((v - 0.46) / 0.32);
                offset = backOffset + (fwdOffset - backOffset) * p;
              } else {
                // Swing 3: gently rock back and settle dead-center on target
                const p = smootherstep((v - 0.78) / 0.22);
                offset = fwdOffset * (1 - p);
              }
              nextRot = target + offset;
            }
          } else {
            const eased = easeOutSpin(t);
            nextRot =
              spinStartAngleRef.current +
              (spinTargetAngleRef.current - spinStartAngleRef.current) * eased;
          }
          rotationRef.current = nextRot;

          const deltaRot = nextRot - prevRot;
          const angularVel = dt > 0 ? Math.abs(deltaRot) / dt : 0;
          const speedFactor = Math.min(1, angularVel / 18);

          const sliceAngle = (Math.PI * 2) / count;
          const boundaryIdx = Math.floor(nextRot / sliceAngle);
          if (boundaryIdx !== lastBoundaryIndexRef.current) {
            const isReverse = deltaRot < 0;
            lastBoundaryIndexRef.current = boundaryIdx;
            soundEngine.playTick(soundRef.current, isReverse ? 0.18 : speedFactor);
            if (isReverse) {
              // Reverse peg hit pushes flapper upward gently before springing back
              flapperVelRef.current = Math.min(9, 4.5 + speedFactor * 6);
              flapperAngleRef.current = Math.min(0.36, flapperAngleRef.current + 0.18);
            } else {
              flapperVelRef.current = -Math.min(15, 6 + speedFactor * 9);
              flapperAngleRef.current = Math.max(-0.46, flapperAngleRef.current - 0.22);
            }
          }

          // Replace EVERY slice that passed the 9 o'clock back edge so every full 360° turn
          // completely refreshes all displayed names from the full list (never skipping slices)
          if (isWindowedSpinRef.current && finalLockedSlotsRef.current && list.length > count) {
            const currBackStep = Math.floor((nextRot - Math.PI) / sliceAngle);
            if (currBackStep > lastBackStepRef.current) {
              const twoPi = Math.PI * 2;
              const remainingAngle = spinTargetAngleRef.current - nextRot;
              for (let step = lastBackStepRef.current + 1; step <= currBackStep; step++) {
                const slotIdx = (((-step - 1) % count) + count) % count;
                if (remainingAngle > twoPi * 2.3) {
                  const cursor = streamCursorRef.current % list.length;
                  slots[slotIdx] = { name: list[cursor], entryIndex: cursor };
                  streamCursorRef.current = (cursor + 1) % list.length;
                } else if (remainingAngle > twoPi * 1.1) {
                  slots[slotIdx] = finalLockedSlotsRef.current[slotIdx];
                }
              }
              lastBackStepRef.current = currBackStep;
            }
          }

          // Guarantee full lock once within final 1.1 turns (dramatic slow-down phase)
          if (
            isWindowedSpinRef.current &&
            finalLockedSlotsRef.current &&
            spinTargetAngleRef.current - nextRot <= Math.PI * 2 * 1.1
          ) {
            displaySlotsRef.current = finalLockedSlotsRef.current;
            isWindowedSpinRef.current = false;
          }

          if (t >= 1) {
            spinningRef.current = false;
            justCompletedSpinRef.current = true;
            rotationRef.current = spinTargetAngleRef.current;
            if (finalLockedSlotsRef.current) {
              displaySlotsRef.current = finalLockedSlotsRef.current;
              finalLockedSlotsRef.current = null;
            }
            isWindowedSpinRef.current = false;

            const finalSlots = displaySlotsRef.current;
            const finalIdx = getSliceIndexAtPointer(rotationRef.current, finalSlots.length);
            const winningSlot = finalSlots[finalIdx] ?? finalSlots[0];
            const colors = themeRef.current.slices;
            let colorIdx = finalIdx % colors.length;
            if (finalIdx === finalSlots.length - 1 && finalSlots.length > 1 && colorIdx === 0) {
              colorIdx = Math.min(1, colors.length - 1);
            }
            const sliceColor = colors[colorIdx];

            soundEngine.playWinner(soundRef.current);
            onSpinEndRef.current(winningSlot.name, sliceColor, winningSlot.entryIndex);
          }
        } else if (
          idleSpinRef.current &&
          !pauseIdleRef.current &&
          !prefersReduced &&
          count > 0
        ) {
          rotationRef.current += dt * 0.14;
          // Also seamlessly cycle unseen names across the 9 o'clock edge during idle turns
          if (list.length > count) {
            const sliceAngle = (Math.PI * 2) / count;
            const currBackStep = Math.floor((rotationRef.current - Math.PI) / sliceAngle);
            if (currBackStep > lastBackStepRef.current) {
              for (let step = lastBackStepRef.current + 1; step <= currBackStep; step++) {
                const slotIdx = (((-step - 1) % count) + count) % count;
                const cursor = streamCursorRef.current % list.length;
                slots[slotIdx] = { name: list[cursor], entryIndex: cursor };
                streamCursorRef.current = (cursor + 1) % list.length;
              }
              lastBackStepRef.current = currBackStep;
            }
          }
        }

        // Flapper spring-damper physics
        const springK = 260;
        const damping = 18;
        const accel = -springK * flapperAngleRef.current - damping * flapperVelRef.current;
        flapperVelRef.current += accel * dt;
        flapperAngleRef.current += flapperVelRef.current * dt;
        if (Math.abs(flapperAngleRef.current) < 0.001 && Math.abs(flapperVelRef.current) < 0.001) {
          flapperAngleRef.current = 0;
          flapperVelRef.current = 0;
        }

        drawWheel(ctx, canvasSize, now, prefersReduced);
        animId = requestAnimationFrame(loop);
      };

      animId = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(animId);
    }, [canvasSize, drawWheel, getSliceIndexAtPointer]);

    const canSpin = entries.length > 0 && !isSpinning;
    const isSlotMachine = theme.id === 'slot-machine';
    const hubButtonPx = Math.max(66, Math.round(canvasSize * 0.155));

    return (
      <div className="flex h-full w-full min-h-0 flex-col items-center justify-center">
        {/* Quiet idle prompt above wheel — hidden while spinning and in Present mode */}
        {!presentMode && (
          <div className="mb-3 flex min-h-7 items-center justify-center text-center">
            {!isSpinning &&
              (entries.length > 0 ? (
                <p
                  className={`text-xs font-medium ${
                    isSlotMachine ? 'text-[#FDE68A]/85' : 'text-[#6B7280]'
                  }`}
                >
                  Click the wheel or press{' '}
                  <kbd
                    className={`rounded border px-1.5 py-0.5 font-mono text-[11px] ${
                      isSlotMachine
                        ? 'border-[#F59E0B]/40 bg-[#2C181D] text-[#FEF08A]'
                        : 'border-[#D1D5DB] bg-white text-[#374151]'
                    }`}
                  >
                    Space
                  </kbd>{' '}
                  to spin
                </p>
              ) : (
                <p
                  className={`text-xs font-medium ${
                    isSlotMachine ? 'text-[#FDE68A]/85' : 'text-[#6B7280]'
                  }`}
                >
                  {calledCount > 0
                    ? 'Every name on this wheel has been called.'
                    : 'Add at least one name in the panel to start spinning.'}
                </p>
              ))}
          </div>
        )}

        {/* Wheel Stage Container */}
        <div
          ref={containerRef}
          className={
            presentMode
              ? 'relative flex h-full w-full min-h-0 flex-1 items-center justify-center'
              : 'relative flex aspect-square w-full max-w-[580px] flex-1 items-center justify-center'
          }
        >
          <div
            className="relative flex items-center justify-center"
            style={{ width: canvasSize, height: canvasSize }}
          >
            <canvas
              ref={canvasRef}
              onClick={canSpin ? startSpin : undefined}
              className={`block select-none rounded-full ${
                canSpin ? 'cursor-pointer' : 'cursor-default'
              }`}
              aria-label="Prize wheel canvas"
            />

            {/* Center interactive hub button */}
            {entries.length > 0 ? (
              <button
                type="button"
                onClick={startSpin}
                disabled={isSpinning}
                style={{ width: hubButtonPx, height: hubButtonPx }}
                aria-label={isSpinning ? 'Wheel is spinning' : 'Spin the wheel'}
                className={`group absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full transition-transform duration-150 ease-out hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#2563EB] disabled:cursor-default disabled:opacity-95 disabled:hover:scale-100 ${
                  isSlotMachine
                    ? 'bg-gradient-to-b from-[#DC2626] to-[#991B1B] text-[#FEF9C3] shadow-[0_6px_22px_rgba(0,0,0,0.55)] ring-4 ring-[#FACC15]'
                    : 'bg-[#111827] text-white shadow-[0_6px_20px_rgba(17,24,39,0.28)] ring-4 ring-white'
                }`}
              >
                <span className="font-display text-sm font-bold tracking-wide sm:text-base whitespace-nowrap">
                  {isSpinning ? '...' : 'SPIN'}
                </span>
              </button>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
                <p
                  className={`font-display text-xl font-bold ${
                    isSlotMachine ? 'text-[#FEF9C3]' : 'text-[#111827]'
                  }`}
                >
                  {calledCount > 0 ? 'All Names Called' : 'Wheel is Empty'}
                </p>
                <p
                  className={`mt-1.5 max-w-[240px] text-sm ${
                    isSlotMachine ? 'text-[#E5E7EB]' : 'text-[#4B5563]'
                  }`}
                >
                  {calledCount > 0
                    ? `${calledCount} ${calledCount === 1 ? 'name has' : 'names have'} already won.`
                    : 'Type or paste names on the right to populate the wheel.'}
                </p>
                {calledCount > 0 && onRestoreAll && (
                  <button
                    type="button"
                    onClick={onRestoreAll}
                    className={`mt-4 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 whitespace-nowrap shrink-0 ${
                      isSlotMachine
                        ? 'bg-[#FACC15] text-[#18181B] hover:bg-[#FDE047]'
                        : 'bg-[#111827] text-white hover:bg-[#1F2937]'
                    }`}
                  >
                    Restore All Names
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }
);
