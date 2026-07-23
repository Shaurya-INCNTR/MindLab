import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Platform } from 'react-native';

const IS_WEB = Platform.OS === 'web';

// Decorative background video for the web Home screen, using YouTube's
// official embed player (the only permitted way to reuse a YouTube video —
// there's no raw video file to extract/self-host). Accepts a list of video
// IDs and chains through them in order, looping the whole sequence forever,
// via YouTube's native `playlist` + `loop` embed params — no Player API
// library, no reinitializing the iframe after it loads (an earlier attempt
// at that broke autoplay outright, likely by triggering YouTube's stricter
// origin checks or causing the iframe to reload after the page's initial,
// browser-trusted autoplay grant). The iframe loads once and is never
// touched again except for one thing: starts muted (the only way browsers
// reliably allow autoplay at all), and a single raw `postMessage` "unMute"
// command — not the full API — is sent to it on the page's first click,
// since browsers block autoplay-with-sound until the user interacts.
// Renders nothing on native; callers should fall back to the existing
// static image there, since autoplaying an embedded player as a true
// "background" on iOS/Android WebViews is unreliable and feels heavy.
export default function YouTubeBackground({ videoId, videoIds }) {
  const ids = videoIds && videoIds.length ? videoIds : (videoId ? [videoId] : []);
  const iframeRef = useRef(null);

  useEffect(() => {
    if (!IS_WEB || ids.length === 0) return;

    const sendCommand = (func, args = []) => {
      const iframe = iframeRef.current;
      if (!iframe || !iframe.contentWindow) return;
      try {
        iframe.contentWindow.postMessage(
          JSON.stringify({ event: 'command', func, args }),
          'https://www.youtube.com'
        );
      } catch (e) {
        // ignore — player not ready yet, next click will retry
      }
    };

    const unmute = () => {
      sendCommand('unMute');
      sendCommand('setVolume', [100]);
    };
    document.addEventListener('click', unmute);
    return () => document.removeEventListener('click', unmute);
  }, [ids.length]);

  if (!IS_WEB || ids.length === 0) return null;

  const playlist = ids.join(',');
  const src = `https://www.youtube.com/embed/${ids[0]}`
    + `?autoplay=1&mute=1&loop=1&playlist=${playlist}`
    + `&controls=0&showinfo=0&modestbranding=1&rel=0&iv_load_policy=3`
    + `&disablekb=1&fs=0&playsinline=1&enablejsapi=1`;

  return (
    <View style={s.wrap} pointerEvents="none">
      {React.createElement('iframe', {
        ref: iframeRef,
        src,
        title: 'Background video',
        frameBorder: '0',
        allow: 'autoplay; encrypted-media',
        // Oversized + centered so the video always covers the section
        // regardless of its aspect ratio, like CSS background-size: cover.
        style: {
          position: 'absolute',
          top: '50%',
          left: '50%',
          width: '177.78vh',
          height: '56.25vw',
          minWidth: '100%',
          minHeight: '100%',
          transform: 'translate(-50%, -50%)',
          border: 'none',
        },
      })}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
});
