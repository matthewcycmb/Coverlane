import { ContentIntentStore } from './content-intent';
import { localStorage } from './storage';
export const contentIntent = new ContentIntentStore(localStorage);
