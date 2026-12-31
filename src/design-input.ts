import type { ShopDesign } from "@nakamise/contracts/seller/v1/seller_service";

export const maxSections = 8;
export const maxProducts = 12;

/** 選びやすいように並べる色。ほかの色も選べる。 */
export const colors = [
  { value: "#2f4b6e", name: "藍" }, { value: "#2f5d50", name: "深緑" }, { value: "#7b3b3a", name: "えび茶" }, { value: "#2b2b2f", name: "墨" },
  { value: "#e9b44c", name: "山吹" }, { value: "#b8c4a0", name: "若草" }, { value: "#f3d3d6", name: "桜" }, { value: "#efe6d5", name: "生成り" },
];

export type ItemRow = { productId: string; name: string; imageUrl: string; /** いま販売しているか。 */ visible: boolean };
export type SectionRow = { key: string; heading: string; text: string; imageUrl: string; items: ItemRow[] };
export type DesignForm = Pick<ShopDesign, "logoUrl" | "coverImageUrl" | "tagline" | "color" | "coverLayout" | "headingFont" | "productLayout" | "announcement"> & { sections: SectionRow[] };

let made = 0;
export const newSection = (): SectionRow => ({ key: `section-${++made}`, heading: "", text: "", imageUrl: "", items: [] });

/** 保存している見た目を、入力の形にする。products は、段に入れた商品のうち、いま販売しているもの。 */
export function designForm(d: ShopDesign | undefined, products: { productId: string; name: string; imageUrl: string }[]): DesignForm {
  const known = new Map(products.map((p) => [p.productId, p]));
  return {
    logoUrl: d?.logoUrl ?? "", coverImageUrl: d?.coverImageUrl ?? "", tagline: d?.tagline ?? "", color: d?.color ?? "", announcement: d?.announcement ?? "",
    // 「決めていない」は、最初の選択肢と同じ見た目になる。
    coverLayout: d?.coverLayout || 1, headingFont: d?.headingFont || 1, productLayout: d?.productLayout || 1,
    sections: (d?.sections ?? []).map((s) => ({
      ...newSection(), heading: s.heading, text: s.text, imageUrl: s.imageUrl,
      items: s.productIds.map((productId) => {
        const p = known.get(productId);
        return { productId, name: p?.name ?? "販売していない商品", imageUrl: p?.imageUrl ?? "", visible: !!p };
      }),
    })),
  };
}

/** 入力を送る形にする。直すところがあれば、直し方の文を返す。 */
export function readDesign(f: DesignForm) {
  const sections = f.sections.map((s) => ({ heading: s.heading.trim(), text: s.text.trim(), imageUrl: s.imageUrl.trim(), productIds: s.items.map((i) => i.productId) }));
  const empty = sections.findIndex((s) => !s.text && !s.imageUrl && s.productIds.length === 0);
  if (empty >= 0) return `段${empty + 1}に、文、写真、商品のどれかを入れてください。要らなければ、段を外してください`;
  return { ...f, logoUrl: f.logoUrl.trim(), coverImageUrl: f.coverImageUrl.trim(), tagline: f.tagline.trim(), announcement: f.announcement.trim(), sections };
}

/** 色に重ねる文字の色。購入画面の lib/shop-design.ts と同じ決め方。 */
export function onColor(color: string): "#fff" | "#000" {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(color.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (light + 0.05) >= (light + 0.05) / 0.05 ? "#fff" : "#000";
}

/** 1つ前と入れ替える。 */
export function moveUp<T>(list: T[], i: number): T[] {
  const [a, b] = [list[i - 1], list[i]];
  return a === undefined || b === undefined ? list : list.map((v, n) => (n === i - 1 ? b : n === i ? a : v));
}
