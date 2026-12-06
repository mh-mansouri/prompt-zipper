/** Chat extras shared by the English and Persian rules. */

/** Smileys typed as text. */
export const EMOTICON = "(?::-?[)(DP]|;-?\\)|:'\\(|\\^_?\\^|xD|XD)";

/**
 * Emoji that only add tone: faces, hands, hearts, 🔥 🎉 ✨ 💯. Not ✅ ❌ ⚠️ 👍 or arrows, which can
 * be a status or an answer. A skin tone or the emoji style mark may follow.
 */
export const TONE_EMOJI =
  '(?:[\\u{1F600}-\\u{1F64F}\\u{1F910}-\\u{1F92F}\\u{1F970}-\\u{1F97A}\\u{1F493}-\\u{1F49F}\\u{2764}\\u{1F525}\\u{1F389}\\u{2728}\\u{1F4AF}\\u{1F44F}\\u{1FAF6}](?:\\u{FE0F}|\\u{1F3FB}|\\u{1F3FC}|\\u{1F3FD}|\\u{1F3FE}|\\u{1F3FF})*)';
