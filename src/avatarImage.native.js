import { toByteArray } from 'base64-js';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export async function pickAvatar() {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], exif: false });
  if (result.canceled) return null;

  const { uri, width, height } = result.assets[0];
  const side = Math.min(width, height);
  const context = ImageManipulator.manipulate(uri);
  context.crop({ originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 2),
    width: side, height: side });
  context.resize({ width: 320, height: 320 });
  const image = await context.renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: true });
  return toByteArray(base64).buffer;
}
