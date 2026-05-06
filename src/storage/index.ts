import { CloudinaryStorage } from "./cloudinaryStorage.js";

let storage: CloudinaryStorage | undefined;

export function getImageStorage(): CloudinaryStorage {
  storage ??= new CloudinaryStorage();
  return storage;
}
