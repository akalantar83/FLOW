import React, { useEffect, useRef, useState } from 'react';
import { Newspaper } from 'lucide-react';

export interface ImageWithFallbackProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  /** When true, renders nothing on broken/timed-out/tracking-pixel image URLs. */
  collapseOnError?: boolean;
  /** Callback fired if image fails, times out, or is a tiny tracking pixel (<48px). */
  onImageUnavailable?: () => void;
  /** Callback fired once a genuine (>=48x48) image has loaded. */
  onImageVerified?: () => void;
}

export function ImageWithFallback(props: ImageWithFallbackProps) {
  const {
    src, alt, style, className, onLoad, onError,
    collapseOnError = false, onImageUnavailable, onImageVerified,
    ...rest
  } = props;
  const [didError, setDidError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setDidError(false);
    setLoaded(false);
    if (!src) {
      setDidError(true);
      onImageUnavailable?.();
      return;
    }
    const el = imgRef.current;
    if (el && el.complete) {
      if (el.naturalWidth >= 48 && el.naturalHeight >= 48) {
        setLoaded(true);
        onImageVerified?.();
        return;
      }
      setDidError(true);
      onImageUnavailable?.();
      return;
    }
    // Cancel hanging third-party RSS image sockets within 2.4s
    const timer = setTimeout(() => {
      const curr = imgRef.current;
      if (!curr || !curr.complete || curr.naturalWidth < 48 || curr.naturalHeight < 48) {
        if (curr) curr.removeAttribute('src');
        setDidError(true);
        onImageUnavailable?.();
      }
    }, 2400);
    return () => clearTimeout(timer);
  }, [src]);

  if (!src || didError) {
    if (collapseOnError) return null;
    return (
      <div
        className={`relative overflow-hidden bg-[var(--background-muted)] flex flex-col items-center justify-center gap-1.5 p-3 text-[var(--foreground-subtle)] select-none ${className ?? ''}`}
        style={style}
        role="img"
        aria-label={alt || 'تصویر خبر'}
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-45"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, oklch(from var(--brand-300) l c h / 0.22), transparent 55%), linear-gradient(to bottom left, oklch(from var(--background-subtle) l c h / 0.9), oklch(from var(--background-muted) l c h / 0.95))',
          }}
        />
        <Newspaper className="relative z-10 size-5 opacity-45 stroke-[1.5]" />
        {alt && (
          <span dir="auto" className="relative z-10 text-[10.5px] leading-snug line-clamp-2 max-w-[22ch] text-center opacity-70 font-medium">
            {alt}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      ref={imgRef}
      src={src}
      alt={alt || ''}
      referrerPolicy="no-referrer"
      className={`transition-opacity duration-300 ease-out ${loaded ? 'opacity-100' : 'opacity-0'} ${className ?? ''}`}
      style={style}
      {...rest}
      onLoad={(e) => {
        const target = e.currentTarget;
        if (target.naturalWidth < 48 || target.naturalHeight < 48) {
          setDidError(true);
          onImageUnavailable?.();
          return;
        }
        setLoaded(true);
        onImageVerified?.();
        onLoad?.(e);
      }}
      onError={(e) => {
        setDidError(true);
        onImageUnavailable?.();
        onError?.(e);
      }}
    />
  );
}
