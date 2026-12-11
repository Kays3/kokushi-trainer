import type { StaticImageData } from "next/image";
import muscles from "@/assets/art/kaitai-shinsho-muscles.webp";
import title from "@/assets/art/kaitai-shinsho-title.webp";
import text from "@/assets/art/kaitai-shinsho-text.webp";

/**
 * Decorative art. Every image is public domain (published 1774) and comes
 * from Wikimedia Commons; `source` is the file page that states the licence.
 * Images are cropped and compressed copies; nothing else is altered.
 */
export interface Artwork {
  src: StaticImageData;
  alt: string;
  credit: string;
  source: string;
  license: "Public domain";
}

const BOOK = "『解体新書』（杉田玄白・前野良沢ほか訳、1774年）";

export const ART = {
  muscles: {
    src: muscles,
    alt: "『解体新書』の筋肉の図。人体の前面と背面、頭部や腕の筋が朱の書き込みとともに描かれている",
    credit: `${BOOK}より「筋篇図」`,
    source: "https://commons.wikimedia.org/wiki/File:Chiikigakusaga_kaitaishinsho1-0032.jpg",
    license: "Public domain",
  },
  title: {
    src: title,
    alt: "『解体新書』扉絵の篆書「解體圖」",
    credit: `${BOOK}扉絵（小田野直武画）より「解體圖」の部分`,
    source: "https://commons.wikimedia.org/wiki/File:KaitaiShinsho-Frontispiece.jpg",
    license: "Public domain",
  },
  text: {
    src: text,
    alt: "",
    credit: `${BOOK}本文の頁`,
    source: "https://commons.wikimedia.org/wiki/File:Kaitaishinsho2-0038.jpg",
    license: "Public domain",
  },
} satisfies Record<string, Artwork>;
