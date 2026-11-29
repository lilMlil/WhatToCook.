import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';

const formats = ['ean_8', 'ean_13', 'upc_a', 'itf'];

export default function BarcodeCamera({ onScan, onError, style }) {
  const video = useRef(null);

  useEffect(() => {
    let active = true;
    let stream;
    let timer;

    async function scan(detector) {
      if (!active) return;
      try {
        if (video.current?.readyState >= 2) {
          const codes = await detector.detect(video.current);
          if (!active) return;
          if (codes.length) return onScan(codes[0].rawValue);
        }
        timer = setTimeout(() => scan(detector), 180);
      } catch {
        if (active) onError('barcodeCameraError');
      }
    }

    async function start() {
      const Detector = globalThis.BarcodeDetector;
      if (!Detector || !navigator.mediaDevices?.getUserMedia) return onError('barcodeUnsupported');
      try {
        const supported = await Detector.getSupportedFormats();
        if (!active) return;
        const available = formats.filter((format) => supported.includes(format));
        if (!available.length) return onError('barcodeUnsupported');
        const detector = new Detector({ formats: available });
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        video.current.srcObject = stream;
        await video.current.play();
        scan(detector);
      } catch (error) {
        if (active) onError(error.name === 'NotAllowedError' ? 'barcodePermission' : 'barcodeCameraError');
      }
    }

    start();
    return () => {
      active = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [onScan, onError]);

  return <View style={style}>
    <video ref={video} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
  </View>;
}
