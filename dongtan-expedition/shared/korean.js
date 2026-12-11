"use strict";

// 받침에 맞춰 "로/으로"를 붙인다. ㄹ 받침과 받침 없는 말은 "로", 나머지 받침은 "으로".
// 예: 별빛 화살로, 초록빛 마법탄으로, 검파동으로
function withRo(word) {
  const text = String(word);
  const last = text.charCodeAt(text.length - 1);
  if (last < 0xac00 || last > 0xd7a3) return text + "로";
  const final = (last - 0xac00) % 28;
  return text + (final === 0 || final === 8 ? "로" : "으로");
}

if (typeof module !== "undefined") module.exports = { withRo };
