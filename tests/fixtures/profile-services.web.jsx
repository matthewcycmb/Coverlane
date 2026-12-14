import { View } from 'react-native';
export const isGlassEffectAPIAvailable = () => false;
export const isLiquidGlassAvailable = () => false;
export const GlassView = View;
export default function Icon() { return null; }
export const RemoteImage = View;
export const setBackgroundColorAsync = async () => {};
export const Paths = { document: '' };
export class File { constructor(uri) { this.uri = uri; } async copy() { throw new Error('Unexpected native File copy in web fixture'); } }
