/**
 * True when `uri` is a file inside `folderUri`. Used so cleanup only ever removes files the camera and the image tools
 * wrote to the cache, and never a photo the person kept.
 */
export function isInsideFolder(uri: string, folderUri: string): boolean {
  const folder = folderUri.endsWith('/') ? folderUri : `${folderUri}/`;
  if (uri.length <= folder.length || !uri.startsWith(folder)) return false;
  // `..` would climb out of the folder while still starting with its name.
  return !uri.slice(folder.length).split('/').includes('..');
}
