export class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function requireThat(
  test,
  status = 400,
  message = "提交的内容不正确。",
) {
  if (!test) throw new Problem(status, message);
}
export function field(value, max, optional = false) {
  requireThat(
    typeof value === "string" &&
      value.length <= max &&
      (optional || value.trim()) &&
      !/\p{Cc}/u.test(value),
  );
  return value.trim();
}

export function codeValue(input) {
  const code = field(input, 48).replace(/[ -]/g, "").toUpperCase();
  requireThat(
    /^[A-Z2-9]{20}$/.test(code),
    400,
    "请检查申请码，应为 5 组、每组 4 个字符。",
  );
  return code;
}

// Browser sends a white-composited JPEG only. Check its dimensions before storage or inference.
export function photo(input) {
  const header = "data:image/jpeg;base64,";
  requireThat(
    typeof input === "string" &&
      input.startsWith(header) &&
      input.length < 6 * 1024 * 1024,
    400,
    "请提交处理后的 JPEG 画作。",
  );
  const encoded = input.slice(header.length);
  const bytes = Buffer.from(encoded, "base64");
  const valid =
    bytes.length >= 100 &&
    bytes.toString("base64") === encoded &&
    bytes.readUInt16BE(0) === 0xffd8 &&
    bytes.readUInt16BE(bytes.length - 2) === 0xffd9;
  let size = false;
  if (valid) {
    let pos = 2;
    while (pos + 9 < bytes.length && bytes[pos] === 255) {
      const type = bytes[pos + 1],
        len = bytes.readUInt16BE(pos + 2);
      if (len < 2 || pos + 2 + len > bytes.length) break;
      if (type === 192 || type === 194) {
        if (len < 8) break;
        const w = bytes.readUInt16BE(pos + 7),
          h = bytes.readUInt16BE(pos + 5);
        size =
          w > 0 &&
          h > 0 &&
          Math.max(w, h) <= 1600 &&
          Math.max(w, h) <= 6 * Math.min(w, h);
      }
      if (type === 218 && size) return input;
      pos += len + 2;
    }
  }
  throw new Problem(400, "画作格式或尺寸不符合要求，请重新选择图片。");
}
export function submission(body) {
  requireThat(
    body.accepted === true,
    400,
    "请先确认资料保存与 Kimi 识别说明。",
  );
  requireThat(
    typeof body.requestId === "string" &&
      /^[a-f0-9-]{28,64}$/i.test(body.requestId),
  );
  requireThat(
    ["房树人", "我的小岛", "心情花园", "自由创作"].includes(body.theme),
  );
  return {
    code: codeValue(body.code),
    requestId: body.requestId,
    profile: {
      nickname: field(body.nickname, 32),
      contact: field(body.contact ?? "", 90, true),
      theme: body.theme,
    },
    image: photo(body.image),
  };
}
