import React, { useEffect, useRef } from 'react';
import { CameraView, useCameraPermissions } from 'expo-camera';

const formats = ['ean8', 'ean13', 'upc_a', 'itf14'];

export default function BarcodeCamera({ onScan, onError, style }) {
  const [permission, requestPermission] = useCameraPermissions();
  const requested = useRef(false);
  const scanned = useRef(false);

  useEffect(() => {
    if (!permission || permission.granted || requested.current) return;
    requested.current = true;
    if (!permission.canAskAgain) {
      onError('barcodePermission');
      return;
    }
    requestPermission().then(({ granted }) => {
      if (!granted) onError('barcodePermission');
    }).catch(() => onError('barcodeCameraError'));
  }, [permission, requestPermission, onError]);

  if (!permission?.granted) return null;
  return <CameraView style={style} facing="back" barcodeScannerSettings={{ barcodeTypes: formats }}
    onMountError={() => onError('barcodeCameraError')}
    onBarcodeScanned={({ data }) => {
      if (scanned.current) return;
      scanned.current = true;
      onScan(data);
    }} />;
}
