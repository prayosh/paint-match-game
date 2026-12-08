import React, {useCallback, useEffect, useRef, useState} from 'react';
import {HslColor, hslToCss, hslToRgb} from './colorUtils';
import {getConfig} from './constants';
import {clamp} from './utils/helper';

export interface ColorWheelProps {
  color: HslColor;
  targetColor: HslColor;
  disabled: boolean;
  showTargetPin: boolean;
  assistOn: boolean;
  usingTouch: boolean;
  onChange: (nextHue: number, nextSat: number) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
}

/**
 * Interactive high-DPI polar Hue-Saturation colour wheel with crisp wooden easel bezel,
 * spring-smooth picker loupe, touch magnifier pop-up, optional Assist arc, and post-check target pin.
 */
export const ColorWheelControl: React.FC<ColorWheelProps> = ({
  color,
  targetColor,
  disabled,
  showTargetPin,
  assistOn,
  usingTouch,
  onChange,
  onDragStart,
  onDragEnd,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const wheelCanvasRef = useRef<HTMLCanvasElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [wheelSize, setWheelSize] = useState(210);

  // Cache rendered wheel pixel bitmap keyed by rounded lightness + pixel diameter
  const cacheRef = useRef<{
    canvas: HTMLCanvasElement | null;
    lightness: number;
    pixelSize: number;
  }>({canvas: null, lightness: -1, pixelSize: 0});

  // Measure available square box cleanly with ResizeObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const side = Math.floor(Math.min(rect.width, rect.height));
      if (side >= 80) {
        setWheelSize(side);
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // Build or reuse the smooth HSL wheel bitmap
  const ensureWheelBitmap = useCallback((pixelSize: number, lightness: number) => {
    const roundedL = Math.round(lightness / 2) * 2;
    if (
      cacheRef.current.canvas &&
      cacheRef.current.lightness === roundedL &&
      cacheRef.current.pixelSize === pixelSize
    ) {
      return cacheRef.current.canvas;
    }

    const off = document.createElement('canvas');
    off.width = pixelSize;
    off.height = pixelSize;
    const octx = off.getContext('2d');
    if (!octx) return off;

    const imgData = octx.createImageData(pixelSize, pixelSize);
    const data = imgData.data;
    const cx = pixelSize / 2;
    const cy = pixelSize / 2;
    const radius = Math.max(1, pixelSize / 2 - 2);

    for (let y = 0; y < pixelSize; y++) {
      const dy = y - cy;
      for (let x = 0; x < pixelSize; x++) {
        const dx = x - cx;
        const dist = Math.hypot(dx, dy);
        const idx = (y * pixelSize + x) * 4;
        if (dist <= radius + 1.2) {
          const sat = clamp((dist / radius) * 100, 0, 100);
          const hue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
          const rgb = hslToRgb({h: hue, s: sat, l: roundedL});
          // Smooth 1.2px edge anti-aliasing
          const alpha =
            dist <= radius - 0.5
              ? 255
              : clamp(Math.round(((radius + 1.2 - dist) / 1.7) * 255), 0, 255);
          data[idx] = rgb.r;
          data[idx + 1] = rgb.g;
          data[idx + 2] = rgb.b;
          data[idx + 3] = alpha;
        } else {
          data[idx + 3] = 0;
        }
      }
    }

    octx.putImageData(imgData, 0, 0);
    cacheRef.current = {canvas: off, lightness: roundedL, pixelSize};
    return off;
  }, []);

  // Draw the wheel canvas whenever color, size, assist, or drag state updates
  useEffect(() => {
    const canvas = wheelCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const logical = Math.max(100, wheelSize);
    const backing = Math.floor(logical * dpr);
    if (canvas.width !== backing || canvas.height !== backing) {
      canvas.width = backing;
      canvas.height = backing;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, logical, logical);

    const cx = logical / 2;
    const cy = logical / 2;
    const pad = Math.max(12, Math.round(logical * 0.08));
    const wheelRadius = Math.max(24, logical / 2 - pad);

    // 1. Live tinted outer glow ring when dragging or active
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(0, wheelRadius + 7), 0, Math.PI * 2);
    ctx.fillStyle = hslToCss(color);
    ctx.globalAlpha = isDragging ? 0.42 : 0.22;
    ctx.fill();
    ctx.restore();

    // 2. Chunky crisp white + honey-wood outer frame
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(0, wheelRadius + 5), 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = 'rgba(67, 40, 24, 0.18)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#E8B87D';
    ctx.stroke();
    ctx.restore();

    // 3. Draw cached smooth HSL wheel bitmap
    const bitmapDiameter = Math.max(64, Math.round(wheelRadius * 2 * dpr));
    const bitmap = ensureWheelBitmap(bitmapDiameter, color.l);
    ctx.drawImage(
      bitmap,
      cx - wheelRadius,
      cy - wheelRadius,
      wheelRadius * 2,
      wheelRadius * 2,
    );

    // Subtle soft glossy top arc for toybox polish
    ctx.save();
    const glossGrad = ctx.createRadialGradient(
      cx - wheelRadius * 0.28,
      cy - wheelRadius * 0.3,
      2,
      cx,
      cy,
      Math.max(1, wheelRadius),
    );
    glossGrad.addColorStop(0, 'rgba(255,255,255,0.22)');
    glossGrad.addColorStop(0.55, 'rgba(255,255,255,0.03)');
    glossGrad.addColorStop(1, 'rgba(67,40,24,0.08)');
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(0, wheelRadius), 0, Math.PI * 2);
    ctx.fillStyle = glossGrad;
    ctx.fill();
    ctx.restore();

    // 4. Optional Assist Mode gentle hue-wedge compass arc on outer rim
    if (assistOn && !showTargetPin) {
      const targetRad = (targetColor.h * Math.PI) / 180;
      const arcSpan = (28 * Math.PI) / 180;
      ctx.save();
      ctx.beginPath();
      ctx.arc(
        cx,
        cy,
        Math.max(0, wheelRadius + 5),
        targetRad - arcSpan,
        targetRad + arcSpan,
      );
      ctx.strokeStyle = '#FFB800';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(
        cx,
        cy,
        Math.max(0, wheelRadius + 5),
        targetRad - arcSpan * 0.65,
        targetRad + arcSpan * 0.65,
      );
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.setLineDash([4, 5]);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Post-check Target Pin so players can visually see how close they got!
    if (showTargetPin) {
      const tRad = (targetColor.h * Math.PI) / 180;
      const tDist = (clamp(targetColor.s, 0, 100) / 100) * wheelRadius;
      const tx = cx + Math.cos(tRad) * tDist;
      const ty = cy + Math.sin(tRad) * tDist;

      // Dashed connecting line between player's pick and target
      const pRad = (color.h * Math.PI) / 180;
      const pDist = (clamp(color.s, 0, 100) / 100) * wheelRadius;
      const px = cx + Math.cos(pRad) * pDist;
      const py = cy + Math.sin(pRad) * pDist;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(tx, ty);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(67,40,24,0.65)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(tx, ty, 11, 0, Math.PI * 2);
      ctx.fillStyle = hslToCss(targetColor);
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 5;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#FFB800';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tx, ty, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.restore();
    }

    // 6. Player's chunky draggable picker thumb
    const pRad = (color.h * Math.PI) / 180;
    const pDist = (clamp(color.s, 0, 100) / 100) * wheelRadius;
    const px = cx + Math.cos(pRad) * pDist;
    const py = cy + Math.sin(pRad) * pDist;
    const knobRadius = isDragging ? (usingTouch ? 18 : 15) : 13;

    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, Math.max(0, knobRadius), 0, Math.PI * 2);
    ctx.fillStyle = hslToCss(color);
    ctx.shadowColor = 'rgba(67, 40, 24, 0.35)';
    ctx.shadowBlur = isDragging ? 12 : 6;
    ctx.shadowOffsetY = 3;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    // Crisp outer hairline for contrast against bright yellow/pastel wheel areas
    ctx.beginPath();
    ctx.arc(px, py, Math.max(0, knobRadius + 1.5), 0, Math.PI * 2);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(67, 40, 24, 0.45)';
    ctx.stroke();
    ctx.restore();

    // 7. Ergonomic touch loupe bubble above finger when dragging on touch so finger never blocks color
    if (isDragging && usingTouch) {
      const loupeY = Math.max(22, py - 44);
      const loupeX = clamp(px, 24, logical - 24);
      ctx.save();
      ctx.beginPath();
      ctx.arc(loupeX, loupeY, 20, 0, Math.PI * 2);
      ctx.fillStyle = hslToCss(color);
      ctx.shadowColor = 'rgba(67, 40, 24, 0.3)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
      ctx.restore();
    }
  }, [
    color,
    targetColor,
    wheelSize,
    isDragging,
    showTargetPin,
    assistOn,
    usingTouch,
    ensureWheelBitmap,
  ]);

  const pickFromClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = wheelCanvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const pad = Math.max(12, Math.round(rect.width * 0.08));
      const radius = Math.max(10, rect.width / 2 - pad);

      const dx = clientX - cx;
      const dy = clientY - cy;
      const hue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
      const sat = clamp((Math.hypot(dx, dy) / radius) * 100, 0, 100);
      onChange(hue, sat);
    },
    [onChange],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    if (e.currentTarget.isConnected) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore stale pointer capture errors
      }
    }
    setIsDragging(true);
    onDragStart?.();
    pickFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled || e.pointerId !== pointerIdRef.current) return;
    e.stopPropagation();
    pickFromClientPoint(e.clientX, e.clientY);
  };

  const finishDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    pointerIdRef.current = null;
    setIsDragging(false);
    onDragEnd?.();
  };

  return (
    <div
      ref={containerRef}
      className="w-full h-full min-h-[120px] flex items-center justify-center relative">
      <canvas
        ref={wheelCanvasRef}
        style={{
          width: `${wheelSize}px`,
          height: `${wheelSize}px`,
          WebkitTouchCallout: 'none',
        }}
        className={`touch-none select-none ${
          disabled ? 'cursor-default opacity-90' : 'cursor-pointer'
        }`}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onLostPointerCapture={finishDrag}
        aria-label="Interactive colour wheel"
      />
    </div>
  );
};

export interface BrightnessSliderProps {
  color: HslColor;
  targetLightness: number;
  disabled: boolean;
  showTargetPin: boolean;
  onChange: (nextLightness: number) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
}

/**
 * Chunky kid-friendly horizontal brightness/shade bar with live gradient,
 * pointer capture dragging, and post-check target tick.
 */
export const BrightnessSlider: React.FC<BrightnessSliderProps> = ({
  color,
  targetLightness,
  disabled,
  showTargetPin,
  onChange,
  onDragStart,
  onDragEnd,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const minL = getConfig('minLightness') as number;
  const maxL = getConfig('maxLightness') as number;

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const t = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      const nextL = minL + t * (maxL - minL);
      onChange(nextL);
    },
    [minL, maxL, onChange],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    if (e.currentTarget.isConnected) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore stale pointer capture errors
      }
    }
    setIsDragging(true);
    onDragStart?.();
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.pointerId !== pointerIdRef.current) return;
    e.stopPropagation();
    updateFromClientX(e.clientX);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    pointerIdRef.current = null;
    setIsDragging(false);
    onDragEnd?.();
  };

  const normPicked = clamp((color.l - minL) / Math.max(1, maxL - minL), 0, 1);
  const normTarget = clamp(
    (targetLightness - minL) / Math.max(1, maxL - minL),
    0,
    1,
  );

  const darkStop = hslToCss({h: color.h, s: color.s, l: minL});
  const midStop = hslToCss({h: color.h, s: color.s, l: 50});
  const lightStop = hslToCss({h: color.h, s: color.s, l: maxL});

  return (
    <div className="w-full flex items-center gap-2 select-none">
      {/* Dark shade dot */}
      <span
        aria-hidden="true"
        className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center bg-[#432818] text-[#FFE8B6] text-xs font-extrabold shadow-inner border-2 border-white">
        ☾
      </span>

      {/* Interactive hit zone (min 48px tall for kid-friendly touch) */}
      <div
        ref={trackRef}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onLostPointerCapture={finishDrag}
        style={{WebkitTouchCallout: 'none'}}
        className={`relative flex-1 min-h-[44px] flex items-center touch-none select-none ${
          disabled ? 'cursor-default opacity-90' : 'cursor-pointer'
        }`}
        role="slider"
        aria-label="Brightness slider"
        aria-valuemin={minL}
        aria-valuemax={maxL}
        aria-valuenow={Math.round(color.l)}>
        {/* Chunky gradient track */}
        <div
          className="w-full h-5 rounded-full border-[3px] border-white shadow-md"
          style={{
            background: `linear-gradient(90deg, ${darkStop} 0%, ${midStop} 50%, ${lightStop} 100%)`,
            boxShadow: '0 3px 0 rgba(196,132,69,0.45)',
          }}
        />

        {/* Post-check target lightness marker */}
        {showTargetPin && (
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-7 rounded-full border-2 border-[#FFB800] bg-white shadow pointer-events-none"
            style={{left: `${normTarget * 100}%`}}
          />
        )}

        {/* Draggable chunky color thumb */}
        <div
          className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full border-4 border-white shadow-lg transition-transform duration-100 pointer-events-none ${
            isDragging ? 'w-10 h-10 scale-110' : 'w-8 h-8'
          }`}
          style={{
            left: `${normPicked * 100}%`,
            backgroundColor: hslToCss(color),
            boxShadow:
              '0 4px 10px rgba(67,40,24,0.32), 0 0 0 1.5px rgba(67,40,24,0.28)',
          }}
        />
      </div>

      {/* Bright light dot */}
      <span
        aria-hidden="true"
        className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center bg-[#FFB800] text-[#FFF9F0] text-xs font-extrabold shadow-inner border-2 border-white">
        ☀
      </span>
    </div>
  );
};
