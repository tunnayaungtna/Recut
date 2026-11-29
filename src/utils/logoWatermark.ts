import { APP_LOGO_IMAGE } from '../types';

/**
 * Draws the official CineCut Studio circular emblem + brand watermark onto any 2D canvas
 * at the top-right corner of the video frame.
 */
export function drawCineCutLogoWatermark(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  logoImg: HTMLImageElement | null,
  customLabel?: string
) {
  ctx.save();
  const isNarrow = canvasWidth < 900;
  const iconSize = isNarrow ? 34 : 40;
  const padRight = isNarrow ? 18 : 24;
  const padTop = isNarrow ? 18 : 22;

  const brandText = (customLabel || 'CineCut').replace(/^@/, '');
  ctx.font = `700 ${isNarrow ? 14 : 16}px "Outfit", "Plus Jakarta Sans", sans-serif`;
  const textWidth = ctx.measureText(brandText).width;

  const boxW = iconSize + textWidth + 24;
  const boxH = iconSize + 10;
  const boxX = canvasWidth - boxW - padRight;
  const boxY = padTop;

  // Translucent dark obsidian pill container for the watermark
  ctx.fillStyle = 'rgba(11, 15, 23, 0.62)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, boxH / 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Circular clipped logo emblem (crops the central golden clapper/play medallion)
  const centerX = boxX + 6 + iconSize / 2;
  const centerY = boxY + boxH / 2;
  const radius = iconSize / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
    // Crop the center 62% of the 1:1 logo asset where the golden emblem sits
    const srcW = logoImg.naturalWidth;
    const srcH = logoImg.naturalHeight;
    const cropSize = srcW * 0.62;
    const cropX = (srcW - cropSize) / 2;
    const cropY = srcH * 0.14;
    ctx.drawImage(
      logoImg,
      cropX,
      cropY,
      cropSize,
      cropSize,
      centerX - radius,
      centerY - radius,
      iconSize,
      iconSize
    );
  } else {
    // Fallback vector golden emblem
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(centerX - radius, centerY - radius, iconSize, iconSize);
  }
  ctx.restore();

  // Gold ring around the circular emblem
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.strokeStyle = '#FBBF24';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Brand name next to logo
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(brandText, boxX + iconSize + 13, centerY + 1);

  ctx.restore();
}

export function preloadAppLogoImage(onLoaded?: (img: HTMLImageElement) => void): HTMLImageElement {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = APP_LOGO_IMAGE;
  if (onLoaded) {
    img.onload = () => onLoaded(img);
  }
  return img;
}
