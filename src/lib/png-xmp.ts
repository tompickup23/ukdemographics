/**
 * XMP in a PNG as an uncompressed iTXt chunk, the form the XMP specification (Part 3,
 * "PNG") names, so the credit and licence on the map cards and pyramid images can be read
 * by anything that reads XMP, with no inflate step.
 *
 * sharp 0.34 wrote the packet from withXmp() as a plain tEXt chunk. sharp 0.35 (libvips
 * 8.18) writes it as a compressed zTXt chunk, which the specification does not name and
 * some readers skip. So the PNGs are encoded without withXmp() and the packet is added
 * here, straight after IHDR. Any XMP chunk already in the file is dropped first, so a
 * file never carries two.
 */
import { crc32, inflateSync } from "node:zlib";

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const KEYWORD = "XML:com.adobe.xmp";

type Chunk = { type: string; data: Buffer };

function readChunks(png: Buffer): Chunk[] {
  if (!png.subarray(0, 8).equals(SIGNATURE)) throw new Error("png-xmp: not a PNG");
  const chunks: Chunk[] = [];
  let i = 8;
  while (i < png.length) {
    const length = png.readUInt32BE(i);
    const type = png.toString("latin1", i + 4, i + 8);
    chunks.push({ type, data: png.subarray(i + 8, i + 8 + length) });
    i += 12 + length;
  }
  return chunks;
}

function writeChunk({ type, data }: Chunk): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "latin1");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

const isXmpChunk = ({ type, data }: Chunk) =>
  (type === "tEXt" || type === "zTXt" || type === "iTXt") && data.toString("latin1", 0, KEYWORD.length + 1) === `${KEYWORD}\0`;

/** The PNG with `xmp` as its only XMP packet, in an uncompressed iTXt chunk after IHDR. */
export function pngWithXmp(png: Buffer, xmp: string): Buffer {
  const chunks = readChunks(png).filter((chunk) => !isXmpChunk(chunk));
  if (chunks[0]?.type !== "IHDR") throw new Error("png-xmp: IHDR is not the first chunk");
  // keyword, NUL, compression flag 0, compression method 0, empty language tag, NUL,
  // empty translated keyword, NUL, then the UTF-8 text.
  const itxt = Buffer.concat([Buffer.from(`${KEYWORD}\0\0\0\0\0`, "latin1"), Buffer.from(xmp, "utf8")]);
  const out = [chunks[0], { type: "iTXt", data: itxt }, ...chunks.slice(1)];
  return Buffer.concat([SIGNATURE, ...out.map(writeChunk)]);
}

/** Every XMP packet in a PNG, whatever chunk carries it. For tests. */
export function pngXmpPackets(png: Buffer): { type: string; xmp: string }[] {
  return readChunks(png)
    .filter(isXmpChunk)
    .map(({ type, data }) => {
      const rest = data.subarray(KEYWORD.length + 1);
      if (type === "tEXt") return { type, xmp: rest.toString("latin1") };
      if (type === "zTXt") return { type, xmp: inflateSync(rest.subarray(1)).toString("latin1") };
      // iTXt: flag, method, language tag NUL, translated keyword NUL, text.
      const compressed = rest[0] === 1;
      let j = 2;
      j = rest.indexOf(0, j) + 1;
      j = rest.indexOf(0, j) + 1;
      const text = rest.subarray(j);
      return { type, xmp: (compressed ? inflateSync(text) : text).toString("utf8") };
    });
}
