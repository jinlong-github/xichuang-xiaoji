export function inspectAlbumReading(doc, expect, memory) {
  const sheet = doc.querySelector("#reader .story-sheet");
  const picture = sheet?.querySelector(".story-plate");
  const writing = sheet?.querySelector(".story-copy");
  expect(picture && writing, "小记缺少照片页或文字页");
  const images = sheet.querySelectorAll("img");
  expect(images.length === 1 && images[0].alt, "原文应只配一张有描述的照片");
  const date = picture.querySelector("time");
  expect(date?.dateTime === (memory.occurredAt || memory.date)
    && picture.textContent.includes(memory.place),
    "照片题记未关联同一天和地点");
  const calendar = picture.querySelector(".plate-date");
  expect(date.textContent.includes("月") && !calendar.open, "照片题记未显示公历中文月日");
  calendar.querySelector("summary").click();
  expect(calendar.open && calendar.innerText.includes(memory.date)
    && (!memory.time || calendar.innerText.includes(memory.time)), "无法展开完整公历日期与时分");
  calendar.querySelector("summary").click();
  expect(writing.querySelector("h2")?.textContent === memory.title, "阅读标题对应错误");
  const voices = [...writing.querySelectorAll(".story-voice")];
  expect(voices.length === 2 && voices[0].textContent.includes("longlong")
    && voices[1].textContent.includes("jingjing"), "两位作者的署名或阅读顺序错误");
  expect(voices.every(voice => voice.querySelector("p")?.textContent.trim()), "回忆正文未显示");
  const ink = voices.map(v => doc.defaultView.getComputedStyle(v.querySelector("h3")).color);
  expect(ink[0] !== ink[1], "两位作者署名缺少独立墨色");
  const left = picture.getBoundingClientRect();
  const right = writing.getBoundingClientRect();
  const wide = doc.defaultView.matchMedia("(min-width: 52rem)").matches;
  if (wide) {
    expect(left.right <= right.left + 1 && Math.abs(left.top - right.top) <= 1,
      "宽屏阅读未显示左图右文对页");
  } else {
    expect(left.bottom <= right.top + 1, "窄屏阅读未按照片、题记、正文排列");
  }
}
