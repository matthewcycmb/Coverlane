import catalog from '../../assets/app-icons/catalog.json';

export type AppIconId = 'sky' | 'dark' | 'cream' | 'coral' | 'rose' | 'lavender';
const images = {
  sky: require('../../assets/app-icons/sky.png'),
  dark: require('../../assets/icon.png'),
  cream: require('../../assets/app-icons/cream.png'),
  coral: require('../../assets/app-icons/coral.png'),
  rose: require('../../assets/app-icons/rose.png'),
  lavender: require('../../assets/app-icons/lavender.png'),
};
export const APP_ICONS = catalog.map(icon => ({ ...icon, id: icon.id as AppIconId, image: images[icon.id as AppIconId] }));
export const appIcon = (id: unknown) => APP_ICONS.find(icon => icon.id === id) || APP_ICONS[0];
