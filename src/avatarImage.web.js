import * as ImagePicker from 'expo-image-picker';

export async function pickAvatar() {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
  if (result.canceled) return null;

  const objectUrl = URL.createObjectURL(result.assets[0].file);
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 320;
    canvas.getContext('2d').drawImage(image, (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2, side, side, 0, 0, 320, 320);
    const jpeg = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!jpeg) throw new Error('JPEG encoding failed');
    return jpeg.arrayBuffer();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
