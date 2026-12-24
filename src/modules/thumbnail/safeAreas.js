// The parts of the picture that YouTube's own marks cover. The idea of showing them is from
// CreatorCanvas (https://github.com/MarielCarlosFrias/creatorcanvas, MIT); the code is our own.

/** How wide YouTube shows a video's picture in its narrowest list, in px. */
export const LISTED_WIDTH = 168

/**
 * In canvas px. `keepTextOut`: the check warns of a text there.
 *
 * Wide pictures: the video's length in the bottom right corner, about 44×24 px with its margin
 * in the narrowest list. Tall pictures: Shorts puts its search on the top, the title and the
 * channel on the bottom and the buttons on the right. The numbers (288, 672 and 192 px of
 * 1080×1920) are the ones reported for Google's safe zone for vertical ads; YouTube gives none
 * for thumbnails, so take them as a guide.
 */
export function coveredAreas({ width, height }) {
  const area = (id, left, top, right, bottom, keepTextOut) => ({
    id, left: left * width, top: top * height, width: (right - left) * width, height: (bottom - top) * height, keepTextOut,
  })
  if (width >= height) {
    return [area('length', 1 - 44 / LISTED_WIDTH, 1 - 24 / ((LISTED_WIDTH * height) / width), 1, 1, true)]
  }
  const top = 288 / 1920
  const bottom = 1 - 672 / 1920
  return [
    area('search', 0, 0, 1, top, false),
    area('title', 0, bottom, 1, 1, true),
    area('buttons', 1 - 192 / 1080, top, 1, bottom, true),
  ]
}
