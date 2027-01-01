import roomsJson from '../data/storage/rooms.json' with { type: 'json' };

export interface StorageHouseDef {
  id: string;
  name: string;
  theme: string;
  floors: number;
  roomIds: string[];
}

/** First-house room definitions (click-to-pack + suitcase challenge), generated from rooms.json. */
export const STORAGE_HOUSES = roomsJson.houses as unknown as StorageHouseDef[];
export const STORAGE_ROOMS = roomsJson.rooms as unknown as Array<Record<string, unknown>>;
